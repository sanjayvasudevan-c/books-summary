# Running Library Navigator in Expo Go

Checked on 13 Dec 2026 against Expo SDK 58 and the native modules that the Expo Go app ships (`node_modules/expo/bundledNativeModules.json`).

## Verdict

The app runs in Expo Go. Every native library it uses is an Expo SDK module or ships inside Expo Go, and Firebase is the plain JavaScript SDK, so no custom build is needed for day-to-day work. Two features need a development build later: remote push notifications and anything that adds its own native code.

## What was not Expo Go-ready, and what changed

| Problem | Effect in Expo Go | Fix |
|---|---|---|
| react-native-reanimated was 4.7.2, Expo Go has 4.7.1 | Red screen: "Mismatch between JavaScript part and native part" | Pinned to exactly 4.7.1 |
| react-native-worklets was 0.13.1, Expo Go has 0.13.0 | Same mismatch error | Pinned to exactly 0.13.0 |
| expo-constants imported but not listed in package.json | Worked by luck through another package; could break on install | Added `expo-constants ~58.0.16` |
| Firebase emulators hard-coded to 127.0.0.1 | A phone running Expo Go cannot reach the laptop's emulators | New `EXPO_PUBLIC_EMULATOR_HOST` (defaults to 127.0.0.1) |

Keep these pins until the next Expo SDK upgrade. `npx expo install --check` shows what Expo Go expects.

## Known Expo Go limits (no change needed)

- **Remote push notifications** do not work in Expo Go on Android since SDK 53. The app already detects Expo Go and returns `unsupported_expo_go`, so it does not crash. Local reminders still work. Real push needs a development build (`eas build --profile development`).
- **Saving the QR pass to the gallery** asks for write-only media permission, which Expo Go allows. On Android, Expo Go cannot ask for full gallery access; the app does not need it.
- **Config plugins** in `app.config.ts` (expo-asset, expo-notifications) are ignored in Expo Go. They only matter for builds.
- **Expo Go runs only the newest SDK.** When the store's Expo Go moves past SDK 58, the project has to upgrade (`npx expo install expo@latest --fix`) or use a development build.

## Run it on your phone with Expo Go (emulator data)

1. Find your laptop's LAN IP (for example 192.168.1.20). The phone and laptop must be on the same Wi-Fi.
2. In `library-app/frontend/.env` set:
   - `EXPO_PUBLIC_EMULATOR_HOST=192.168.1.20`
   - `EXPO_PUBLIC_BACKEND_URL=http://192.168.1.20:8000`
3. In `library-app/firebase.json`, add `"host": "0.0.0.0"` to the firestore and auth emulator blocks on your own machine, so the phone can reach them. Don't commit it if the laptop joins public networks.
4. Start the backend with `python -m uvicorn main:app --host 0.0.0.0 --port 8000`.
5. Start the emulators, then `npx expo start` in `library-app/frontend`, and scan the QR code with Expo Go.

For the Android emulator on the same computer, use `10.0.2.2` instead of the LAN IP. For your real Firebase project, leave `EXPO_PUBLIC_USE_EMULATOR` off and fill the `EXPO_PUBLIC_FIREBASE_*` values; nothing else changes for Expo Go.

## Frontend ideas in Expo Go

All ten ideas in the first batch of `design/04-frontend-ideas.md` run in Expo Go. The web libraries (React Bits, Aceternity, Magic UI, Motion Primitives, 21st.dev) are for the web build and admin only; on the phone, rebuild their effects with these, all inside Expo Go: Reanimated, Moti, react-native-gesture-handler, @shopify/react-native-skia, react-native-svg, expo-linear-gradient, expo-blur, lottie-react-native, expo-haptics, expo-gl with @react-three/fiber/native. GSAP and three.js stay inside the map WebView.

Avoid libraries that say "requires a development build", such as react-native-mmkv, react-native-vision-camera or @react-native-firebase.

## Checks run

- `npx jest`: 99 suites, 764 passed, 1 skipped, 9 snapshots.
- `npx tsc --noEmit`: no errors.
- `npx expo export -p android -p ios`: both bundles built (1,484 modules), with the Firebase env values inlined.
- `npx expo-doctor`: 18 of 20 passed; the 2 others need Expo's servers, which this workspace can't reach.
