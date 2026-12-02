plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "io.github.snippe187.tppeak"
    compileSdk = 34

    defaultConfig {
        applicationId = "io.github.snippe187.tppeak"
        minSdk = 24
        targetSdk = 34
        versionCode = 1
        versionName = rootProject.file("VERSION").readText().trim()
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    testOptions {
        unitTests.isReturnDefaultValues = true
    }
}

// Demo-Modus: Die Weboberfläche des Xiaomi-Geräts und das Mock-Backend kommen beim Bauen als Dateien in die App.
val demoAssets = layout.buildDirectory.dir("generated/demoAssets")
val copyDemoAssets = tasks.register<Copy>("copyDemoAssets") {
    from(rootProject.file("../xiaomi-r4a/files/www/tppeak")) {
        into("www")
        exclude("img/icon-192.png", "img/apple-touch-icon.png")
    }
    from(rootProject.file("../xiaomi-r4a/dev/mock-api.mjs")) { into("www/js/demo") }
    into(demoAssets)
}
android.sourceSets.getByName("main").assets.srcDir(demoAssets)
tasks.named("preBuild") { dependsOn(copyDemoAssets) }

dependencies {
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
}
