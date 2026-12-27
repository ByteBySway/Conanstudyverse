# CONAN AI — Android Build & Signing Guide

- **Application ID**: `in.co.conanstudy.app`
- **App Name**: `CONAN AI`
- **Target Production URL**: `https://conanstudy.co.in`
- **Offline Fallback**: `/public/offline.html` (bundled in `android/app/src/main/assets/public/`)

## Why APKs were not compiled inside AI Studio
This workspace container does not include `java`, `javac`, `gradle`, or the Android SDK. No APK/AAB binary is fabricated. The complete, hardened Capacitor Android project is ready at `android/`.

## Option 1 — One-Click Cloud Build (GitHub Actions)
1. Push this repository to GitHub.
2. (Optional, for signed Release APK & Play Store AAB) Add these **Repository Secrets** in GitHub Settings → Secrets and variables → Actions:
   - `ANDROID_KEYSTORE_BASE64` (base64 of your private `.jks` upload keystore — **never commit the `.jks` file**)
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS`
   - `ANDROID_KEY_PASSWORD`
3. Open **Actions → Build CONAN AI Android APK & AAB → Run workflow**.
4. Download artifacts:
   - `conan-ai-debug-apk` (`app-debug.apk`)
   - `conan-ai-release-apk` (`app-release.apk` or `app-release-unsigned.apk` if secrets aren't set)
   - `conan-ai-playstore-aab` (`app-release.aab` for Google Play Console)

## Option 2 — Local Build in Android Studio
1. Install **Android Studio** (includes Java 17/21 and Android SDK).
2. Run:
   ```bash
   npm install
   npm run cap:sync
   npm run cap:open
   ```
3. Inside Android Studio:
   - **Debug APK**: `Build → Build Bundle(s) / APK(s) → Build APK(s)`
   - **Signed Release APK / AAB**: `Build → Generate Signed Bundle / APK`

## Generate a Private Upload Keystore (Once, Keep Offline)
```bash
keytool -genkeypair -v \
  -keystore conan-upload-key.jks \
  -alias conan-upload \
  -keyalg RSA -keysize 2048 -validity 10000
```
Convert to base64 for GitHub Secrets:
```bash
base64 -w 0 conan-upload-key.jks
```

## Firebase Authentication Checklist
If you enable native Google Sign-In or verify App Links later, add your keystore **SHA-1** and **SHA-256** fingerprints in **Firebase Console → Project Settings → Android App (`in.co.conanstudy.app`)**. Keep `conanstudy.co.in` listed in **Authentication → Settings → Authorized domains**.
