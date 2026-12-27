# CONAN AI — Android Build & Signing Guide

- **Application ID**: `in.co.conanstudy.app`
- **App Name**: `CONAN AI`
- **Current Version**: `1.1.0` (`versionCode 2`)
- **Package Manager**: **Bun** (`bun.lock`) + Node.js 22
- **Target Production URL**: `https://conanstudy.co.in`
- **Offline Fallback**: `/public/offline.html` (bundled in `android/app/src/main/assets/public/`)

## Why APKs are built in GitHub Actions (not inside this container)
This container does not include `java`, `javac`, `gradle`, `apksigner`, `keytool`, or the Android SDK, and no private signing keystore is stored here. Use GitHub Actions or local Android Studio to compile and sign APKs.

## Option 1 — Cloud Build (GitHub Actions)
1. Push this repository (including **`bun.lock`**) to GitHub.
2. To produce a **signed Release APK** and **Play Store AAB**, configure all 4 **Repository Secrets** under *Settings → Secrets and variables → Actions*:
   - `ANDROID_KEYSTORE_BASE64` — base64 of your **existing authorized** `.jks` upload keystore (never commit `.jks` files)
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS`
   - `ANDROID_KEY_PASSWORD`
3. Open **Actions → Build CONAN AI Android APK & AAB → Run workflow**.
4. Download artifacts:
   - `CONAN-AI-v1.1.0-debug-apk` → `CONAN-AI-v1.1.0-debug.apk` + `.sha256`
   - `CONAN-AI-v1.1.0-release-apk` → `CONAN-AI-v1.1.0-release.apk` + `.sha256` + `release-metadata.json` *(only produced when all 4 secrets are valid and `apksigner verify` passes)*
   - `CONAN-AI-v1.1.0-playstore-aab` → `CONAN-AI-v1.1.0.aab` + `.sha256` *(only produced when signing passes)*

> **Signing safety**: If any of the 4 secrets are missing, the workflow builds only the Debug APK and skips release APK/AAB generation so an unsigned file is never labeled as production-ready.

## Important: Preserve Your Existing Signing Key
- If you already distributed a signed `in.co.conanstudy.app` APK to users, **reuse that exact same keystore**.
- Generating a new keystore will cause Android to reject updates over existing installs.
- Only generate a brand-new upload keystore if **no** production APK has ever been signed and distributed yet.

## Publishing a Verified Release to CONAN AI Backend
After uploading `CONAN-AI-v1.1.0.apk` to trusted HTTPS storage (GitHub Releases, Firebase Storage, GCS, or `releases.conanstudy.co.in`), copy the values from `release-metadata.json` in the workflow artifact into your production server env vars:
- `CONAN_APK_DOWNLOAD_URL` (HTTPS URL on an allowlisted host)
- `CONAN_APK_SHA256`
- `CONAN_APK_SIZE_BYTES`
- `CONAN_APK_VERSION_NAME=1.1.0`
- `CONAN_APK_VERSION_CODE=2`
- `CONAN_ANDROID_SIGNING_CERT_SHA256`

Alternatively, call `POST /api/app/admin/publish-release` with an authenticated admin Firebase ID token.

## Option 2 — Local Build in Android Studio
1. Install **Android Studio** (includes Java 21 and Android SDK).
2. Run:
   ```bash
   bun install --frozen-lockfile
   bun run cap:sync
   bun run cap:open
   ```
3. Inside Android Studio:
   - **Debug APK**: `Build → Build Bundle(s) / APK(s) → Build APK(s)`
   - **Signed Release APK / AAB**: `Build → Generate Signed Bundle / APK`

## Firebase Authentication Checklist
If enabling native Google Sign-In or verified App Links later, register your signing certificate **SHA-1** and **SHA-256** fingerprints in **Firebase Console → Project Settings → Android App (`in.co.conanstudy.app`)**. Keep `conanstudy.co.in` listed in **Authentication → Settings → Authorized domains**.
