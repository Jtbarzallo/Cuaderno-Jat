package ec.jat.cuaderno

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Rect
import android.graphics.pdf.PdfDocument
import android.graphics.pdf.PdfRenderer
import android.location.Geocoder
import android.location.Location
import android.location.LocationManager
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.ParcelFileDescriptor
import android.provider.OpenableColumns
import android.util.Base64
import android.webkit.MimeTypeMap
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.label.ImageLabeling
import com.google.mlkit.vision.label.defaults.ImageLabelerOptions
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.zip.ZipEntry
import java.util.zip.ZipInputStream
import java.util.zip.ZipOutputStream

/** Trabajo con archivos: copiar adjuntos, leer texto en imágenes, PDF, ubicación, zip. */
object Medios {

    fun carpetaNota(c: Context, notaId: String): File {
        val limpio = notaId.replace(Regex("[^A-Za-z0-9_-]"), "")
        return File(Almacen.raiz(c), "adjuntos/$limpio").apply { mkdirs() }
    }

    private fun nombreLimpio(n: String) = n.replace(Regex("[\\\\/:*?\"<>|#%&']"), "_").take(80)

    private fun archivoLibre(dir: File, nombre: String): File {
        var f = File(dir, nombre)
        var i = 1
        while (f.exists()) {
            f = File(dir, nombre.substringBeforeLast('.') + "_$i." + nombre.substringAfterLast('.', "bin"))
            i++
        }
        return f
    }

    fun tipoDe(mime: String) = when {
        mime.startsWith("image/") -> "imagen"
        mime.startsWith("video/") -> "video"
        mime.startsWith("audio/") -> "audio"
        mime == "application/pdf" -> "pdf"
        else -> "archivo"
    }

    /** Copia un archivo elegido (foto, video, PDF, documento…) a la carpeta de la nota. */
    fun copiarUri(c: Context, u: Uri, notaId: String): JSONObject {
        var nombre = "archivo"
        c.contentResolver.query(u, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cur ->
            if (cur.moveToFirst()) nombre = cur.getString(0) ?: nombre
        }
        val mime = c.contentResolver.getType(u)
            ?: MimeTypeMap.getSingleton().getMimeTypeFromExtension(nombre.substringAfterLast('.', "").lowercase())
            ?: "application/octet-stream"
        if (!nombre.contains('.')) {
            val ext = MimeTypeMap.getSingleton().getExtensionFromMimeType(mime) ?: "bin"
            nombre = "$nombre.$ext"
        }
        val destino = archivoLibre(carpetaNota(c, notaId), nombreLimpio(nombre))
        c.contentResolver.openInputStream(u)!!.use { ent -> destino.outputStream().use { ent.copyTo(it) } }
        return infoArchivo(c, destino, mime)
    }

    fun infoArchivo(c: Context, f: File, mime0: String? = null): JSONObject {
        val mime = mime0 ?: MimeTypeMap.getSingleton().getMimeTypeFromExtension(f.extension.lowercase()) ?: "application/octet-stream"
        return JSONObject()
            .put("ruta", Almacen.relativa(c, f))
            .put("nombre", f.name)
            .put("mime", mime)
            .put("tipo", tipoDe(mime))
            .put("tamano", f.length())
    }

    fun copiarArchivo(c: Context, origen: File, notaId: String, nombre: String): File {
        val destino = archivoLibre(carpetaNota(c, notaId), nombre)
        origen.copyTo(destino, true)
        return destino
    }

    // ---------- Texto y objetos en imágenes (para buscar) ----------
    private val traduccion = mapOf(
        "Person" to "persona", "Food" to "comida", "Car" to "carro auto", "Dog" to "perro", "Cat" to "gato",
        "Plant" to "planta", "Flower" to "flor", "Tree" to "árbol", "Sky" to "cielo", "Building" to "edificio",
        "Paper" to "papel documento", "Text" to "texto", "Receipt" to "recibo factura", "Table" to "mesa",
        "Computer" to "computadora", "Phone" to "teléfono celular", "Mobile phone" to "teléfono celular",
        "Book" to "libro", "Bicycle" to "bicicleta", "Beach" to "playa", "Mountain" to "montaña",
        "Cake" to "pastel torta", "Smile" to "sonrisa", "Baby" to "bebé", "Glasses" to "lentes gafas",
        "Shoe" to "zapato", "Bag" to "bolso", "Clothing" to "ropa", "Musical instrument" to "instrumento musical",
        "Guitar" to "guitarra", "Vehicle" to "vehículo", "Wheel" to "rueda llanta", "Bird" to "pájaro ave",
        "Fruit" to "fruta", "Vegetable" to "verdura", "Drink" to "bebida", "Cup" to "taza", "Desk" to "escritorio",
        "Chair" to "silla", "Bed" to "cama", "Room" to "cuarto habitación", "Screen" to "pantalla",
        "Monitor" to "monitor", "Television" to "televisión", "Box" to "caja", "Hand" to "mano", "Event" to "evento",
        "Pizza" to "pizza", "Bread" to "pan", "Flag" to "bandera", "Road" to "calle carretera", "Bridge" to "puente",
        "River" to "río", "Lake" to "lago", "Sea" to "mar", "Snow" to "nieve", "Moon" to "luna", "Sunset" to "atardecer",
        "Church" to "iglesia", "Toy" to "juguete", "Medical" to "médico", "Bottle" to "botella", "Money" to "dinero"
    )

