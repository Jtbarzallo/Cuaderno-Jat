package ec.jat.cuaderno

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaFormat
import android.media.MediaMuxer
import android.media.MediaRecorder
import android.os.IBinder
import android.os.PowerManager
import org.json.JSONArray
import org.json.JSONObject
import org.vosk.Model
import org.vosk.Recognizer
import java.io.File
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread
import kotlin.math.abs

/**
 * Graba notas de voz o reuniones (sigue con la pantalla apagada) en .m4a
 * y, si está el modelo de voz, va transcribiendo en tiempo real sin internet.
 */
class GrabadorService : Service() {

    companion object {
        const val TASA = 16000
        @Volatile var activo: GrabadorService? = null
        var alEvento: ((String, JSONObject) -> Unit)? = null
        private var modeloCargado: Model? = null

        fun iniciar(c: Context, rutaAudio: String) {
            val i = Intent(c, GrabadorService::class.java).putExtra("ruta", rutaAudio)
            c.startForegroundService(i)
        }

        fun detener() { activo?.terminar() }

        @Synchronized fun modelo(c: Context): Model? {
            if (modeloCargado == null && ModeloVoz.listo(c)) {
                try { modeloCargado = Model(ModeloVoz.carpeta(c).path) } catch (_: Exception) {}
            }
            return modeloCargado
        }
    }

