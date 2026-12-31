# Expense & Medicine Manager — Documentation & Android APK Build Guide

## 1. Install Directly on Android / iOS (Instant PWA)
This application ships as a full Progressive Web App (PWA) with a Web App Manifest, service worker offline caching, and compliant icons:
- **Android (Chrome)**: Open the deployed app URL in Chrome and tap **Install App** inside the app header or Settings (or browser menu → **Add to Home screen**).
- **iOS (Safari)**: Open the URL in Safari, tap **Share**, then **Add to Home Screen**.

## 2. Easiest APK Build Options (No Android Studio Needed)

### Option A: Automated Cloud APK via GitHub Actions
1. Push this project to GitHub.
2. Open the **Actions** tab → **Build Android APK** → **Run workflow** (`.github/workflows/build-apk.yml` is already included).
3. Download the compiled `app-debug.apk` from the workflow **Artifacts** section.

### Option B: PWABuilder (1-Click Web-to-APK)
1. Publish your app so the public URL is live.
2. Go to [pwabuilder.com](https://www.pwabuilder.com/), paste your app URL (`twa-manifest.json` is preconfigured), and choose **Package for Android** to download an `.apk` / `.aab`.

## 3. Build a Signed Android `.apk` Locally (Using Capacitor)
Because this browser sandbox does not have Java, Gradle, or the Android SDK installed, follow these commands on your local machine to generate an installable `.apk`:

### Prerequisites
- Node.js 20+
- Android Studio (with Android SDK & Java JDK 17+)

### Steps
```bash
# 1. Install dependencies & build the production web bundle
npm install
npm run build

# 2. Install Capacitor CLI and Android platform
npm install @capacitor/core
npm install -D @capacitor/cli @capacitor/android

# 3. Initialize & add Android project (uses capacitor.config.ts)
npx cap add android
npx cap sync android

# 4. Open in Android Studio
npx cap open android
```

### Generate Debug / Release APK
- Inside Android Studio: **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
- Debug APK output: `android/app/build/outputs/apk/debug/app-debug.apk`.
- Release APK: **Build → Generate Signed Bundle / APK → APK**, choose or create a keystore, and select `release`.

### Enable Google Sign-In on Android
Add your APK's SHA-1 & SHA-256 keystore fingerprints inside **Firebase Console → Project Settings → Your Android app**.

## 3. Database Structure (Cloud Firestore)
All user records are strictly isolated under `/users/{userId}/...`:
- `/users/{userId}` — Profile (name, email, phone, business name, photoURL)
- `/users/{userId}/settings/preferences` — Language (`en`/`hi`), currency, date format, theme, expiry alert days, low-stock threshold
- `/users/{userId}/expenses/{expenseId}` — Daily expenses, payment method, receipt URL
- `/users/{userId}/income/{incomeId}` — Income entries
- `/users/{userId}/medicineCategories/{categoryId}` — Default & custom medicine categories
- `/users/{userId}/medicines/{medicineId}` — Full medicine master inventory
- `/users/{userId}/medicineBatches/{batchId}` — Batch-wise stock & expiry tracking
- `/users/{userId}/purchases/{purchaseId}` — Purchase ledger (auto-increases stock & creates/updates batch)
- `/users/{userId}/sales/{saleId}` — Sales ledger (prevents overselling & selling expired stock; auto-decrements stock & calculates gross profit)
- `/users/{userId}/suppliers/{supplierId}` — Supplier directory
- `/users/{userId}/notifications/{notificationId}` — Expiry, low-stock, out-of-stock, and batch alerts

## 4. Firebase Console Setup Notes
- **Google Sign-In**: Enabled automatically via AI Studio Firebase provisioning.
- **Email/Password Authentication** (optional): Enable in **Firebase Console → Authentication → Sign-in method → Email/Password** to allow email registration, login, and password resets.
- **Firebase Storage** (for bill/receipt/image uploads): Enable in **Firebase Console → Storage** and restrict reads/writes to `request.auth.uid == userId`.
- **Security Rules**: Review and harden `firestore.rules` before broad public release.

## 5. Web Deployment
```bash
npm run build
npx firebase-tools login
npx firebase-tools deploy --only hosting,firestore:rules
```
