import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
}

// Khoá ký bản phát hành nằm NGOÀI repo (repo công khai): ~/.megatech/android-release.jks, mật khẩu trong local.properties.
val localProps = Properties().apply { rootProject.file("local.properties").takeIf { it.exists() }?.inputStream()?.use { load(it) } }

android {
    namespace = "vn.megatech.tonghoppos"
    compileSdk = 37

    defaultConfig {
        applicationId = "vn.megatech.tonghoppos"
        manifestPlaceholders["appLabel"] = "MEGATECH"
        minSdk = 26
        targetSdk = 37
        versionCode = providers.gradleProperty("megatech.versionCode").get().toInt()
        versionName = providers.gradleProperty("megatech.versionName").get()
        // Đăng nhập Google (Đợt 1): mã client WEB của máy chủ (GOOGLE_CLIENT_ID ở web tổng), đặt trong local.properties
        // (megatech.googleServerClientId=…). Mặc định rỗng: app ẩn nút Google. Không ghi mã vào repo.
        buildConfigField("String", "GOOGLE_SERVER_CLIENT_ID", "\"" + (localProps.getProperty("megatech.googleServerClientId") ?: "").trim() + "\"")
    }
    signingConfigs {
        create("release") {
            val path = localProps.getProperty("megatech.keystore")
            if (path != null) {
                storeFile = file(path)
                storePassword = localProps.getProperty("megatech.storePassword")
                keyAlias = localProps.getProperty("megatech.keyAlias")
                keyPassword = localProps.getProperty("megatech.keyPassword")
            }
        }
    }
    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
            manifestPlaceholders["appLabel"] = "MEGATECH thử"
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            if (localProps.getProperty("megatech.keystore") != null) {
                signingConfig = signingConfigs.getByName("release")
            }
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    buildFeatures { compose = true; buildConfig = true }
}

dependencies {
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20260814")
    val bom = platform("androidx.compose:compose-bom:2026.09.00")
    implementation(bom)
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended:1.7.8")
    implementation("androidx.activity:activity-compose:1.13.0")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.11.0")
    implementation("androidx.biometric:biometric:1.1.0")
    implementation("com.squareup.okhttp3:okhttp:5.5.0")
    // Đăng nhập Google qua Credential Manager (Đợt 1).
    implementation("androidx.credentials:credentials:1.5.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.5.0")
    implementation("com.google.android.libraries.identity.googleid:googleid:1.1.1")
    // Quét QR đăng nhập máy tính: máy quét của Google Play services (không cần quyền camera).
    implementation("com.google.android.gms:play-services-code-scanner:16.1.0")
}
