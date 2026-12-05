package ec.jat.cuaderno

import com.google.android.gms.tasks.Tasks
import com.google.mlkit.common.model.DownloadConditions
import com.google.mlkit.common.model.RemoteModelManager
import com.google.mlkit.vision.digitalink.DigitalInkRecognition
import com.google.mlkit.vision.digitalink.DigitalInkRecognitionModel
import com.google.mlkit.vision.digitalink.DigitalInkRecognitionModelIdentifier
import com.google.mlkit.vision.digitalink.DigitalInkRecognizerOptions
import com.google.mlkit.vision.digitalink.Ink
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
    fun reconocer(lineas: JSONArray, avisar: (JSONObject) -> Unit): JSONObject {
        val gestor = RemoteModelManager.getInstance()
        if (!Tasks.await(gestor.isModelDownloaded(modelo))) {
            avisar(JSONObject().put("estado", "descargando"))
            Tasks.await(gestor.download(modelo, DownloadConditions.Builder().build()))
        }
        val lector = DigitalInkRecognition.getClient(DigitalInkRecognizerOptions.builder(modelo).build())
        val textos = JSONArray()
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
                val r = Tasks.await(lector.recognize(tinta.build()))
                textos.put(r.candidates.firstOrNull()?.text ?: "")
            }
        } finally {
            lector.close()
        }
        return JSONObject().put("ok", true).put("lineas", textos)
    }
}
