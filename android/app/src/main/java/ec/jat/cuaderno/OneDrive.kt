package ec.jat.cuaderno

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.io.RandomAccessFile
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone
import kotlin.concurrent.thread

/**
 * Sincroniza Documentos/CuadernoJAT con la carpeta OneDrive/CuadernoJAT
 * (cuenta personal Hotmail/Outlook) usando Microsoft Graph.
 * Para conectarse hace falta un "ID de aplicación" de Microsoft (se pega en Ajustes).
 */
object OneDrive {
    private const val LOGIN = "https://login.microsoftonline.com/consumers/oauth2/v2.0"
    private const val GRAPH = "https://graph.microsoft.com/v1.0/me/drive/root:/CuadernoJAT"
    private const val ALCANCE = "Files.ReadWrite offline_access User.Read"
    @Volatile var ocupado = false

    private fun p(c: Context) = c.getSharedPreferences("onedrive", Context.MODE_PRIVATE)
    fun conectado(c: Context) = p(c).contains("refresh")
    fun idApp(c: Context) = p(c).getString("cliente", "") ?: ""
    fun cuenta(c: Context) = p(c).getString("cuenta", "") ?: ""
    fun desconectar(c: Context) = p(c).edit().remove("refresh").remove("token").remove("vence").remove("cuenta").apply()

    fun soloWifi(c: Context) = p(c).getBoolean("solo_wifi", true)
    fun setSoloWifi(c: Context, v: Boolean) = p(c).edit().putBoolean("solo_wifi", v).apply()

    private fun formulario(url: String, datos: Map<String, String>): JSONObject {
        val con = URL(url).openConnection() as HttpURLConnection
        con.requestMethod = "POST"; con.doOutput = true
        con.setRequestProperty("Content-Type", "application/x-www-form-urlencoded")
        val cuerpo = datos.entries.joinToString("&") { it.key + "=" + URLEncoder.encode(it.value, "UTF-8") }
        con.outputStream.use { it.write(cuerpo.toByteArray()) }
        val flujo = if (con.responseCode < 400) con.inputStream else con.errorStream
        return JSONObject(flujo.bufferedReader().use { it.readText() })
    }

    /** Paso 1: Microsoft da un código para escribir en microsoft.com/devicelogin. */
    fun conectar(c: Context, cliente: String, avisar: (JSONObject) -> Unit) {
        p(c).edit().putString("cliente", cliente.trim()).apply()
        thread {
            try {
                val r = formulario("$LOGIN/devicecode", mapOf("client_id" to cliente.trim(), "scope" to ALCANCE))
                if (!r.has("device_code")) {
                    avisar(JSONObject().put("estado", "error").put("error", r.optString("error_description", "Microsoft no aceptó el ID")))
                    return@thread
                }
                avisar(JSONObject().put("estado", "codigo").put("codigo", r.getString("user_code"))
                    .put("url", r.optString("verification_uri", "https://microsoft.com/devicelogin")))
                val fin = System.currentTimeMillis() + r.optLong("expires_in", 900) * 1000
                var espera = r.optLong("interval", 5) * 1000
                while (System.currentTimeMillis() < fin) {
                    Thread.sleep(espera)
                    val t = formulario("$LOGIN/token", mapOf(
                        "grant_type" to "urn:ietf:params:oauth:grant-type:device_code",
                        "client_id" to cliente.trim(), "device_code" to r.getString("device_code")))
                    when {
                        t.has("access_token") -> {
                            guardarToken(c, t)
                            val yo = pedir(c, "GET", "https://graph.microsoft.com/v1.0/me", null)
                            val cuenta = JSONObject(yo).optString("userPrincipalName", JSONObject(yo).optString("displayName"))
                            p(c).edit().putString("cuenta", cuenta).apply()
                            avisar(JSONObject().put("estado", "conectado").put("cuenta", cuenta))
                            return@thread
                        }
                        t.optString("error") == "slow_down" -> espera += 5000
                        t.optString("error") == "authorization_pending" -> {}
                        else -> { avisar(JSONObject().put("estado", "error").put("error", t.optString("error_description"))); return@thread }
                    }
                }
                avisar(JSONObject().put("estado", "error").put("error", "Se acabó el tiempo para escribir el código"))
            } catch (e: Exception) {
                avisar(JSONObject().put("estado", "error").put("error", e.message ?: "Sin conexión"))
            }
        }
    }

