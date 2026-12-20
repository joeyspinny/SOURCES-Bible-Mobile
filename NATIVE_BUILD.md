# Native Android & iOS Build Guide (`SOURCES Bible`)

`SOURCES Bible` (`org.codexandscroll.mobile`) uses **Capacitor 6** (`@capacitor/core@^6.2.4`) to wrap the React/Vite app for Android and iOS.

---

## 1. Slim Native Bundle & Dynamic Manuscript Imagery

The web app ships >240 MB of high-resolution manuscript folio imagery (`public/images/vaticanus/`, `leningrad/`, `sinaiticus/`, `dss/`, `manuscripts/`). Bundling all folios inside the native binary would bloat the APK/IPA past store thresholds.

Instead, native builds keep the installer slim:

1. **Dynamic CDN Streaming (`dist-native/`):**
   - `npm run build:native` runs `scripts/build_native_dist.mjs` with `VITE_DYNAMIC_IMAGERY=true` and `VITE_REMOTE_ASSET_ORIGIN=https://sources-bible-mobile.pages.dev`.
   - Core app code, 3D assets, fonts, and folio JSON manifests stay local in `dist-native/`, while heavy manuscript image folders are omitted and streamed on demand over HTTPS.
   - `capacitor.config.ts` keeps `CapacitorHttp.enabled = false` so standard WebView `fetch()` and the **Web Cache API** (`sources-bible-manuscripts-v1`) work without proxy interference.
2. **5-Minute Offline Pack Unlock:**
   - After **5 minutes (300 seconds)** of active Bible reading, the app gently offers optional offline manuscript packs (**Essential Highlights**, **Codex Vaticanus**, **Codex Sinaiticus**, **Leningrad Codex**).
   - `@capacitor/network` provides Wi-Fi vs. cellular awareness before large downloads, and `@capacitor/filesystem` + Cache API support persistent offline folio reads.

### NPM Native Scripts

| Script | Purpose |
| --- | --- |
| `npm run build:native` | Build slim `dist-native/` bundle (excludes heavy manuscript images) |
| `npm run cap:sync:native` | Build `dist-native/` and sync both Android & iOS (`CAP_WEB_DIR=dist-native`) |
| `npm run cap:android:native` | Build `dist-native/` and sync Android only |
| `npm run cap:ios:native` | Build `dist-native/` and sync iOS only |
| `npm run cap:sync` | Standard sync using `dist/` (or `dist-native/` when `CAP_WEB_DIR=dist-native`) |

### Installed Capacitor 6 Plugins

- `@capacitor/app` — `appUrlOpen` deep-link handling & `appStateChange` lifecycle
- `@capacitor/browser` — system browser / Chrome Custom Tabs / `ASWebAuthenticationSession` for OAuth
- `@capacitor/network` — Wi-Fi vs. cellular status for offline pack downloads
- `@capacitor/filesystem` — native file storage support
- `@capacitor/status-bar` — dark obsidian `#0b0e14` status bar with light icons (`style: 'DARK'`)
- `@capacitor/haptics` — tactile feedback

---

## 2. Deep-Link OAuth Callback (`sourcesbible://auth/callback`)

Native OAuth sign-in opens the provider flow in `@capacitor/browser` and returns to the app via custom URL scheme:

```text
sourcesbible://auth/callback?token=<session_token>
```

### Configuration Summary

- **`capacitor.config.ts`**
  - `server.androidScheme: 'https'`, `server.iosScheme: 'capacitor'`
  - `server.allowNavigation`: `sources-bible-ops.sources-bible.workers.dev`, `sources-bible-mobile.pages.dev`, `accounts.google.com`, `github.com`
- **Android (`android/app/src/main/AndroidManifest.xml`)**
  - `MainActivity` uses `android:launchMode="singleTask"` so OAuth redirects resume the existing task.
  - Custom scheme `<intent-filter>`: `android:scheme="sourcesbible"`, `android:host="auth"`.
  - HTTPS App Links `<intent-filter android:autoVerify="true">` for `https://sources-bible-mobile.pages.dev`.
  - `android:usesCleartextTraffic="false"` and permissions `INTERNET` + `ACCESS_NETWORK_STATE`.
  - *(Optional for verified HTTPS App Links)* Host `/.well-known/assetlinks.json` on `sources-bible-mobile.pages.dev` with your Play App Signing SHA-256 fingerprint.
