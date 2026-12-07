# Preserve metadata required by kotlinx.serialization and Compose reflection
-keepattributes *Annotation*, Signature, InnerClasses, EnclosingMethod, RuntimeVisibleAnnotations, RuntimeInvisibleAnnotations

# Keep all JARVIS AI data models and generated serializers in R8 release builds
-keep,includedescriptorclasses class com.jarvisai.app.data.model.** { *; }

# Official kotlinx.serialization keep rules
-keepclassmembers class kotlinx.serialization.json.** {
    *** Companion;
}
-keepclasseswithmembers class kotlinx.serialization.json.** {
    kotlinx.serialization.KSerializer serializer(...);
}
-keep,includedescriptorclasses class com.jarvisai.app.**$$serializer { *; }
-keepclassmembers class com.jarvisai.app.** {
    *** Companion;
}
-keepclasseswithmembers class com.jarvisai.app.** {
    kotlinx.serialization.KSerializer serializer(...);
}

# AndroidX Biometric compatibility for API 26-35
-keep class androidx.biometric.** { *; }

# OkHttp / Okio optional platform classes
-dontwarn okhttp3.**
-dontwarn okio.**
-dontwarn javax.annotation.**
-dontwarn org.codehaus.mojo.animal_sniffer.IgnoreJRERequirement