    private fun guardarToken(c: Context, t: JSONObject) {
        p(c).edit()
            .putString("token", t.getString("access_token"))
            .putString("refresh", t.optString("refresh_token", p(c).getString("refresh", "")))
            .putLong("vence", System.currentTimeMillis() + (t.optLong("expires_in", 3600) - 120) * 1000)
            .apply()
    }

    private fun token(c: Context): String {
        if (System.currentTimeMillis() < p(c).getLong("vence", 0)) return p(c).getString("token", "")!!
        val t = formulario("$LOGIN/token", mapOf(
            "grant_type" to "refresh_token", "client_id" to idApp(c),
            "refresh_token" to p(c).getString("refresh", "")!!, "scope" to ALCANCE))
        if (!t.has("access_token")) throw Exception("Vuelve a conectar OneDrive")
        guardarToken(c, t)
        return t.getString("access_token")
    }

    private fun pedir(c: Context, metodo: String, url: String, cuerpo: ByteArray?, tipo: String = "application/octet-stream"): String {
        val con = URL(url).openConnection() as HttpURLConnection
        con.requestMethod = metodo
        con.setRequestProperty("Authorization", "Bearer " + token(c))
        con.connectTimeout = 20000; con.readTimeout = 60000
        if (cuerpo != null) {
            con.doOutput = true
            con.setRequestProperty("Content-Type", tipo)
            con.outputStream.use { it.write(cuerpo) }
        }
        val codigo = con.responseCode
        if (codigo == 404) throw NoSuchElementException()
        val flujo = if (codigo < 400) con.inputStream else con.errorStream
        val texto = flujo?.bufferedReader()?.use { it.readText() } ?: ""
        if (codigo >= 400) throw Exception("OneDrive respondió $codigo")
        return texto
    }

    private fun ruta(rel: String) = rel.split('/').joinToString("/") { URLEncoder.encode(it, "UTF-8").replace("+", "%20") }

