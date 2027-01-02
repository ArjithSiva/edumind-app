# EduMind AI — Defensive R8/ProGuard rules for release shrinking

# Flutter Local Notifications (scheduled receivers & Gson reflection)
-keep class com.dexterous.flutterlocalnotifications.** { *; }
-keep class com.google.gson.** { *; }
-keepattributes Signature
-keepattributes *Annotation*
-dontwarn java.lang.invoke.StringConcatFactory

# Flutter Secure Storage & AndroidX Security / Tink
-keep class com.it_nomads.fluttersecurestorage.** { *; }
-keep class androidx.security.crypto.** { *; }
-dontwarn com.google.errorprone.annotations.**
-dontwarn javax.annotation.**

# Audio Recording (record) & Text-to-Speech (flutter_tts)
-keep class com.llfbandit.record.** { *; }
-keep class com.eyedeadevelopers.fluttertts.** { *; }
-keep class com.tundralabs.fluttertts.** { *; }

# File Picker & Image Picker
-keep class com.mr.flutter.plugin.filepicker.** { *; }
-keep class io.flutter.plugins.imagepicker.** { *; }
-dontwarn org.apache.commons.io.**
