# CONAN NEURO — Android Installation Guide

## Requirements
- Android 10 (API 29) or newer
- ~60 MB free storage (varies by device)
- Internet connection for CONAN AI chat, vision explanations, and online voice recognition

## Installing the APK (Debug or Signed Release)
1. Download the generated APK (`app-debug.apk` or signed `app-release.apk`) onto your Android phone.
2. Open the APK from your **Files** or **Downloads** app.
3. If prompted, tap **Settings → Allow from this source** for your browser/file manager.
4. Tap **Install**, then open **CONAN NEURO**.

## First-Run Permissions Setup
CONAN NEURO asks for permissions only when you use each feature:
- **Microphone** — required only when you tap **Tap to Speak** or **Start Listening**.
- **Display over other apps** — required only if you enable the draggable **Floating Bubble**.
- **Screen Capture (MediaProjection)** — Android prompts before **every** sharing session; frames are captured only when you tap **Analyse Screen**.
- **Notifications** — shows a clear Stop control whenever the floating bubble or screen sharing is active.

## Troubleshooting
- *Speech engine says network required*: Android's built-in `SpeechRecognizer` uses online recognition on most devices unless offline language packs are explicitly installed by the user.
- *Sign-in says Firebase is not configured*: Add `app/google-services.json` before compiling the APK, or continue in guest mode.
- *Do not install unsigned APKs from untrusted sites*: Always verify you built the APK yourself from this repository or downloaded an officially signed release.