    private val fechaIso = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }
    private fun milis(iso: String) = try { fechaIso.parse(iso.take(19))!!.time } catch (_: Exception) { 0L }

    /** Lista todo lo que hay en OneDrive/CuadernoJAT: ruta → (fecha, enlace de descarga). */
    private fun listarRemoto(c: Context, sub: String, salida: MutableMap<String, Pair<String, String>>) {
        var url: String? = (if (sub.isEmpty()) GRAPH else "$GRAPH/${ruta(sub)}") + ":/children?\$top=999"
        while (url != null) {
            val j = try { JSONObject(pedir(c, "GET", url, null)) } catch (_: NoSuchElementException) { return }
            val arr = j.getJSONArray("value")
            for (i in 0 until arr.length()) {
                val it = arr.getJSONObject(i)
                val rel = if (sub.isEmpty()) it.getString("name") else "$sub/${it.getString("name")}"
                if (it.has("folder")) listarRemoto(c, rel, salida)
                else salida[rel] = Pair(it.optString("lastModifiedDateTime"), it.optString("@microsoft.graph.downloadUrl"))
            }
            url = j.optString("@odata.nextLink", "").ifEmpty { null }
        }
    }

    private fun subir(c: Context, f: File, rel: String): String {
        if (f.length() < 4 * 1024 * 1024) {
            return JSONObject(pedir(c, "PUT", "$GRAPH/${ruta(rel)}:/content", f.readBytes())).optString("lastModifiedDateTime")
        }
        val sesion = JSONObject(pedir(c, "POST", "$GRAPH/${ruta(rel)}:/createUploadSession",
            "{\"item\":{\"@microsoft.graph.conflictBehavior\":\"replace\"}}".toByteArray(), "application/json"))
        val destino = sesion.getString("uploadUrl")
        val total = f.length()
        val trozo = 320 * 1024 * 10
        var desde = 0L
        var ultimo = ""
        RandomAccessFile(f, "r").use { raf ->
            while (desde < total) {
                val n = minOf(trozo.toLong(), total - desde).toInt()
                val b = ByteArray(n); raf.seek(desde); raf.readFully(b)
                val con = URL(destino).openConnection() as HttpURLConnection
                con.requestMethod = "PUT"; con.doOutput = true
                con.setRequestProperty("Content-Range", "bytes $desde-${desde + n - 1}/$total")
                con.outputStream.use { it.write(b) }
                val cod = con.responseCode
                if (cod >= 400) throw Exception("Falló la subida ($cod)")
                if (cod == 200 || cod == 201) ultimo = JSONObject(con.inputStream.bufferedReader().readText()).optString("lastModifiedDateTime")
                desde += n
            }
        }
        return ultimo
    }

    private fun hayRedPermitida(c: Context): Boolean {
        val cm = c.getSystemService(ConnectivityManager::class.java)
        val cap = cm.getNetworkCapabilities(cm.activeNetwork) ?: return false
        if (!cap.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)) return false
        return !soloWifi(c) || cap.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
    }

    /** Sube lo nuevo del teléfono y baja lo nuevo de OneDrive. Nunca borra nada. */
    fun sincronizar(c: Context, manual: Boolean, avisar: (JSONObject) -> Unit) {
        if (ocupado || !conectado(c)) return
        if (!hayRedPermitida(c)) {
            if (manual) avisar(JSONObject().put("estado", "error").put("error", if (soloWifi(c)) "Conéctate a WiFi" else "Sin internet"))
            return
        }
        ocupado = true
        thread {
            var subidos = 0; var bajados = 0
            try {
                avisar(JSONObject().put("estado", "sincronizando"))
                val raiz = Almacen.raiz(c)
                val fEstado = File(c.filesDir, "onedrive_estado.json")
                val estado = if (fEstado.exists()) JSONObject(fEstado.readText()) else JSONObject()
                val remoto = mutableMapOf<String, Pair<String, String>>()
                listarRemoto(c, "", remoto)
                val locales = raiz.walkTopDown().filter { it.isFile }
                    .map { it.relativeTo(raiz).path.replace('\\', '/') to it }
                    .filter { !it.first.startsWith("respaldos/") && it.first != "errores.txt" }
                    .toMap()

                for ((rel, f) in locales) {
                    val e = estado.optJSONObject(rel)
                    val r = remoto[rel]
                    val cambioLocal = e == null || f.lastModified() != e.optLong("local")
                    val cambioRemoto = r != null && (e == null || r.first != e.optString("remoto"))
                    val esNota = rel.startsWith("notas/")
                    val hist = File(raiz, "historial/${f.nameWithoutExtension}")
                    val accion = when {
                        r == null -> "subir"
                        cambioLocal && !cambioRemoto -> "subir"
                        !cambioLocal && cambioRemoto -> "bajar"
                        cambioLocal && cambioRemoto -> {
                            // Conflicto: gana la más nueva; la otra queda en el historial de la nota
                            if (f.lastModified() >= milis(r.first)) {
                                if (esNota) { hist.mkdirs(); bajar(r.second, File(hist, "${milis(r.first)}.json")) }
                                "subir"
                            } else "bajar"
                        }
                        else -> ""
                    }
                    if (accion == "subir") {
                        val fecha = subir(c, f, rel)
                        estado.put(rel, JSONObject().put("local", f.lastModified()).put("remoto", fecha))
                        subidos++
                    } else if (accion == "bajar" && r != null) {
                        if (esNota) { hist.mkdirs(); f.copyTo(File(hist, "${f.lastModified()}.json"), true) }
                        bajar(r.second, f)
                        estado.put(rel, JSONObject().put("local", f.lastModified()).put("remoto", r.first))
                        bajados++
                    }
                }
                for ((rel, r) in remoto) {
                    if (locales.containsKey(rel)) continue
                    val f = File(raiz, rel)
                    if (!f.canonicalPath.startsWith(raiz.canonicalPath)) continue
                    f.parentFile?.mkdirs()
                    bajar(r.second, f)
                    estado.put(rel, JSONObject().put("local", f.lastModified()).put("remoto", r.first))
                    bajados++
                }
                fEstado.writeText(estado.toString())
                avisar(JSONObject().put("estado", "listo").put("subidos", subidos).put("bajados", bajados))
            } catch (e: Exception) {
                avisar(JSONObject().put("estado", "error").put("error", e.message ?: "No se pudo sincronizar"))
            } finally {
                ocupado = false
            }
        }
    }

    private fun bajar(url: String, f: File) {
        val con = URL(url).openConnection() as HttpURLConnection
        con.connectTimeout = 20000; con.readTimeout = 60000
        val tmp = File(f.path + ".bajando")
        con.inputStream.use { ent -> FileOutputStream(tmp).use { ent.copyTo(it) } }
        if (f.exists()) f.delete()
        tmp.renameTo(f)
    }
}
