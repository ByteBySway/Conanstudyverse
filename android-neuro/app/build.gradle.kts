import java.io.File
import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
    alias(libs.plugins.hilt)
    alias(libs.plugins.ksp)
}

// Apply Google Services plugin only when google-services.json is placed in app/
if (file("google-services.json").exists()) {
    apply(plugin = "com.google.gms.google-services")
}

// Load optional local signing properties (never committed to Git).
val keystoreProperties = Properties().apply {
    val propsFile = rootProject.file("keystore.properties")
    if (propsFile.exists()) {
        propsFile.inputStream().use { load(it) }
    }
}

fun readSigningValue(envKey: String, propKey: String): String? =
    System.getenv(envKey)?.takeIf { it.isNotBlank() }
        ?: keystoreProperties.getProperty(propKey)?.takeIf { it.isNotBlank() }

fun resolveKeystoreFile(rawPath: String?): File? {
    if (rawPath.isNullOrBlank()) return null
    val candidate = File(rawPath)
    if (candidate.isAbsolute && candidate.exists()) return candidate
    val fromRoot = rootProject.file(rawPath)
    if (fromRoot.exists()) return fromRoot
    val fromModule = file(rawPath)
    if (fromModule.exists()) return fromModule
    return null
}

val releaseKeystoreFile = resolveKeystoreFile(readSigningValue("NEURO_KEYSTORE_FILE", "storeFile"))
val releaseStorePassword = readSigningValue("NEURO_KEYSTORE_PASSWORD", "storePassword")
val releaseKeyAlias = readSigningValue("NEURO_KEY_ALIAS", "keyAlias")
val releaseKeyPassword = readSigningValue("NEURO_KEY_PASSWORD", "keyPassword")

val hasCompleteReleaseSigning =
    releaseKeystoreFile != null &&
        releaseStorePassword != null &&
        releaseKeyAlias != null &&
        releaseKeyPassword != null

val appVersionCode = (System.getenv("NEURO_VERSION_CODE") ?: "1").toIntOrNull() ?: 1
val appVersionName = System.getenv("NEURO_VERSION_NAME")?.takeIf { it.isNotBlank() } ?: "0.1.0"

android {
    namespace = "com.conan.neuro"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.conan.neuro"
        minSdk = 29 // Android 10
        targetSdk = 35
        versionCode = appVersionCode
        versionName = appVersionName

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        vectorDrawables {
            useSupportLibrary = true
        }

        // Only public, non-secret backend endpoint configuration lives in BuildConfig.
        // Private AI provider API keys stay strictly server-side on the CONAN backend.
        buildConfigField(
            "String",
            "CONAN_API_BASE_URL",
            "\"${System.getenv("CONAN_API_BASE_URL") ?: "https://conanstudy.co.in/"}\""
        )
        buildConfigField(
            "String",
            "CONAN_FIRESTORE_DB_ID",
            "\"ai-studio-studyversecbsecl-6cf7e296-fb19-4094-a737-29fef25db63e\""
        )
    }

    signingConfigs {
        create("release") {
            if (hasCompleteReleaseSigning) {
                storeFile = releaseKeystoreFile
                storePassword = releaseStorePassword
                keyAlias = releaseKeyAlias
                keyPassword = releaseKeyPassword
                enableV1Signing = true
                enableV2Signing = true
                enableV3Signing = true
                enableV4Signing = false
            }
        }
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
            isDebuggable = true
            isMinifyEnabled = false
            isShrinkResources = false
        }
        release {
            isDebuggable = false
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            if (hasCompleteReleaseSigning) {
                signingConfig = signingConfigs.getByName("release")
            }
        }
    }

    // Rename output APKs cleanly for distribution (e.g. conan-neuro-v0.1.0-release.apk)
    applicationVariants.all {
        val variantName = name
        val vName = versionName
        outputs.all {
            val outputImpl = this as? com.android.build.gradle.internal.api.BaseVariantOutputImpl
            outputImpl?.outputFileName = "conan-neuro-v${vName}-${variantName}.apk"
        }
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

    bundle {
        language { enableSplit = false } // Keep EN/HI voice & UI resources intact
        density { enableSplit = true }
        abi { enableSplit = true }
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }

    lint {
        abortOnError = true
        warningsAsErrors = false
        checkReleaseBuilds = true
    }
}

// Fail fast if a signed release build is requested without complete keystore credentials.
val verifyReleaseSigning by tasks.registering {
    group = "verification"
    description = "Verifies that release keystore file and credentials are configured."
    doLast {
        if (!hasCompleteReleaseSigning) {
            val missing = buildList {
                if (releaseKeystoreFile == null) add("storeFile / NEURO_KEYSTORE_FILE (file missing or unset)")
                if (releaseStorePassword == null) add("storePassword / NEURO_KEYSTORE_PASSWORD")
                if (releaseKeyAlias == null) add("keyAlias / NEURO_KEY_ALIAS")
                if (releaseKeyPassword == null) add("keyPassword / NEURO_KEY_PASSWORD")
            }
            throw GradleException(
                "CONAN NEURO release signing is incomplete. Missing: ${missing.joinToString(", ")}.\n" +
                    "Copy android-neuro/keystore.properties.example to android-neuro/keystore.properties " +
                    "or export the NEURO_* environment variables before running assembleRelease.\n" +
                    "See android-neuro/SIGNING_AND_BUILD.md for full instructions."
            )
        }
    }
}

// Convenient single command: gradle :app:buildSignedReleaseApk
val buildSignedReleaseApk by tasks.registering {
    group = "build"
    description = "Validates release signing credentials and builds the signed release APK."
    dependsOn(verifyReleaseSigning, "assembleRelease")
    doLast {
        val apk = layout.buildDirectory
            .file("outputs/apk/release/conan-neuro-v${appVersionName}-release.apk")
            .get()
            .asFile
        logger.lifecycle("Signed release APK ready: ${apk.absolutePath}")
    }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.core.splashscreen)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.activity.compose)

    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.compose.ui.graphics)
    implementation(libs.androidx.compose.ui.tooling.preview)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.compose.material.icons.extended)
    implementation(libs.androidx.navigation.compose)
    debugImplementation(libs.androidx.compose.ui.tooling)

    implementation(libs.hilt.android)
    ksp(libs.hilt.compiler)
    implementation(libs.androidx.hilt.navigation.compose)

    implementation(libs.androidx.room.runtime)
    implementation(libs.androidx.room.ktx)
    ksp(libs.androidx.room.compiler)

    implementation(libs.retrofit)
    implementation(libs.retrofit.kotlinx.serialization)
    implementation(libs.okhttp)
    implementation(libs.okhttp.sse)
    implementation(libs.okhttp.logging)
    implementation(libs.kotlinx.serialization.json)
    implementation(libs.kotlinx.coroutines.android)
    implementation(libs.kotlinx.coroutines.play.services)

    implementation(libs.androidx.security.crypto)
    implementation(libs.androidx.datastore.preferences)

    implementation(platform(libs.firebase.bom))
    implementation(libs.firebase.auth)
    implementation(libs.firebase.firestore)

    implementation(libs.coil.compose)
}
