package ec.jat.cuaderno

import android.content.Context
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.zip.ZipInputStream
import kotlin.concurrent.thread

/**
 * Modelo de voz en español (Vosk, ~40 MB) para transcribir sin internet.
 * Se descarga una sola vez desde alphacephei.com.
 */
object ModeloVoz {
    private const val URL_MODELO = "https://alphacephei.com/vosk/models/vosk-model-small-es-0.42.zip"
    @Volatile var descargando = false

    fun carpeta(c: Context) = File(c.filesDir, "vosk-es")
    fun listo(c: Context) = File(carpeta(c), "listo").exists()

    fun descargar(c: Context, avisar: (JSONObject) -> Unit) {
        if (descargando) return
        descargando = true
        thread {
            val dir = carpeta(c)
            try {
                dir.deleteRecursively(); dir.mkdirs()
                val con = URL(URL_MODELO).openConnection() as HttpURLConnection
                con.connectTimeout = 15000; con.readTimeout = 30000
                con.instanceFollowRedirects = true
                val total = con.contentLengthLong
                val zipF = File(c.cacheDir, "modelo.zip")
                con.inputStream.use { ent ->
                    FileOutputStream(zipF).use { sal ->
                        val b = ByteArray(65536); var leido = 0L; var ultimo = -1
                        while (true) {
                            val n = ent.read(b); if (n < 0) break
                            sal.write(b, 0, n); leido += n
                            val pct = if (total > 0) (leido * 90 / total).toInt() else 0
                            if (pct != ultimo) { ultimo = pct; avisar(JSONObject().put("estado", "descargando").put("pct", pct)) }
                        }
                    }
                }
                avisar(JSONObject().put("estado", "instalando").put("pct", 92))
                ZipInputStream(zipF.inputStream()).use { zip ->
                    var e = zip.nextEntry
                    val base = dir.canonicalFile
                    while (e != null) {
                        // Quita la primera carpeta del zip (vosk-model-small-es-0.42/)
                        val rel = e.name.substringAfter('/', "")
                        if (rel.isNotEmpty()) {
                            val f = File(dir, rel).canonicalFile
                            if (f.path.startsWith(base.path)) {
                                if (e.isDirectory) f.mkdirs()
                                else { f.parentFile?.mkdirs(); FileOutputStream(f).use { zip.copyTo(it) } }
                            }
                        }
                        e = zip.nextEntry
                    }
                }
                zipF.delete()
                File(dir, "listo").writeText("ok")
                avisar(JSONObject().put("estado", "listo").put("pct", 100))
            } catch (e: Exception) {
                avisar(JSONObject().put("estado", "error").put("error", e.message ?: "Sin conexión"))
            } finally {
                descargando = false
            }
        }
    }
}
