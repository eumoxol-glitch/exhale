plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// The test pages (perftest/web) are bundled into the APK; nothing loads from the network.
val webAssets = layout.buildDirectory.dir("generated/web")
val copyWeb by tasks.registering(Copy::class) {
    from(rootDir.resolve("web")) { into("web") }
    // the real app, so the Today tests measure what ships (index.html, themes, fonts from the repo root)
    from(rootDir.parentFile) { include("index.html", "themes/**", "fonts/*.woff2"); into("web/app") }
    into(webAssets)
}

android {
    namespace = "app.exhale.perftest"
    compileSdk = 34

    defaultConfig {
        applicationId = "app.exhale.perftest"
        minSdk = 29
        targetSdk = 34
        versionCode = 3
        versionName = "3"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            // a test tool, not the app: the debug key is fine and keeps it clearly apart from Exhale's key
            signingConfig = signingConfigs.getByName("debug")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    sourceSets["main"].assets.srcDir(webAssets)
    lint { checkReleaseBuilds = false; abortOnError = false }
}

tasks.named("preBuild") { dependsOn(copyWeb) }

dependencies {
    implementation("androidx.webkit:webkit:1.11.0")
}
