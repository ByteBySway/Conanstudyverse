# CONAN NEURO — Native Android Assistant (`com.conan.neuro`)

**Intelligence Without Boundaries.**

CONAN NEURO is a native **Kotlin + Jetpack Compose + Material 3** Android application built with MVVM, Hilt, Room, Retrofit/OkHttp SSE streaming, Firebase Authentication/Firestore, Android `SpeechRecognizer` / `TextToSpeech`, `MediaProjection`, and a permission-gated floating overlay. It connects directly to the existing **CONAN AI** backend (`https://conanstudy.co.in/api`) with zero WebView wrappers and zero API keys embedded inside the APK.

> **Build status notice:** Because the web development environment does not include JDK/Gradle or the Android SDK, a compiled `.apk` binary cannot be produced directly in the browser preview container. Open `/android-neuro/` in Android Studio or run the included GitHub Actions workflow (`.github/workflows/build-neuro-apk.yml`) to generate the installable Debug or signed Release APK.

## Verified Backend API Mapping
All network calls strictly use existing CONAN AI Express routes:
- `GET /api/health` — connectivity & server readiness
- `GET /api/conan/models` — public selectable model tiers
- `GET /api/conan/pricing` — live INR plans
- `GET /api/conan/guest-status` — guest quota status
- `POST /api/conan/chat` — SSE streaming chat with image/text attachments
- `POST /api/conan/refine-voice` — optional authenticated transcript refinement
- `POST /api/conan/learn/teach` — single-frame screen & PDF page explanation
- `GET /api/conan/learn/voice-status` & `POST /api/conan/learn/tts` — speech status/synthesis
- `POST /api/billing/status` — user subscription tier check

## Key Security & DPDP Act 2023 Safeguards
- **HTTPS-only** (`network_security_config.xml` + OkHttp HTTPS interceptor)
- **Zero embedded AI provider keys** (all model credentials remain server-side)
- **Encrypted local preferences** (`EncryptedSharedPreferences` AES-256-GCM)
- **`allowBackup="false"`** and redacted debug logging (`SafeLog` + ProGuard stripping)
- **Explicit permission flows** for microphone, floating overlay (`SYSTEM_ALERT_WINDOW`), and single-shot `MediaProjection` screen capture
- **Confirmation gate** before launching apps, alarms, web searches, or SMS drafts
- **Privacy Dashboard** with age-group onboarding, granular consent withdrawal, parental consent request flow (under 18), memory review/delete, JSON export, and local wipe + deletion request

*Note: Privacy features prepare the app for review under India’s DPDP Act 2023 and applicable rules; independent legal and security audits are recommended before broad public release.*

## Modules & Screens (16 Complete Screens)
1. Splash Screen
2. Onboarding (with DPDP age-group & consent choice)
3. Login
4. Registration
5. Home Dashboard (animated orb, central mic, quick actions, recent chats)
6. AI Chat (SSE streaming, Markdown/code formatting, image uploads, stop/regenerate/copy)
7. Voice Assistant (EN-IN / HI-IN / Hinglish, continuous mode, interruptible TTS)
8. Screen Assistant (`MediaProjection` consent + single-frame capture)
9. Document Viewer (native Android `PdfRenderer` + explain page)
10. Conversation History (Room storage, rename, delete)
11. Search (local search across conversations and messages)
12. User Profile
13. Settings (Dark/Light/System theme, speech rate, study class/board, health check)
14. Privacy Dashboard & Memory Controls
15. Permissions Manager
16. Subscription-Ready Screen (live INR plans from `/api/conan/pricing`)
