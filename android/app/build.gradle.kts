plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val numero = (System.getenv("GITHUB_RUN_NUMBER") ?: "1").toInt()

android {
    namespace = "ec.jat.cuaderno"
    compileSdk = 35

    defaultConfig {
        applicationId = "ec.jat.cuaderno"
        minSdk = 29
        targetSdk = 34
        versionCode = numero
        versionName = "1.0.$numero"
        ndk { abiFilters += listOf("arm64-v8a") }
    }

    signingConfigs {
        create("jat") {
            storeFile = file("jat.keystore")
            storePassword = "jatdatos"
            keyAlias = "jat"
            keyPassword = "jatdatos"
            storeType = "PKCS12"
        }
    }

    buildTypes {
        getByName("release") {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("jat")
        }
        getByName("debug") {
            signingConfig = signingConfigs.getByName("jat")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }

    lint {
        abortOnError = false
        checkReleaseBuilds = false
    }
}

dependencies {
    implementation("androidx.core:core:1.13.1")
    implementation("androidx.activity:activity:1.9.3")
    implementation("androidx.webkit:webkit:1.12.1")
    // Escáner de documentos de Google (detecta bordes, recorta y endereza)
    implementation("com.google.android.gms:play-services-mlkit-document-scanner:16.0.0")
    // Leer texto en fotos, escaneos y letra manuscrita (sin internet)
    implementation("com.google.mlkit:text-recognition:16.0.1")
    // Letra escrita a mano → letra de imprenta (sin internet después de bajar el modelo)
    implementation("com.google.mlkit:digital-ink-recognition:18.1.0")
    // Reconocer objetos en las fotos para la búsqueda (sin internet)
    implementation("com.google.mlkit:image-labeling:17.0.9")
    // Transcripción de audio en tiempo real sin internet (Vosk)
    implementation("net.java.dev.jna:jna:5.13.0@aar")
    implementation("com.alphacephei:vosk-android:0.3.47@aar")
}
