package ec.jat.cuaderno

import android.annotation.SuppressLint
import android.app.KeyguardManager
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.speech.RecognizerIntent
import android.webkit.MimeTypeMap
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.webkit.WebViewAssetLoader
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.InputStream
import java.io.RandomAccessFile
import kotlin.concurrent.thread

/**
 * Cuaderno JAT: la interfaz es una página (assets/web) dentro de un WebView;
 * todo lo del teléfono (archivos, cámara, micrófono, escáner, huella…) lo hace Puente.
 */
class MainActivity : ComponentActivity() {

    lateinit var web: WebView
    lateinit var puente: Puente
    private var paginaLista = false
    private var inicioPendiente: JSONObject? = null
    var modoBloqueo = false

    // ---------- Pedidos al sistema (cada uno guarda a quién responder) ----------
    private var alPermisos: ((Boolean) -> Unit)? = null
    var alResultado: ((Any?) -> Unit)? = null

    lateinit var lanzarPermisos: ActivityResultLauncher<Array<String>>
    lateinit var lanzarEscaner: ActivityResultLauncher<IntentSenderRequest>
    lateinit var lanzarFoto: ActivityResultLauncher<Uri>
    lateinit var lanzarMedios: ActivityResultLauncher<PickVisualMediaRequest>
    lateinit var lanzarDocumento: ActivityResultLauncher<Array<String>>
    lateinit var lanzarActividad: ActivityResultLauncher<Intent>