- **iOS (`ios/App/App/Info.plist` & `AppDelegate.swift`)**
  - `CFBundleURLTypes` registers scheme `sourcesbible` under `CFBundleURLName` `org.codexandscroll.mobile`.
  - `AppDelegate.swift` forwards `application(_:open:options:)` and `application(_:continue:restorationHandler:)` to `ApplicationDelegateProxy.shared`.
  - *(Optional for Universal Links)* Enable the **Associated Domains** capability (`applinks:sources-bible-mobile.pages.dev`) in Xcode and host `/.well-known/apple-app-site-association`.
- **OAuth Provider / Ops Worker**
  - Ensure the Ops Worker (`https://sources-bible-ops.sources-bible.workers.dev`) permits `sourcesbible://auth/callback` as a native redirect URI.

---

## 3. Building & Signing Android (APK / AAB)

### Prerequisites
- Node.js 22+
- JDK 17
- Android SDK (API 34) & Android Studio (optional for local GUI signing)

### Debug APK (Local or CI)

```bash
npm ci
npm run cap:android:native
cd android
./gradlew assembleDebug
```

Output: `android/app/build/outputs/apk/debug/app-debug.apk`

### Signed Release APK / Play Store AAB

1. Generate an upload keystore (keep it outside git):

```bash
keytool -genkey -v -keystore sources-bible-release.jks \
  -keyalg RSA -keysize 2048 -validity 10000 -alias sources-bible
```

2. Provide signing properties via `~/.gradle/gradle.properties` or environment variables when building:

```bash
cd android
./gradlew bundleRelease \
  -Pandroid.injected.signing.store.file=/path/to/sources-bible-release.jks \
  -Pandroid.injected.signing.store.password="$KEYSTORE_PASSWORD" \
  -Pandroid.injected.signing.key.alias=sources-bible \
  -Pandroid.injected.signing.key.password="$KEY_PASSWORD"
```

Outputs:
- Play Store App Bundle: `android/app/build/outputs/bundle/release/app-release.aab`
- Release APK (`./gradlew assembleRelease`): `android/app/build/outputs/apk/release/app-release.apk`

---

## 4. Building & Signing iOS (Xcode / TestFlight)

### Prerequisites
- macOS with Xcode 15+ and CocoaPods (`sudo gem install cocoapods` or Homebrew `cocoapods`)
- Apple Developer Program account (for physical devices & TestFlight)

### Sync & Build

```bash
npm ci
npm run cap:ios:native
```

### Simulator Check (No Code Signing Required)

```bash
xcodebuild \
  -workspace ios/App/App.xcworkspace \
  -scheme App \
  -sdk iphonesimulator \
  -configuration Debug \
  CODE_SIGNING_ALLOWED=NO \
  build
```

### TestFlight / App Store Release

1. Open the workspace in Xcode:
   ```bash
   npx cap open ios
   ```
2. Select target **App** → **Signing & Capabilities**, choose your Apple **Team**, and verify Bundle Identifier `org.codexandscroll.mobile`.
3. Confirm `MARKETING_VERSION` (`1.1.0`) and `CURRENT_PROJECT_VERSION` (`2`), then choose **Product → Archive** → **Distribute App → TestFlight & App Store**.

---

## 5. GitHub Actions CI (`.github/workflows/native-build.yml`)

Triggered on `workflow_dispatch` and pushes to `main` touching mobile/native files:
- **`android-apk` (`ubuntu-latest`)**: Builds `dist-native/`, runs `npx cap sync android`, builds `./gradlew assembleDebug`, and uploads `SOURCES-Bible-debug.apk`.
- **`ios-project-check` (`macos-15`)**: Builds `dist-native/`, runs `npx cap sync ios` + CocoaPods, and verifies `xcodebuild` Simulator compilation without signing.
