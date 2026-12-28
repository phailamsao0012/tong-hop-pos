# OkHttp / Okio
-dontwarn okhttp3.**
-dontwarn okio.**
-dontwarn org.conscrypt.**
-dontwarn org.bouncycastle.**
-dontwarn org.openjsse.**

# Credential Manager (đăng nhập Google): giữ lớp nối Play services.
-if class androidx.credentials.CredentialManager
-keep class androidx.credentials.playservices.** { *; }