    private val raizWeb = "https://appassets.androidplatform.net"

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        lanzarPermisos = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { r ->
            val cb = alPermisos; alPermisos = null
            cb?.invoke(r.values.all { it })
        }
        lanzarEscaner = registerForActivityResult(ActivityResultContracts.StartIntentSenderForResult()) { r -> entregar(r) }
        lanzarFoto = registerForActivityResult(ActivityResultContracts.TakePicture()) { ok -> entregar(ok) }
        lanzarMedios = registerForActivityResult(ActivityResultContracts.PickMultipleVisualMedia(20)) { l -> entregar(l) }
        lanzarDocumento = registerForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { l -> entregar(l) }
        lanzarActividad = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r -> entregar(r) }

        val cargador = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        puente = Puente(this)

        web = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#FBFBFC"))
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            settings.textZoom = 100
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest): WebResourceResponse? {
                    val u = r.url
                    if (u.host == "appassets.androidplatform.net" && (u.path ?: "").startsWith("/archivos/")) {
                        return servirArchivo(u.path!!.removePrefix("/archivos/"), r.requestHeaders)
                    }
                    return cargador.shouldInterceptRequest(u)
                }

                override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
                    val u = r.url
                    if (u.host == "appassets.androidplatform.net") return false
                    // Enlaces de internet se abren en el navegador
                    try { startActivity(Intent(Intent.ACTION_VIEW, u)) } catch (_: Exception) {}
                    return true
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    paginaLista = true
                }
            }
            webChromeClient = WebChromeClient()
            addJavascriptInterface(puente, "Nativo")
        }
        setContentView(web)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                web.evaluateJavascript("window.atras ? atras() : false") { r ->
                    if (r != "true") {
                        if (modoBloqueo) finish() else moveTaskToBack(true)
                    }
                }
            }
        })

        inicioPendiente = leerIntent(intent)
        web.loadUrl("$raizWeb/assets/web/index.html")
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        val j = leerIntent(intent)
        if (paginaLista) enviar("inicio", j.toString()) else inicioPendiente = j
    }

    /** La página pide al arrancar lo que hay que hacer (nota rápida, compartido…). */
    fun tomarInicio(): String {
        val j = inicioPendiente ?: JSONObject().put("accion", "normal")
        inicioPendiente = null
        return j.toString()
    }

    override fun onResume() {
        super.onResume()
        if (Almacen.hayPermiso()) {
            thread { try { Almacen.migrar(this) } catch (_: Exception) {} }
        }
        if (paginaLista) enviar("volver", JSONObject().put("permisoArchivos", Almacen.hayPermiso()).toString())
    }

    private fun leerIntent(i: Intent?): JSONObject {
        val j = JSONObject().put("accion", "normal")
        if (i == null) return j
        val km = getSystemService(KeyguardManager::class.java)
        val bloqueado = km?.isKeyguardLocked == true
        val accion = i.getStringExtra("accion")
        when {
            i.action == Intent.ACTION_SEND || i.action == Intent.ACTION_SEND_MULTIPLE -> {
                j.put("accion", "compartido")
                val id = Puente.nuevoId()
                j.put("id", id)
                j.put("texto", i.getStringExtra(Intent.EXTRA_TEXT) ?: "")
                j.put("asunto", i.getStringExtra(Intent.EXTRA_SUBJECT) ?: "")
                val origen = referrer?.host ?: ""
                j.put("origen", nombreApp(origen))
                val uris = mutableListOf<Uri>()
                @Suppress("DEPRECATION")
                if (i.action == Intent.ACTION_SEND) (i.getParcelableExtra<Uri>(Intent.EXTRA_STREAM))?.let { uris.add(it) }
                else i.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM)?.let { uris.addAll(it) }
                val imgs = JSONArray()
                for (u in uris) {
                    try { imgs.put(Medios.copiarUri(this, u, id).getString("ruta")) } catch (_: Exception) {}
                }
                j.put("imagenes", imgs)
            }
            accion != null -> j.put("accion", accion)
        }
        modoBloqueo = bloqueado && (accion == "rapida" || accion == "nueva")
        if (Build.VERSION.SDK_INT >= 27) setShowWhenLocked(modoBloqueo)
        j.put("bloqueado", modoBloqueo)
        return j
    }

    private fun nombreApp(paquete: String): String = try {
        if (paquete.isEmpty()) "" else
            packageManager.getApplicationLabel(packageManager.getApplicationInfo(paquete, 0)).toString()
    } catch (_: Exception) { paquete }

    // ---------- Comunicación con la página ----------
    fun enviar(evento: String, json: String) {
        runOnUiThread {
            web.evaluateJavascript("window.alNativo && alNativo(${JSONObject.quote(evento)}, $json)", null)
        }
    }

    private fun entregar(r: Any?) {
        val cb = alResultado; alResultado = null
        cb?.invoke(r)
    }

    fun pedirPermisos(lista: Array<String>, cb: (Boolean) -> Unit) {
        val faltan = lista.filter { checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED }
        if (faltan.isEmpty()) { cb(true); return }
        alPermisos = cb
        lanzarPermisos.launch(faltan.toTypedArray())
    }

    fun dictar(cb: (String?) -> Unit) {
        val i = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "es-EC")
            .putExtra(RecognizerIntent.EXTRA_PROMPT, "Habla, Cuaderno JAT escribe")
        alResultado = { r ->
            val res = r as? androidx.activity.result.ActivityResult
            val t = res?.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()
            cb(t)
        }
        try { lanzarActividad.launch(i) } catch (_: Exception) { alResultado = null; cb(null) }
    }

    // ---------- Servir fotos, audios y videos guardados (con saltos para poder adelantar) ----------
    private fun servirArchivo(rel: String, cab: Map<String, String>): WebResourceResponse {
        return try {
            val f = Almacen.archivo(this, Uri.decode(rel))
            if (!f.isFile) return WebResourceResponse("text/plain", "utf-8", 404, "No existe", mapOf(), null)
            val ext = f.extension.lowercase()
            val mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext)
                ?: when (ext) { "json" -> "application/json"; "m4a" -> "audio/mp4"; else -> "application/octet-stream" }
            val largo = f.length()
            val rango = cab.entries.firstOrNull { it.key.equals("Range", true) }?.value
            val base = mutableMapOf("Accept-Ranges" to "bytes", "Cache-Control" to "no-cache", "Access-Control-Allow-Origin" to "*")
            if (rango != null && rango.startsWith("bytes=")) {
                val partes = rango.removePrefix("bytes=").split("-")
                val ini = partes[0].toLongOrNull() ?: 0L
                var fin = partes.getOrNull(1)?.toLongOrNull() ?: (largo - 1)
                if (fin >= largo) fin = largo - 1
                val n = fin - ini + 1
                val raf = RandomAccessFile(f, "r"); raf.seek(ini)
                val flujo = object : InputStream() {
                    var quedan = n
                    override fun read(): Int { if (quedan <= 0) return -1; quedan--; return raf.read() }
                    override fun read(b: ByteArray, off: Int, len: Int): Int {
                        if (quedan <= 0) return -1
                        val r = raf.read(b, off, minOf(len.toLong(), quedan).toInt())
                        if (r > 0) quedan -= r
                        return r
                    }
                    override fun close() = raf.close()
                }
                base["Content-Range"] = "bytes $ini-$fin/$largo"
                base["Content-Length"] = n.toString()
                WebResourceResponse(mime, null, 206, "Partial Content", base, flujo)
            } else {
                base["Content-Length"] = largo.toString()
                WebResourceResponse(mime, null, 200, "OK", base, FileInputStream(f))
            }
        } catch (e: Exception) {
            WebResourceResponse("text/plain", "utf-8", 500, "Error", mapOf(), null)
        }
    }

    fun archivoCompartible(f: File): Uri =
        androidx.core.content.FileProvider.getUriForFile(this, "$packageName.archivos", f)
}
