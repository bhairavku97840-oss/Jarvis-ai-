# JARVIS AI — Native Android App (Kotlin + Jetpack Compose)

A standalone native Android application (no WebView wrapper) implementing the full **JARVIS AI** voice assistant, Gemini chat, and permission-gated Android Phone Control System.

## App Metadata

| Property | Value |
| --- | --- |
| App Name | `JARVIS AI` |
| Application ID (Release) | `com.jarvisai.assistant` |
| Application ID (Debug) | `com.jarvisai.assistant.debug` |
| Version | `2.0.0` (`versionCode = 2`) |
| Kotlin Namespace | `com.jarvisai.app` |
| Min SDK | `26` (Android 8.0 Oreo) |
| Target / Compile SDK | `35` (Android 15) |
| AGP / Gradle / Kotlin / JDK | `8.7.3` / `8.10.2` / `2.0.21` / `JDK 17` |

## What Is Included

- **Brand Icon & Splash Screen**: Adaptive launcher icon (`ic_launcher`, `ic_launcher_round`), Android 13+ monochrome themed layer (`ic_launcher_monochrome`), and official AndroidX `SplashScreen` (`core-splashscreen:1.0.1`) with centered orb vector (`ic_splash_orb`).
- **Two-Way Live Voice Assistant**: Real-time WebSocket audio streaming to `/api/live` (16 kHz PCM input, 24 kHz PCM output), interruption support, mute, reconnect, and lifecycle cleanup.
- **Hindi-First Multilingual AI Chat**: 17 selectable in-app languages (kept inside Google Play AAB bundles via `language.enableSplit = false`).
- **Phone Control System (MVVM + modular services in `com.jarvisai.app.control`)**:
  - `AppControlService`: Launch installed apps, camera, gallery, calculator, browser, YouTube, WhatsApp, system settings.
  - `ContactCallService`: Search authorized contacts, open dialer, explicit confirmation + biometric guard before calls.
  - `MessageControlService`: Voice-dictated SMS drafts with preview & confirmation, plus Android Sharesheet.
  - `DeviceSettingsService`: Live battery level/charging and network connectivity; opens Wi-Fi, Bluetooth, location, and display settings panels.
  - `SafFileManagerService`: Browse, open, search, copy, rename, and confirmed-delete files via Android Storage Access Framework (SAF).
  - `ScreenCaptureService`: User-consented single-frame `MediaProjection` screen understanding via `/api/screen/analyze`.
  - `AutomationService`: Alarms, timers, calendar events, and Google Maps navigation via official Android intents.
  - `JarvisNavigationAccessibilityService`: Opt-in Home, Back, and Recent Apps navigation.
  - `BiometricAuthHelper`: AndroidX `BiometricPrompt` (`Theme.AppCompat.NoActionBar` compatible across API 26–35).
  - `SpeechCommandHelper` & `JarvisQuickTileService`: Voice intent dictation + Quick Settings tile.
  - Master **STOP** button (`STOP` / `रुको`) to immediately cancel ongoing actions.
- **R8 Release Rules**: Full `proguard-rules.pro` rules for `kotlinx.serialization`, `com.jarvisai.app.data.model.**`, OkHttp/Okio, and AndroidX Biometric.
- **Optional CI/CD**: `.github/workflows/build-apk.yml` builds Debug APK, Release APK (signed when GitHub Secrets are provided), and Google Play AAB automatically.

## Prerequisites

- **Android Studio Ladybug (2024.2+)** or newer with **JDK 17** (bundled inside Android Studio)
- **Android SDK Platform 35** and **Android SDK Build-Tools 35**
- A running **JARVIS AI backend server** (provides `/api/chat`, `/api/chat/stream`, `/api/phone/intent`, `/api/screen/analyze`, and `/api/live`).
  - **Security:** Never place `GEMINI_API_KEY` or private credentials in Android source code, `local.properties`, or the APK. All Gemini API calls run exclusively on the backend server.

## Step 1 — Configure Backend URL

1. Copy `local.properties.example` to `local.properties` (this file is gitignored and excluded from ZIP exports).
2. Set `BACKEND_BASE_URL`:
   - **Android Emulator** talking to your local backend on port 3000:
     ```properties
     BACKEND_BASE_URL=http://10.0.2.2:3000
     ```
   - **Physical Android phone / Release APK / Play Store AAB** (use HTTPS):
     ```properties
     BACKEND_BASE_URL=https://your-deployed-jarvis-backend.example.com
     ```
   *(Android Studio adds `sdk.dir=...` automatically when you open the project.)*

## Step 2 — Open & Build in Android Studio

