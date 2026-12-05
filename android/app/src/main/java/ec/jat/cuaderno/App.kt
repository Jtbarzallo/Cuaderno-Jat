package ec.jat.cuaderno

import android.app.Application
import android.content.Context
import android.os.Environment
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** Guarda los errores inesperados en un archivo (respaldo para revisar fallas). */
class App : Application() {
    override fun onCreate() {
        super.onCreate()
        val anterior = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { t, e ->
            try {
                val f = File(Almacen.raiz(this), "errores.txt")
                val hora = SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US).format(Date())
                f.appendText("\n[$hora]\n" + android.util.Log.getStackTraceString(e))
            } catch (_: Exception) {}
            anterior?.uncaughtException(t, e)
        }
    }
}

/**
 * Dónde viven las notas. REGLA DE RESPALDO: todo va a Documentos/CuadernoJAT
 * (carpeta pública), así sobrevive si se desinstala la app o se borran sus datos.
 * Si todavía no hay permiso de archivos, se usa una carpeta privada y al dar el
 * permiso se copia todo a Documentos.
 */
object Almacen {
    fun publica(): File =
        File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS), "CuadernoJAT")

    fun privada(c: Context): File = File(c.getExternalFilesDir(null) ?: c.filesDir, "CuadernoJAT")

    fun hayPermiso(): Boolean = Environment.isExternalStorageManager()

    fun raiz(c: Context): File {
        val d = if (hayPermiso()) publica() else privada(c)
        if (!d.exists()) d.mkdirs()
        return d
    }

    /** Copia lo que quedó en la carpeta privada a Documentos/CuadernoJAT (sin pisar lo que ya existe). */
    fun migrar(c: Context) {
        if (!hayPermiso()) return
        val origen = privada(c)
        if (!origen.exists()) return
        val destino = publica()
        destino.mkdirs()
        origen.walkTopDown().forEach { f ->
            if (f.isFile) {
                val rel = f.relativeTo(origen).path
                val d = File(destino, rel)
                if (!d.exists()) {
                    d.parentFile?.mkdirs()
                    f.copyTo(d)
                }
            }
        }
        origen.deleteRecursively()
    }

    /** Convierte una ruta relativa que manda la página en un archivo seguro dentro de la raíz. */
    fun archivo(c: Context, rel: String): File {
        val raiz = raiz(c).canonicalFile
        val f = File(raiz, rel.trimStart('/')).canonicalFile
        if (!f.path.startsWith(raiz.path)) throw SecurityException("Ruta fuera de Cuaderno JAT")
        return f
    }

    fun relativa(c: Context, f: File): String = f.canonicalFile.relativeTo(raiz(c).canonicalFile).path
}
