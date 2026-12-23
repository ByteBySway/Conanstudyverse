# CONAN NEURO — Signed Release APK Build & Signing Guide

Complete guide to generating, signing, verifying, and installing the production **`com.conan.neuro`** release APK from `/android-neuro/`.

---

## 1. Prerequisites
- **JDK 17** (Temurin or Android Studio bundled JBR)
- **Android Studio Ladybug (2024.2)** or newer with **Android SDK 35** and Build-Tools 35.x
- **Gradle 8.10.2** (matches Android Gradle Plugin `8.7.3`)
- *(Optional for Firebase Auth & Firestore cloud sync)* Register **`com.conan.neuro`** (and **`com.conan.neuro.debug`**) inside Firebase Console for project `august-xray-kk4jk`, download `google-services.json`, and place it at:
  ```
  android-neuro/app/google-services.json
  ```
  *(Never commit `google-services.json` or any service-account key — both are ignored by `android-neuro/.gitignore`.)*

---

## 2. Generate Your Release Keystore (Run Once Locally)
From inside `android-neuro/`:
```bash
keytool -genkeypair -v \
  -keystore app/conan-neuro-release.jks \
  -storetype JKS \
  -keyalg RSA \
  -keysize 4096 \
  -validity 10000 \
  -alias conan-neuro
```
You will be prompted to enter a keystore password, key password, and certificate details.

> **Important:** Back up `conan-neuro-release.jks` and its passwords securely offline (e.g., encrypted password manager). Losing this keystore prevents shipping updates to the same `com.conan.neuro` package ID.

---

## 3. Configure Signing Credentials
Choose **one** method (never hardcode passwords inside `build.gradle.kts`!):

### Option A: Local `keystore.properties` (Recommended for Local Builds)
1. Copy the template:
   ```bash
   cp keystore.properties.example keystore.properties
   ```
2. Edit `android-neuro/keystore.properties` with your real values:
   ```properties
   storeFile=app/conan-neuro-release.jks
   storePassword=YOUR_STORE_PASSWORD
   keyAlias=conan-neuro
   keyPassword=YOUR_KEY_PASSWORD
   ```
   *(This file is git-ignored automatically. `app/build.gradle.kts` safely resolves `storeFile` whether relative to `android-neuro/`, relative to `app/`, or as an absolute path.)*

### Option B: Environment Variables (Recommended for CI/CD)
```bash
export NEURO_KEYSTORE_FILE="app/conan-neuro-release.jks"
export NEURO_KEYSTORE_PASSWORD="YOUR_STORE_PASSWORD"
export NEURO_KEY_ALIAS="conan-neuro"
export NEURO_KEY_PASSWORD="YOUR_KEY_PASSWORD"
```
Optional build overrides:
- `NEURO_VERSION_CODE=2` (default: `1`)
- `NEURO_VERSION_NAME=0.2.0` (default: `0.1.0`)
- `CONAN_API_BASE_URL=https://conanstudy.co.in/`

---

## 4. Build the Signed Release APK

### Command Line (Gradle)
From `android-neuro/`:
```bash
# Validates signing credentials, runs R8 shrinking + resource shrinking, and builds signed APK
gradle :app:buildSignedReleaseApk --stacktrace
```
**Output APK:**
```
android-neuro/app/build/outputs/apk/release/conan-neuro-v0.1.0-release.apk
```
*(To build an unsigned debug APK for quick testing: `gradle assembleDebug`)*

### Android Studio GUI
1. Open **`android-neuro/`** in Android Studio and wait for Gradle Sync.
2. Go to **Build → Generate Signed App Bundle / APK…**
3. Select **APK** → choose `app/conan-neuro-release.jks` → enter alias/passwords → select **release** → click **Create**.

---

## 5. Verify the Release APK Signature
Confirm the APK uses valid v1/v2/v3 signatures before sharing:
```bash
apksigner verify --verbose --print-certs \
  app/build/outputs/apk/release/conan-neuro-v0.1.0-release.apk
```
Expected output includes:
- `Verifies`
- `Verified using v1 scheme (JAR signing): true`
- `Verified using v2 scheme (APK Signature Scheme v2): true`
- `Verified using v3 scheme (APK Signature Scheme v3): true`

To print the SHA-256 fingerprint (for Firebase Auth / Google Sign-In console registration):
```bash
keytool -list -v \
  -keystore app/conan-neuro-release.jks \
  -alias conan-neuro | grep -E "SHA1|SHA256"
```

---

## 6. Build Automatically via GitHub Actions
The workflow **`.github/workflows/build-neuro-apk.yml`** builds both Debug and signed Release APKs in the cloud with pinned **Gradle 8.10.2**, **JDK 17**, **Android SDK**, automatic `apksigner verify`, and guaranteed secret cleanup (`if: always()`).

Add these **Repository Secrets** under **GitHub → Settings → Secrets and variables → Actions**:
1. `NEURO_KEYSTORE_BASE64` — base64-encoded keystore:
   - macOS/Linux: `base64 -w 0 app/conan-neuro-release.jks` *(or `base64 -i app/conan-neuro-release.jks` on macOS)*
   - Windows PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("app\conan-neuro-release.jks"))`
2. `NEURO_KEYSTORE_PASSWORD`
3. `NEURO_KEY_ALIAS`
4. `NEURO_KEY_PASSWORD`
5. `NEURO_GOOGLE_SERVICES_JSON` *(optional, full contents of `google-services.json`)*

Then open **Actions → Build CONAN NEURO Android APK → Run workflow** and download the **`conan-neuro-release-apk`** artifact.

---

## 7. Quick Security Checklist Before Distributing
- Confirm `android:allowBackup="false"` and HTTPS-only `network_security_config.xml` remain intact.
- Never distribute `app-release-unsigned.apk` or share `.jks` / `keystore.properties` files.
- Test the signed release APK on at least one physical Android 10+ device (permissions, voice, overlay bubble, MediaProjection stop button, and PDF viewer).
- Complete an independent legal/privacy review if distributing publicly under India's DPDP Act 2023.