1. Open Android Studio → **File → Open…** → select the unzipped `jarvis-ai-android` (or `android`) folder.
2. Wait for Gradle **8.10.2** sync and SDK indexing to finish.
3. Run unit tests: `gradle testDebugUnitTest` (or right-click `PhoneModelsTest.kt` → **Run**).

### A. Build Debug APK (for testing)

- **Android Studio menu:** **Build → Build Bundle(s) / APK(s) → Build APK(s)**
- **Terminal:**
  ```bash
  gradle assembleDebug
  ```
- **Output:** `app/build/outputs/apk/debug/app-debug.apk`
  *(Installs as `com.jarvisai.assistant.debug` so it can sit alongside a release install.)*

### B. Build Unsigned Release APK

- **Terminal:**
  ```bash
  gradle assembleRelease
  ```
- **Output:** `app/build/outputs/apk/release/app-release-unsigned.apk`
  *(Android phones require an APK to be signed before installation; follow Section C below for an installable release APK.)*

### C. Build Signed Release APK (for direct installation)

1. Generate an upload/release keystore once and store it safely outside Git:
   ```bash
   keytool -genkeypair -v \
     -keystore jarvis-release.jks \
     -alias jarvis_release \
     -keyalg RSA -keysize 2048 -validity 10000
   ```
2. Copy `keystore.properties.example` to `keystore.properties` and fill in your values (never commit `keystore.properties` or `*.jks`):
   ```properties
   storeFile=jarvis-release.jks
   storePassword=YOUR_STORE_PASSWORD
   keyAlias=jarvis_release
   keyPassword=YOUR_KEY_PASSWORD
   ```
   *(Alternatively pass `JARVIS_KEYSTORE_PATH`, `JARVIS_KEYSTORE_PASSWORD`, `JARVIS_KEY_ALIAS`, and `JARVIS_KEY_PASSWORD` as environment variables.)*
3. Build from **Build → Generate Signed App Bundle / APK… → APK**, or run:
   ```bash
   gradle assembleRelease
   ```
- **Output:** `app/build/outputs/apk/release/app-release.apk` (V1 + V2 + V3 signed)

### D. Build Android App Bundle (AAB) for Google Play

With `keystore.properties` (or signing env vars) configured:

- **Android Studio menu:** **Build → Generate Signed App Bundle / APK… → Android App Bundle**
- **Terminal:**
  ```bash
  gradle bundleRelease
  ```
- **Output:** `app/build/outputs/bundle/release/app-release.aab`

## Alternative: Cloud Build via GitHub Actions (No Local Android Studio)

1. Push the unzipped `jarvis-ai-android` folder to a **private** GitHub repository (it already contains `.github/workflows/build-apk.yml`).
2. *(Optional)* In GitHub **Settings → Secrets and variables → Actions**, add:
   - `JARVIS_BACKEND_BASE_URL` — your HTTPS backend URL
   - For signed Release APK & AAB: `JARVIS_KEYSTORE_BASE64` (`base64 -w 0 jarvis-release.jks`), `JARVIS_KEYSTORE_PASSWORD`, `JARVIS_KEY_ALIAS`, `JARVIS_KEY_PASSWORD`
3. Open the **Actions** tab → run **Build JARVIS AI Android APK & AAB**.
4. Download `jarvis-ai-debug-apk`, `jarvis-ai-release-apk`, and `jarvis-ai-release-aab` from the workflow **Artifacts** section.

## Step 3 — Install the APK on an Android Phone

### Option 1: Direct Install on Phone (No PC Tools)
1. Copy `app-debug.apk` (for testing) or **signed** `app-release.apk` to your Android phone (USB cable, Google Drive, or local share).
2. Open the **Files** app on your phone and tap the `.apk` file.
3. If prompted, tap **Settings** → turn on **Allow from this source** (Install unknown apps) for your Files app.
4. Go back and tap **Install**, then **Open**.

### Option 2: Install Over USB with ADB
1. Enable **Developer options** and **USB debugging** on your phone.
2. Connect via USB and run:
   ```bash
   adb install -r app/build/outputs/apk/debug/app-debug.apk
   ```
   *(Or replace with `app/build/outputs/apk/release/app-release.apk` for a signed release build.)*

## Security & Permission Highlights

- Zero API keys or signing secrets embedded in the APK or exported ZIP.
- Cleartext HTTP traffic is blocked in `network_security_config.xml` for all external hosts (only emulator `10.0.2.2` / `localhost` allowed for local dev).
- Runtime permissions (microphone, contacts, phone state, call, SMS, notifications) are requested only when you use the corresponding feature.
- Calls, SMS drafts, and file deletions require explicit confirmation dialogs (and optional biometric authentication).
- Screen Assistant uses single-frame `MediaProjection` only after explicit Android consent and stops capture immediately.
- Authentication defaults to local guest mode (no cloud login configured unless you integrate your own provider).
