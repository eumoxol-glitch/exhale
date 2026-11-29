plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// The test pages (perftest/web) are bundled into the APK; nothing loads from the network.
val webAssets = layout.buildDirectory.dir("generated/web")
val copyWeb by tasks.registering(Copy::class) {
    from(rootDir.resolve("web")) { into("web") }
    into(webAssets)
}

android {
    namespace = "app.exhale.perftest"
    compileSdk = 34

    defaultConfig {
        applicationId = "app.exhale.perftest"
        minSdk = 29
        targetSdk = 34
        versionCode = 1
        versionName = "1"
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