    fun leerImagen(c: Context, rel: String): JSONObject {
        val f = Almacen.archivo(c, rel)
        val img = InputImage.fromFilePath(c, Uri.fromFile(f))
        val r = JSONObject().put("ruta", rel)
        try {
            val texto = Tasks.await(TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS).process(img))
            r.put("texto", texto.text)
        } catch (_: Exception) { r.put("texto", "") }
        try {
            val etiquetas = Tasks.await(ImageLabeling.getClient(ImageLabelerOptions.DEFAULT_OPTIONS).process(img))
            val arr = JSONArray()
            for (e in etiquetas) if (e.confidence > 0.6f) arr.put(traduccion[e.text] ?: e.text.lowercase())
            r.put("etiquetas", arr)
        } catch (_: Exception) { r.put("etiquetas", JSONArray()) }
        return r
    }

    // ---------- PDF ----------
    /** Convierte cada página de un PDF en imagen para verla y anotarla dentro de la nota. */
    fun paginasPdf(c: Context, rel: String, notaId: String): JSONArray {
        val f = Almacen.archivo(c, rel)
        val salida = JSONArray()
        val dir = carpetaNota(c, notaId)
        ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY).use { pfd ->
            PdfRenderer(pfd).use { r ->
                val total = minOf(r.pageCount, 60)
                for (i in 0 until total) {
                    r.openPage(i).use { p ->
                        val ancho = 1240
                        val alto = (ancho.toFloat() * p.height / p.width).toInt()
                        val bmp = Bitmap.createBitmap(ancho, alto, Bitmap.Config.ARGB_8888)
                        bmp.eraseColor(Color.WHITE)
                        p.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                        val img = archivoLibre(dir, f.nameWithoutExtension.take(40) + "_p${i + 1}.jpg")
                        FileOutputStream(img).use { bmp.compress(Bitmap.CompressFormat.JPEG, 88, it) }
                        bmp.recycle()
                        salida.put(Almacen.relativa(c, img))
                    }
                }
            }
        }
        return salida
    }

    /** Arma un PDF con las imágenes dadas (páginas escaneadas o anotadas). */
    fun crearPdf(c: Context, imagenes: JSONArray, notaId: String, nombre: String): String {
        val doc = PdfDocument()
        for (i in 0 until imagenes.length()) {
            val bmp = BitmapFactory.decodeFile(Almacen.archivo(c, imagenes.getString(i)).path) ?: continue
            val ancho = 595
            val alto = (ancho.toFloat() * bmp.height / bmp.width).toInt().coerceAtLeast(1)
            val pag = doc.startPage(PdfDocument.PageInfo.Builder(ancho, alto, i + 1).create())
            val cv: Canvas = pag.canvas
            cv.drawColor(Color.WHITE)
            cv.drawBitmap(bmp, null, Rect(0, 0, ancho, alto), null)
            doc.finishPage(pag)
            bmp.recycle()
        }
        val f = archivoLibre(carpetaNota(c, notaId), nombreLimpio(nombre).removeSuffix(".pdf") + ".pdf")
        FileOutputStream(f).use { doc.writeTo(it) }
        doc.close()
        return Almacen.relativa(c, f)
    }

    /** Guarda una imagen que dibujó la página (dibujo, firma, anotación). */
    fun guardarBase64(c: Context, rel: String, datos: String) {
        val f = Almacen.archivo(c, rel)
        f.parentFile?.mkdirs()
        val b64 = datos.substringAfter("base64,")
        f.writeBytes(Base64.decode(b64, Base64.DEFAULT))
    }

    // ---------- Ubicación ----------
    @SuppressLint("MissingPermission")
    fun ubicacion(c: Context, cb: (JSONObject) -> Unit) {
        val lm = c.getSystemService(LocationManager::class.java)
        val terminar = { loc: Location? ->
            val j = JSONObject()
            if (loc == null) cb(j.put("ok", false))
            else {
                j.put("ok", true).put("lat", loc.latitude).put("lon", loc.longitude)
                try {
                    @Suppress("DEPRECATION")
                    val d = Geocoder(c, Locale("es", "EC")).getFromLocation(loc.latitude, loc.longitude, 1)?.firstOrNull()
                    if (d != null) j.put("direccion", (0..d.maxAddressLineIndex).joinToString(", ") { d.getAddressLine(it) })
                } catch (_: Exception) {}
                cb(j)
            }
        }
        val proveedor = when {
            lm.isProviderEnabled(LocationManager.GPS_PROVIDER) -> LocationManager.GPS_PROVIDER
            lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER) -> LocationManager.NETWORK_PROVIDER
            else -> null
        }
        if (proveedor == null) { cb(JSONObject().put("ok", false).put("error", "Activa la ubicación del teléfono")); return }
        if (Build.VERSION.SDK_INT >= 30) {
            lm.getCurrentLocation(proveedor, null, c.mainExecutor) { loc ->
                val l = loc ?: lm.getLastKnownLocation(LocationManager.NETWORK_PROVIDER)
                Thread { terminar(l) }.start()
            }
        } else {
            Thread { terminar(lm.getLastKnownLocation(proveedor)) }.start()
        }
    }

    // ---------- Compartir y respaldo en .zip ----------
    private fun agregar(zip: ZipOutputStream, f: File, nombre: String) {
        if (f.isDirectory) { f.listFiles()?.forEach { agregar(zip, it, "$nombre/${it.name}") }; return }
        zip.putNextEntry(ZipEntry(nombre))
        f.inputStream().use { it.copyTo(zip) }
        zip.closeEntry()
    }

    /** Empaqueta notas (con sus adjuntos) para enviarlas a otra persona. */
    fun empaquetar(c: Context, ids: JSONArray, nombre: String, extra: String?): File {
        val raiz = Almacen.raiz(c)
        val f = File(c.cacheDir, nombreLimpio(nombre) + ".cuaderno.zip")
        ZipOutputStream(FileOutputStream(f)).use { zip ->
            for (i in 0 until ids.length()) {
                val id = ids.getString(i)
                val n = File(raiz, "notas/$id.json")
                if (n.exists()) agregar(zip, n, "notas/$id.json")
                val a = File(raiz, "adjuntos/$id")
                if (a.exists()) agregar(zip, a, "adjuntos/$id")
            }
            if (extra != null) {
                zip.putNextEntry(ZipEntry("carpeta.json")); zip.write(extra.toByteArray()); zip.closeEntry()
            }
        }
        return f
    }

    /** Respaldo completo de todo Cuaderno JAT en Descargas. */
    fun respaldoCompleto(c: Context): File {
        val raiz = Almacen.raiz(c)
        val fecha = SimpleDateFormat("yyyy-MM-dd_HHmm", Locale.US).format(Date())
        val dir = if (Almacen.hayPermiso())
            File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "CuadernoJAT")
        else File(raiz, "respaldos")
        dir.mkdirs()
        val f = File(dir, "CuadernoJAT_respaldo_$fecha.zip")
        ZipOutputStream(FileOutputStream(f)).use { zip ->
            raiz.listFiles()?.filter { it.name != "respaldos" }?.forEach { agregar(zip, it, it.name) }
        }
        return f
    }

    /**
     * Recibe un paquete (.zip) compartido o un respaldo. Si la nota ya existía,
     * la versión anterior queda en el historial de cambios.
     */
    fun importar(c: Context, u: Uri): JSONObject {
        val raiz = Almacen.raiz(c).canonicalFile
        val ids = JSONArray()
        var carpeta: String? = null
        ZipInputStream(c.contentResolver.openInputStream(u)!!).use { zip ->
            var e = zip.nextEntry
            while (e != null) {
                if (!e.isDirectory) {
                    if (e.name == "carpeta.json") carpeta = zip.readBytes().toString(Charsets.UTF_8)
                    else {
                        val destino = File(raiz, e.name).canonicalFile
                        if (destino.path.startsWith(raiz.path)) {
                            destino.parentFile?.mkdirs()
                            if (e.name.startsWith("notas/") && e.name.endsWith(".json")) {
                                val id = destino.nameWithoutExtension
                                if (destino.exists()) {
                                    val h = File(raiz, "historial/$id"); h.mkdirs()
                                    destino.copyTo(File(h, "${System.currentTimeMillis()}.json"), true)
                                }
                                ids.put(id)
                            }
                            FileOutputStream(destino).use { zip.copyTo(it) }
                        }
                    }
                }
                e = zip.nextEntry
            }
        }
        return JSONObject().put("ok", true).put("ids", ids).put("carpeta", carpeta ?: JSONObject.NULL)
    }
}
