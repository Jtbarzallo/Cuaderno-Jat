package ec.jat.cuaderno

import android.Manifest
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.print.PrintAttributes
import android.print.PrintManager
import android.provider.Settings
import android.webkit.JavascriptInterface
import androidx.activity.result.ActivityResult
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions
import com.google.mlkit.vision.documentscanner.GmsDocumentScanning
import com.google.mlkit.vision.documentscanner.GmsDocumentScanningResult
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.concurrent.thread

/** Todo lo que la página (window.Nativo) puede pedirle al teléfono. */
class Puente(private val a: MainActivity) {

    companion object {
        private var ultimo = 0L
        @Synchronized fun nuevoId(): String {
            var t = System.currentTimeMillis()
            if (t <= ultimo) t = ultimo + 1
            ultimo = t
            return "n" + t.toString(36)
        }
    }

    private fun responder(pid: String, j: JSONObject) = a.enviar("r", j.put("pid", pid).toString())
    private fun fallo(pid: String, msg: String = "") = responder(pid, JSONObject().put("ok", false).put("error", msg))
    private fun ui(f: () -> Unit) = a.runOnUiThread { try { f() } catch (e: Exception) { a.alResultado = null } }
    private fun fecha() = SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date())

    // ---------------- Archivos ----------------
    @JavascriptInterface fun inicio(): String = a.tomarInicio()
    @JavascriptInterface fun version(): String = Actualizador.versionActual(a).first
    @JavascriptInterface fun nuevoIdNota(): String = nuevoId()
    @JavascriptInterface fun permisoArchivos(): Boolean = Almacen.hayPermiso()
    @JavascriptInterface fun carpetaRaiz(): String = Almacen.raiz(a).path

    @JavascriptInterface fun pedirPermisoArchivos() = ui {
        try {
            a.startActivity(Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, Uri.parse("package:" + a.packageName)))
        } catch (_: Exception) {
            a.startActivity(Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION))
        }
    }

    @JavascriptInterface fun leer(rel: String): String = try {
        val f = Almacen.archivo(a, rel); if (f.isFile) f.readText() else ""
    } catch (_: Exception) { "" }

    /** Escribe primero a un temporal y luego lo cambia de nombre: nunca queda una nota a medias. */
    @JavascriptInterface fun escribir(rel: String, texto: String): Boolean = try {
        val f = Almacen.archivo(a, rel)
        f.parentFile?.mkdirs()
        val tmp = File(f.path + ".tmp")
        tmp.writeText(texto)
        if (f.exists()) f.delete()
        tmp.renameTo(f)
    } catch (_: Exception) { false }

    @JavascriptInterface fun existe(rel: String): Boolean = try { Almacen.archivo(a, rel).exists() } catch (_: Exception) { false }

    @JavascriptInterface fun listar(rel: String): String {
        val arr = JSONArray()
        try {
            Almacen.archivo(a, rel).listFiles()?.forEach {
                arr.put(JSONObject().put("nombre", it.name).put("dir", it.isDirectory).put("mtime", it.lastModified()).put("tamano", it.length()))
            }
        } catch (_: Exception) {}
        return arr.toString()
    }

    /** Lee de una vez todos los .json de una carpeta (para cargar todas las notas rápido). */
    @JavascriptInterface fun leerTodos(rel: String): String {
        val arr = JSONArray()
        try {
            Almacen.archivo(a, rel).listFiles { f -> f.isFile && f.name.endsWith(".json") }?.forEach {
                try { arr.put(JSONObject(it.readText())) } catch (_: Exception) {}
            }
        } catch (_: Exception) {}
        return arr.toString()
    }

    @JavascriptInterface fun borrar(rel: String): Boolean = try {
        val f = Almacen.archivo(a, rel)
        if (f == Almacen.raiz(a).canonicalFile) false else f.deleteRecursively()
    } catch (_: Exception) { false }

    @JavascriptInterface fun guardarImagen(rel: String, datos: String): Boolean = try {
        Medios.guardarBase64(a, rel, datos); true
    } catch (_: Exception) { false }

    @JavascriptInterface fun copiarAdjunto(rel: String, notaId: String): String = try {
        val f = Almacen.archivo(a, rel)
        Medios.infoArchivo(a, Medios.copiarArchivo(a, f, notaId, f.name)).toString()
    } catch (_: Exception) { "{}" }

    @JavascriptInterface fun vibrar() {
        try {
            a.getSystemService(Vibrator::class.java)?.vibrate(VibrationEffect.createOneShot(25, VibrationEffect.DEFAULT_AMPLITUDE))
        } catch (_: Exception) {}
    }

    // ---------------- Cámara, escáner y adjuntos ----------------
    @JavascriptInterface fun escanear(pid: String, notaId: String) = ui {
        val op = GmsDocumentScannerOptions.Builder()
            .setGalleryImportAllowed(true)
            .setPageLimit(40)
            .setResultFormats(GmsDocumentScannerOptions.RESULT_FORMAT_JPEG, GmsDocumentScannerOptions.RESULT_FORMAT_PDF)
            .setScannerMode(GmsDocumentScannerOptions.SCANNER_MODE_FULL)
            .build()
        GmsDocumentScanning.getClient(op).getStartScanIntent(a)
            .addOnSuccessListener { emisor ->
                a.alResultado = { r ->
                    val res = (r as? ActivityResult)?.data?.let { GmsDocumentScanningResult.fromActivityResultIntent(it) }
                    if (res == null) fallo(pid) else thread {
                        try {
                            val f = fecha()
                            val dir = Medios.carpetaNota(a, notaId)
                            val paginas = JSONArray()
                            res.pages?.forEachIndexed { i, p ->
                                val d = File(dir, "escaneo_${f}_p${i + 1}.jpg")
                                a.contentResolver.openInputStream(p.imageUri)!!.use { ent -> d.outputStream().use { ent.copyTo(it) } }
                                paginas.put(Almacen.relativa(a, d))
                            }
                            var pdf = ""
                            res.pdf?.uri?.let { u ->
                                val d = File(dir, "escaneo_$f.pdf")
                                a.contentResolver.openInputStream(u)!!.use { ent -> d.outputStream().use { ent.copyTo(it) } }
                                pdf = Almacen.relativa(a, d)
                            }
                            responder(pid, JSONObject().put("ok", true).put("paginas", paginas).put("pdf", pdf))
                        } catch (e: Exception) { fallo(pid, e.message ?: "") }
                    }
                }
                a.lanzarEscaner.launch(IntentSenderRequest.Builder(emisor).build())
            }
            .addOnFailureListener { fallo(pid, "El escáner de Google no está disponible: actualiza Servicios de Google Play") }
    }

    @JavascriptInterface fun tomarFoto(pid: String, notaId: String) = ui {
        val f = File(Medios.carpetaNota(a, notaId), "foto_${fecha()}.jpg")
        val uri = a.archivoCompartible(f)
        a.alResultado = { ok ->
            if (ok == true && f.exists() && f.length() > 0) responder(pid, Medios.infoArchivo(a, f, "image/jpeg").put("ok", true))
            else { f.delete(); fallo(pid) }
        }
        a.lanzarFoto.launch(uri)
    }

    private fun copiarLista(pid: String, notaId: String, l: Any?) {
        val uris = (l as? List<*>)?.filterIsInstance<Uri>() ?: emptyList()
        if (uris.isEmpty()) { fallo(pid); return }
        thread {
            val arr = JSONArray()
            for (u in uris) try { arr.put(Medios.copiarUri(a, u, notaId)) } catch (_: Exception) {}
            responder(pid, JSONObject().put("ok", arr.length() > 0).put("archivos", arr))
        }
    }

    @JavascriptInterface fun elegirMedios(pid: String, notaId: String) = ui {
        a.alResultado = { l -> copiarLista(pid, notaId, l) }
        a.lanzarMedios.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageAndVideo))
    }

    @JavascriptInterface fun elegirArchivos(pid: String, notaId: String, tipo: String) = ui {
        a.alResultado = { l -> copiarLista(pid, notaId, l) }
        a.lanzarDocumento.launch(if (tipo == "pdf") arrayOf("application/pdf") else arrayOf("*/*"))
    }

    @JavascriptInterface fun importar(pid: String) = ui {
        a.alResultado = { l ->
            val u = (l as? List<*>)?.filterIsInstance<Uri>()?.firstOrNull()
            if (u == null) fallo(pid) else thread {
                try { responder(pid, Medios.importar(a, u)) } catch (e: Exception) { fallo(pid, "No es un paquete de Cuaderno JAT") }
            }
        }
        a.lanzarDocumento.launch(arrayOf("application/zip", "application/x-zip-compressed", "application/octet-stream"))
    }

    @JavascriptInterface fun ubicacion(pid: String) = ui {
        a.pedirPermisos(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)) { ok ->
            if (!ok) fallo(pid, "Sin permiso de ubicación")
            else Medios.ubicacion(a) { j -> responder(pid, j) }
        }
    }

    @JavascriptInterface fun dictar(pid: String) = ui {
        a.dictar { t -> if (t == null) fallo(pid) else responder(pid, JSONObject().put("ok", true).put("texto", t)) }
    }

    @JavascriptInterface fun leerImagen(pid: String, rel: String) {
        thread {
            try { responder(pid, Medios.leerImagen(a, rel).put("ok", true)) } catch (e: Exception) { fallo(pid) }
        }
    }

    @JavascriptInterface fun paginasPdf(pid: String, rel: String, notaId: String) {
        thread {
            try { responder(pid, JSONObject().put("ok", true).put("paginas", Medios.paginasPdf(a, rel, notaId))) }
            catch (e: Exception) { fallo(pid, "No se pudo abrir el PDF") }
        }
    }

    @JavascriptInterface fun crearPdf(pid: String, imagenes: String, notaId: String, nombre: String) {
        thread {
            try { responder(pid, JSONObject().put("ok", true).put("ruta", Medios.crearPdf(a, JSONArray(imagenes), notaId, nombre))) }
            catch (e: Exception) { fallo(pid, "No se pudo crear el PDF") }
        }
    }

    @JavascriptInterface fun reconocerEscritura(pid: String, lineas: String, contexto: String, ancho: Double, alto: Double) {
        thread {
            try { responder(pid, Tinta.reconocer(JSONArray(lineas), contexto, ancho.toFloat(), alto.toFloat()) { j -> a.enviar("tinta", j.toString()) }) }
            catch (e: Exception) { fallo(pid, "No se pudo reconocer la letra. La primera vez necesita internet para bajar el reconocimiento de escritura.") }
        }
    }

    // ---------------- Audio ----------------
    @JavascriptInterface fun modeloVozListo(): Boolean = ModeloVoz.listo(a)
    @JavascriptInterface fun descargarModeloVoz() = ModeloVoz.descargar(a) { j -> a.enviar("modelo", j.toString()) }
    @JavascriptInterface fun grabando(): Boolean = GrabadorService.activo != null

    @JavascriptInterface fun grabar(pid: String, notaId: String) = ui {
        val permisos = mutableListOf(Manifest.permission.RECORD_AUDIO)
        if (Build.VERSION.SDK_INT >= 33) permisos.add(Manifest.permission.POST_NOTIFICATIONS)
        a.pedirPermisos(permisos.toTypedArray()) {
            if (a.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                fallo(pid, "Sin permiso del micrófono"); return@pedirPermisos
            }
            val f = File(Medios.carpetaNota(a, notaId), "audio_${fecha()}.m4a")
            GrabadorService.alEvento = { ev, j -> a.enviar(ev, j.toString()) }
            GrabadorService.iniciar(a, Almacen.relativa(a, f))
            responder(pid, JSONObject().put("ok", true).put("ruta", Almacen.relativa(a, f)))
        }
    }

    @JavascriptInterface fun detenerGrabacion() = GrabadorService.detener()

    // ---------------- Huella ----------------
    @JavascriptInterface fun huellaActiva(): Boolean = Huella.activa(a)
    @JavascriptInterface fun quitarHuella() = Huella.quitar(a)
    @JavascriptInterface fun huellaGuardar(pid: String, clave: String) = ui {
        Huella.guardar(a, clave) { ok -> responder(pid, JSONObject().put("ok", ok)) }
    }
    @JavascriptInterface fun huellaLeer(pid: String) = ui {
        Huella.leer(a) { c -> if (c == null) fallo(pid) else responder(pid, JSONObject().put("ok", true).put("clave", c)) }
    }

    // ---------------- Internet (herramientas de escritura) ----------------
    @JavascriptInterface fun http(pid: String, metodo: String, url: String, cabeceras: String, cuerpo: String) {
        thread {
            try {
                val con = URL(url).openConnection() as HttpURLConnection
                con.requestMethod = metodo
                con.connectTimeout = 15000; con.readTimeout = 60000
                val cab = JSONObject(cabeceras.ifEmpty { "{}" })
                cab.keys().forEach { con.setRequestProperty(it, cab.getString(it)) }
                if (cuerpo.isNotEmpty()) { con.doOutput = true; con.outputStream.use { it.write(cuerpo.toByteArray()) } }
                val cod = con.responseCode
                val texto = (if (cod < 400) con.inputStream else con.errorStream)?.bufferedReader()?.use { it.readText() } ?: ""
                responder(pid, JSONObject().put("ok", cod < 400).put("status", cod).put("texto", texto))
            } catch (e: Exception) { fallo(pid, "Sin conexión a internet") }
        }
    }

    // ---------------- Compartir, abrir, imprimir ----------------
    @JavascriptInterface fun compartirTexto(titulo: String, texto: String) = ui {
        val i = Intent(Intent.ACTION_SEND).setType("text/plain")
            .putExtra(Intent.EXTRA_SUBJECT, titulo).putExtra(Intent.EXTRA_TEXT, texto)
        a.startActivity(Intent.createChooser(i, "Compartir nota"))
    }

    private fun compartir(f: File, mime: String, titulo: String) = ui {
        val i = Intent(Intent.ACTION_SEND).setType(mime)
            .putExtra(Intent.EXTRA_STREAM, a.archivoCompartible(f))
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        a.startActivity(Intent.createChooser(i, titulo))
    }

    @JavascriptInterface fun compartirArchivo(rel: String) {
        try {
            val f = Almacen.archivo(a, rel)
            compartir(f, android.webkit.MimeTypeMap.getSingleton().getMimeTypeFromExtension(f.extension.lowercase()) ?: "*/*", "Compartir")
        } catch (_: Exception) {}
    }

    @JavascriptInterface fun compartirNotas(ids: String, nombre: String, carpeta: String) {
        thread {
            try {
                val f = Medios.empaquetar(a, JSONArray(ids), nombre, carpeta.ifEmpty { null })
                compartir(f, "application/zip", "Compartir con…")
            } catch (_: Exception) {}
        }
    }

    @JavascriptInterface fun abrirArchivo(rel: String) = ui {
        val f = Almacen.archivo(a, rel)
        val mime = android.webkit.MimeTypeMap.getSingleton().getMimeTypeFromExtension(f.extension.lowercase()) ?: "*/*"
        val i = Intent(Intent.ACTION_VIEW).setDataAndType(a.archivoCompartible(f), mime)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        a.startActivity(Intent.createChooser(i, "Abrir con…"))
    }

    @JavascriptInterface fun abrirUrl(url: String) = ui { a.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }

    @JavascriptInterface fun abrirMapa(lat: Double, lon: Double, etiqueta: String) = ui {
        val u = Uri.parse("geo:$lat,$lon?q=$lat,$lon(" + Uri.encode(etiqueta) + ")")
        a.startActivity(Intent(Intent.ACTION_VIEW, u))
    }

    @JavascriptInterface fun imprimir(titulo: String) = ui {
        val pm = a.getSystemService(PrintManager::class.java)
        pm.print(titulo, a.web.createPrintDocumentAdapter(titulo), PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build())
    }

    @JavascriptInterface fun respaldo(pid: String) {
        thread {
            try {
                val f = Medios.respaldoCompleto(a)
                responder(pid, JSONObject().put("ok", true).put("ruta", f.path))
            } catch (e: Exception) { fallo(pid, e.message ?: "") }
        }
    }

    // ---------------- OneDrive ----------------
    @JavascriptInterface fun oneDriveEstado(): String = JSONObject()
        .put("conectado", OneDrive.conectado(a)).put("cuenta", OneDrive.cuenta(a))
        .put("idApp", OneDrive.idApp(a)).put("soloWifi", OneDrive.soloWifi(a)).toString()
    @JavascriptInterface fun conectarOneDrive(cliente: String) = OneDrive.conectar(a, cliente) { j -> a.enviar("onedrive", j.toString()) }
    @JavascriptInterface fun desconectarOneDrive() = OneDrive.desconectar(a)
    @JavascriptInterface fun soloWifi(v: Boolean) = OneDrive.setSoloWifi(a, v)
    @JavascriptInterface fun sincronizar(manual: Boolean) = OneDrive.sincronizar(a, manual) { j -> a.enviar("onedrive", j.toString()) }

    // ---------------- Actualizaciones ----------------
    @JavascriptInterface fun buscarActualizacion(pid: String) = Actualizador.buscar(a) { j -> responder(pid, JSONObject(j)) }
    @JavascriptInterface fun instalarActualizacion(url: String) = Actualizador.descargarEInstalar(a, url) { j -> a.enviar("actualizacion", j) }
}
