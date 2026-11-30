plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// The web app (index.html and icons at the repo root) is bundled into the APK at build time,
// so the Android app always ships the same screens as the web version.
val webRoot = rootDir.parentFile
val webAssets = layout.buildDirectory.dir("generated/web")
val copyWeb by tasks.registering(Sync::class) {
    from(webRoot) { include("index.html", "icon-192.png", "icon-512.png", "manifest.json", "fonts/*.woff2", "fonts/OFL-*.txt", "themes/**", "img/*.webp", "CREDITS.md") }
    into(webAssets.map { it.dir("www") })
}

val keystorePath: String? = System.getenv("KEYSTORE_FILE")?.takeIf { file(it).exists() }

android {
    namespace = "app.exhale"
    compileSdk = 34

    defaultConfig {
        applicationId = "app.exhale"
        minSdk = 29
        targetSdk = 34
        versionCode = (System.getenv("VERSION_CODE") ?: "1").toInt()
        versionName = "1.0.$versionCode"
    }

    signingConfigs {
        create("release") {
            if (keystorePath != null) {
                storeFile = file(keystorePath)
                storePassword = System.getenv("KEYSTORE_PASSWORD")
                keyAlias = "exhale"
                keyPassword = System.getenv("KEYSTORE_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = if (keystorePath != null) signingConfigs.getByName("release") else signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }

    sourceSets["main"].assets.srcDir(webAssets)

    lint {
        checkReleaseBuilds = false
        abortOnError = false
    }
}

tasks.named("preBuild") { dependsOn(copyWeb) }

dependencies {
    implementation("androidx.core:core:1.13.1")
    implementation("androidx.webkit:webkit:1.11.0")
}
