package ec.jat.cuaderno

import android.content.Context
import android.hardware.biometrics.BiometricPrompt
import android.os.Build
import android.os.CancellationSignal
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Abrir notas bloqueadas con la huella: la contraseña de notas se guarda cifrada
 * con una llave del teléfono que solo se abre con la huella.
 */
object Huella {
    private const val ALIAS = "cuaderno_jat_huella"
    private fun prefs(c: Context) = c.getSharedPreferences("huella", Context.MODE_PRIVATE)

    fun activa(c: Context) = prefs(c).contains("dato")
    fun quitar(c: Context) {
        prefs(c).edit().clear().apply()
        try { KeyStore.getInstance("AndroidKeyStore").apply { load(null) }.deleteEntry(ALIAS) } catch (_: Exception) {}
    }

    private fun llave(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getKey(ALIAS, null) as? SecretKey)?.let { return it }
        val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        val spec = KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setUserAuthenticationRequired(true)
            .setInvalidatedByBiometricEnrollment(true)
        if (Build.VERSION.SDK_INT >= 30) spec.setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG)
        gen.init(spec.build())
        return gen.generateKey()
    }

    private fun pedir(c: Context, titulo: String, cifrador: Cipher, cb: (Cipher?) -> Unit) {
        val ej = c.mainExecutor
        val p = BiometricPrompt.Builder(c)
            .setTitle(titulo)
            .setSubtitle("Cuaderno JAT")
            .setNegativeButton("Usar contraseña", ej) { _, _ -> cb(null) }
            .build()
        p.authenticate(BiometricPrompt.CryptoObject(cifrador), CancellationSignal(), ej,
            object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(r: BiometricPrompt.AuthenticationResult) = cb(r.cryptoObject?.cipher)
                override fun onAuthenticationError(code: Int, msg: CharSequence) = cb(null)
            })
    }

    fun guardar(c: Context, clave: String, cb: (Boolean) -> Unit) {
        try {
            val ci = Cipher.getInstance("AES/GCM/NoPadding")
            ci.init(Cipher.ENCRYPT_MODE, llave())
            pedir(c, "Confirma con tu huella", ci) { listo ->
                if (listo == null) { cb(false); return@pedir }
                try {
                    val dato = listo.doFinal(clave.toByteArray())
                    prefs(c).edit()
                        .putString("dato", Base64.encodeToString(dato, Base64.NO_WRAP))
                        .putString("iv", Base64.encodeToString(listo.iv, Base64.NO_WRAP)).apply()
                    cb(true)
                } catch (_: Exception) { cb(false) }
            }
        } catch (_: Exception) { quitar(c); cb(false) }
    }

    fun leer(c: Context, cb: (String?) -> Unit) {
        val dato = prefs(c).getString("dato", null)
        val iv = prefs(c).getString("iv", null)
        if (dato == null || iv == null) { cb(null); return }
        try {
            val ci = Cipher.getInstance("AES/GCM/NoPadding")
            ci.init(Cipher.DECRYPT_MODE, llave(), GCMParameterSpec(128, Base64.decode(iv, Base64.NO_WRAP)))
            pedir(c, "Abrir nota bloqueada", ci) { listo ->
                if (listo == null) { cb(null); return@pedir }
                try { cb(String(listo.doFinal(Base64.decode(dato, Base64.NO_WRAP)))) } catch (_: Exception) { cb(null) }
            }
        } catch (_: Exception) {
            // La huella cambió: hay que volver a activarla
            quitar(c); cb(null)
        }
    }
}
