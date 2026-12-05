package ec.jat.cuaderno

import android.app.PendingIntent
import android.content.Intent
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService

/** Botón "Nota rápida" del panel de ajustes rápidos: abre una nota nueva al instante, incluso con el teléfono bloqueado. */
class MosaicoNotaRapida : TileService() {

    override fun onStartListening() {
        qsTile?.apply { state = Tile.STATE_INACTIVE; label = "Nota rápida"; updateTile() }
    }

    override fun onClick() {
        val i = Intent(this, MainActivity::class.java)
            .setAction("ec.jat.cuaderno.ACCION")
            .putExtra("accion", "rapida")
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        if (Build.VERSION.SDK_INT >= 34) {
            val pi = PendingIntent.getActivity(this, 3, i, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            startActivityAndCollapse(pi)
        } else {
            @Suppress("DEPRECATION")
            startActivityAndCollapse(i)
        }
    }
}
