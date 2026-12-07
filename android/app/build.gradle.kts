import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
}

fun loadProps(fileName: String): Properties = Properties().apply {
    val file = rootProject.file(fileName)
    if (file.exists()) {
        file.inputStream().use { load(it) }
    }
}

val localProps = loadProps("local.properties")
val keystoreProps = loadProps("keystore.properties")

// Configure your deployed backend URL in android/local.properties (BACKEND_BASE_URL=https://...)
// or pass -PBACKEND_BASE_URL=https://... on the Gradle command line.
// NEVER place GEMINI_API_KEY or private credentials inside Android source code or BuildConfig.
val rawBackendUrl = (
    project.findProperty("BACKEND_BASE_URL") as? String
        ?: System.getenv("JARVIS_BACKEND_BASE_URL")
        ?: localProps.getProperty("BACKEND_BASE_URL")
        ?: "http://10.0.2.2:3000"
).trim().trimEnd('/')

val escapedBackendUrl = rawBackendUrl
    .replace("\\", "\\\\")
    .replace("\"", "\\\"")

// Optional release signing loaded strictly from keystore.properties or environment variables.
// When omitted, assembleRelease produces an unsigned release APK for manual signing later.
val releaseStoreFile = (
    keystoreProps.getProperty("storeFile")
        ?: System.getenv("JARVIS_KEYSTORE_PATH")
        ?: ""
).trim()
val releaseStorePassword = (
    keystoreProps.getProperty("storePassword")
        ?: System.getenv("JARVIS_KEYSTORE_PASSWORD")
        ?: ""
).trim()
val releaseKeyAlias = (
    keystoreProps.getProperty("keyAlias")
        ?: System.getenv("JARVIS_KEY_ALIAS")
        ?: ""
).trim()
val releaseKeyPassword = (
    keystoreProps.getProperty("keyPassword")
        ?: System.getenv("JARVIS_KEY_PASSWORD")
        ?: ""
).trim()

val hasReleaseSigning = releaseStoreFile.isNotEmpty() &&
    releaseStorePassword.isNotEmpty() &&
    releaseKeyAlias.isNotEmpty() &&
    releaseKeyPassword.isNotEmpty()

android {
    // Keep Kotlin/R namespace stable while publishing under applicationId com.jarvisai.assistant.
    namespace = "com.jarvisai.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.jarvisai.assistant"
        minSdk = 26
        targetSdk = 35
        versionCode = 2
        versionName = "2.0.0"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        buildConfigField("String", "BACKEND_BASE_URL", "\"$escapedBackendUrl\"")
    }

    signingConfigs {
        if (hasReleaseSigning) {
            create("release") {
                val resolvedStore = rootProject.file(releaseStoreFile)
                storeFile = if (resolvedStore.exists()) resolvedStore else file(releaseStoreFile)
                storePassword = releaseStorePassword
                keyAlias = releaseKeyAlias
                keyPassword = releaseKeyPassword
                enableV1Signing = true
                enableV2Signing = true
                enableV3Signing = true
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            isDebuggable = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            if (hasReleaseSigning) {
                signingConfig = signingConfigs.getByName("release")
            }
        }
        debug {
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
            isDebuggable = true
        }
    }

    bundle {
        // Keep all 17 in-app selectable languages available inside Google Play AAB installs.
        language {
            enableSplit = false
        }
        density {
            enableSplit = true
        }
        abi {
            enableSplit = true
        }
    }

    lint {
        checkReleaseBuilds = true
        abortOnError = true
        warningsAsErrors = false
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.core.splashscreen)
    implementation(libs.androidx.appcompat)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.activity.compose)
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.ui)
    implementation(libs.androidx.ui.graphics)
    implementation(libs.androidx.ui.tooling.preview)
    implementation(libs.androidx.material3)
    implementation(libs.androidx.material.icons.extended)
    implementation(libs.androidx.navigation.compose)
    implementation(libs.androidx.datastore.preferences)
    implementation(libs.androidx.documentfile)
    implementation(libs.androidx.biometric)
    implementation(libs.okhttp)
    implementation(libs.kotlinx.coroutines.android)
    implementation(libs.kotlinx.serialization.json)

    testImplementation(libs.junit)
    debugImplementation(libs.androidx.ui.tooling)
}
