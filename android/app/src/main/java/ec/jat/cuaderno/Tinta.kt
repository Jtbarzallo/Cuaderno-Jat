package ec.jat.cuaderno

import com.google.android.gms.tasks.Tasks
import com.google.mlkit.common.model.DownloadConditions
import com.google.mlkit.common.model.RemoteModelManager
import com.google.mlkit.vision.digitalink.DigitalInkRecognition
import com.google.mlkit.vision.digitalink.DigitalInkRecognitionModel
import com.google.mlkit.vision.digitalink.DigitalInkRecognitionModelIdentifier
import com.google.mlkit.vision.digitalink.DigitalInkRecognizerOptions
import com.google.mlkit.vision.digitalink.Ink
import com.google.mlkit.vision.digitalink.RecognitionContext
import com.google.mlkit.vision.digitalink.WritingArea
import org.json.JSONArray
import org.json.JSONObject

/**
 * Pasa la letra escrita a mano (los trazos del dibujo) a letra de imprenta.
 * Usa el reconocimiento de escritura de Google en español: el modelo (~20 MB)
 * se descarga una sola vez y después funciona sin internet.
 */
object Tinta {
    private val modelo: DigitalInkRecognitionModel by lazy {
        DigitalInkRecognitionModel.builder(DigitalInkRecognitionModelIdentifier.fromLanguageTag("es")!!).build()
    }

    /** lineas: [[ [[x,y],[x,y]...], trazo2... ], linea2...] → textos por línea. */
    fun reconocer(lineas: JSONArray, contexto: String, ancho: Float, alto: Float, avisar: (JSONObject) -> Unit): JSONObject {
        val gestor = RemoteModelManager.getInstance()
        if (!Tasks.await(gestor.isModelDownloaded(modelo))) {
            avisar(JSONObject().put("estado", "descargando"))
            Tasks.await(gestor.download(modelo, DownloadConditions.Builder().build()))
        }
        val lector = DigitalInkRecognition.getClient(DigitalInkRecognizerOptions.builder(modelo).build())
        val textos = JSONArray()
        val opciones = JSONArray()
        try {
            for (i in 0 until lineas.length()) {
                val trazos = lineas.getJSONArray(i)
                val tinta = Ink.builder()
                for (j in 0 until trazos.length()) {
                    val pts = trazos.getJSONArray(j)
                    if (pts.length() == 0) continue
                    val t = Ink.Stroke.builder()
                    for (k in 0 until pts.length()) {
                        val p = pts.getJSONArray(k)
                        t.addPoint(Ink.Point.create(p.getDouble(0).toFloat(), p.getDouble(1).toFloat()))
                    }
                    tinta.addStroke(t.build())
                }
                // El texto anterior y el tamaño del cuadro ayudan a reconocer letras sueltas
                val r = if (ancho > 0 && alto > 0) {
                    val ctx = RecognitionContext.builder().setPreContext(contexto).setWritingArea(WritingArea(ancho, alto)).build()
                    Tasks.await(lector.recognize(tinta.build(), ctx))
                } else Tasks.await(lector.recognize(tinta.build()))
                textos.put(r.candidates.firstOrNull()?.text ?: "")
                val alt = JSONArray()
                r.candidates.take(5).forEach { alt.put(it.text) }
                opciones.put(alt)
            }
        } finally {
            lector.close()
        }
        return JSONObject().put("ok", true).put("lineas", textos).put("opciones", opciones)
    }
}