    @Volatile private var grabando = false
    private var hilo: Thread? = null
    private var bloqueo: PowerManager.WakeLock? = null
    private lateinit var rutaRel: String
    private val frases = JSONArray()

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (grabando) return START_NOT_STICKY
        rutaRel = intent?.getStringExtra("ruta") ?: run { stopSelf(); return START_NOT_STICKY }
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel("grabar", "Grabación", NotificationManager.IMPORTANCE_LOW))
        val abrir = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        val n = Notification.Builder(this, "grabar")
            .setSmallIcon(R.drawable.ic_microfono)
            .setContentTitle("Cuaderno JAT está grabando")
            .setContentText("Toca para volver a la nota")
            .setContentIntent(abrir)
            .setOngoing(true)
            .build()
        startForeground(7, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE)
        bloqueo = getSystemService(PowerManager::class.java)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "CuadernoJAT:grabar").apply { acquire(4 * 60 * 60 * 1000L) }
        activo = this
        grabando = true
        hilo = thread { grabar() }
        return START_NOT_STICKY
    }

    fun terminar() { grabando = false }

    private fun avisar(ev: String, j: JSONObject) = try { alEvento?.invoke(ev, j) } catch (_: Exception) {}

    @SuppressLint("MissingPermission")
    private fun grabar() {
        val destino = Almacen.archivo(this, rutaRel)
        destino.parentFile?.mkdirs()
        val minimo = AudioRecord.getMinBufferSize(TASA, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
        val tam = maxOf(minimo * 4, 16000)
        var rec: AudioRecord? = null
        var codec: MediaCodec? = null
        var muxer: MediaMuxer? = null
        var pista = -1
        var muxerIniciado = false
        var bytesTotales = 0L
        val info = MediaCodec.BufferInfo()

        // Transcripción en otro hilo para no perder audio
        val cola = LinkedBlockingQueue<ByteArray>()
        val modelo = modelo(this)
        val transcriptor = if (modelo != null) thread {
            val r = Recognizer(modelo, TASA.toFloat())
            var muestras = 0L
            while (true) {
                val b = cola.poll(300, TimeUnit.MILLISECONDS)
                if (b == null) { if (!grabando && cola.isEmpty()) break else continue }
                if (b.isEmpty()) break
                val inicioFrase = muestras / (TASA * 2.0)
                muestras += b.size
                if (r.acceptWaveForm(b, b.size)) {
                    val t = JSONObject(r.result).optString("text")
                    if (t.isNotBlank()) {
                        val f = JSONObject().put("t", inicioFrase).put("texto", t)
                        synchronized(frases) { frases.put(f) }
                        avisar("grab_frase", f)
                    }
                } else {
                    val p = JSONObject(r.partialResult).optString("partial")
                    avisar("grab_parcial", JSONObject().put("texto", p))
                }
            }
            val t = JSONObject(r.finalResult).optString("text")
            if (t.isNotBlank()) synchronized(frases) { frases.put(JSONObject().put("t", muestras / (TASA * 2.0)).put("texto", t)) }
            r.close()
        } else null

        fun drenar(fin: Boolean) {
            val c = codec ?: return
            var vueltas = 0
            while (true) {
                val i = c.dequeueOutputBuffer(info, if (fin) 10000 else 0)
                when {
                    i == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> {
                        pista = muxer!!.addTrack(c.outputFormat); muxer!!.start(); muxerIniciado = true
                    }
                    i == MediaCodec.INFO_TRY_AGAIN_LATER -> {
                        if (!fin || ++vueltas > 100) return
                    }
                    i >= 0 -> {
                        val ob = c.getOutputBuffer(i)!!
                        if ((info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0) info.size = 0
                        if (info.size > 0 && muxerIniciado) {
                            ob.position(info.offset); ob.limit(info.offset + info.size)
                            muxer!!.writeSampleData(pista, ob, info)
                        }
                        c.releaseOutputBuffer(i, false)
                        if ((info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) return
                    }
                }
            }
        }

        try {
            rec = AudioRecord(MediaRecorder.AudioSource.MIC, TASA, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, tam)
            val fmt = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, TASA, 1).apply {
                setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC)
                setInteger(MediaFormat.KEY_BIT_RATE, 48000)
                setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16384)
            }
            codec = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC).apply {
                configure(fmt, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE); start()
            }
            muxer = MediaMuxer(destino.path, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
            rec.startRecording()
            avisar("grab_inicio", JSONObject().put("ruta", rutaRel).put("transcribe", modelo != null))
            val buf = ByteArray(3200) // 0,1 s
            var ultimoNivel = 0L
            while (grabando) {
                val n = rec.read(buf, 0, buf.size)
                if (n <= 0) continue
                if (transcriptor != null) cola.put(buf.copyOf(n))
                // Nivel del micrófono para la barrita
                val ahora = System.currentTimeMillis()
                if (ahora - ultimoNivel > 150) {
                    ultimoNivel = ahora
                    var max = 0
                    var k = 0
                    while (k + 1 < n) { val s = abs((buf[k].toInt() and 0xff) or (buf[k + 1].toInt() shl 8)); if (s > max) max = s; k += 2 }
                    avisar("grab_nivel", JSONObject().put("nivel", minOf(1.0, max / 20000.0)).put("seg", bytesTotales / (TASA * 2.0)))
                }
                var off = 0
                while (off < n) {
                    val ii = codec.dequeueInputBuffer(10000)
                    if (ii >= 0) {
                        val ib = codec.getInputBuffer(ii)!!
                        ib.clear()
                        val len = minOf(ib.remaining(), n - off)
                        ib.put(buf, off, len)
                        codec.queueInputBuffer(ii, 0, len, bytesTotales * 1_000_000L / (TASA * 2), 0)
                        off += len; bytesTotales += len
                    }
                    drenar(false)
                }
            }
            rec.stop()
            val ii = codec.dequeueInputBuffer(10000)
            if (ii >= 0) codec.queueInputBuffer(ii, 0, 0, bytesTotales * 1_000_000L / (TASA * 2), MediaCodec.BUFFER_FLAG_END_OF_STREAM)
            drenar(true)
        } catch (e: Exception) {
            avisar("grab_error", JSONObject().put("error", e.message ?: "No se pudo grabar"))
        } finally {
            try { rec?.release() } catch (_: Exception) {}
            try { codec?.stop(); codec?.release() } catch (_: Exception) {}
            try { if (muxerIniciado) muxer?.stop(); muxer?.release() } catch (_: Exception) {}
        }
        cola.put(ByteArray(0))
        transcriptor?.join(15000)

        // Respaldo de la transcripción junto al audio
        val trans = JSONObject().put("audio", rutaRel).put("duracion", bytesTotales / (TASA * 2.0))
        synchronized(frases) { trans.put("frases", frases) }
        try { File(destino.path.substringBeforeLast('.') + ".json").writeText(trans.toString()) } catch (_: Exception) {}
        avisar("grab_fin", trans.put("transcribio", transcriptor != null))

        activo = null
        try { bloqueo?.release() } catch (_: Exception) {}
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onDestroy() {
        grabando = false
        super.onDestroy()
    }
}
