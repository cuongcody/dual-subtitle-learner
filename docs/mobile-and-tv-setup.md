# Using Watchword CC on a phone or a TV

The Xcode project and app are still called "Dual Subtitle Learner", so existing signing settings keep working.

Last checked: 2026-12-17, with version 1.7.0 plus the phone layout from the `feat/phone-layout` branch.

| Device | How | Status |
|---|---|---|
| iPhone / iPad | Safari extension, built with Xcode | ✅ Tested in the iPhone simulator. Mic and sound not yet tested on a real phone. |
| Android phone | Firefox for Android | ⚠️ Should work (same mobile site). Not tested. No speaking score. |
| TV | Laptop over HDMI, or mirror the phone/laptop screen | ✅ Works today, without installing anything on the TV |
| TV, standalone | Native Android TV APK ([dual-subtitle-tv](https://github.com/cuongcody/dual-subtitle-tv)) | ✅ Built & published (TCL / Google TV / Android TV) |

Chrome on iPhone, and Chrome or Edge on Android phones, can't run extensions. There, open YouTube in Safari (iPhone) or Firefox (Android).

---

## 1. iPhone or iPad (Safari)

You need:

- a Mac with Xcode
- your Apple ID
- the iPhone and a USB cable
- iOS 17 or newer on the phone

### 1.1 Copy the current extension files into the Xcode project

The `ios-safari/` project already holds your signing settings, but its extension files can be out of date. Copy the current ones in from the repo root:

```bash
R="ios-safari/Dual Subtitle Learner/Dual Subtitle Learner Extension/Resources"
for d in background content popup shared icons vendor; do rsync -a --delete "$d/" "$R/$d/"; done
cp manifest.json "$R/manifest.json"
grep '"version"' "$R/manifest.json"
```

From version 2.0.0 the extension needs the `vendor` folder. If your Xcode project was made before that, add it once: drag `Resources/vendor` into the **Dual Subtitle Learner Extension** group in Xcode, choose **Create folder references**, and tick the extension target. Without it, the extension won't start.

Don't use `scripts/convert-ios-safari.sh` for updates. It deletes and regenerates the whole `ios-safari/` folder, including the signing settings, and that folder isn't in git.

### 1.2 Install it on the iPhone

1. Plug the iPhone into the Mac and unlock it. Tap **Trust** if it asks.
2. Open `ios-safari/Dual Subtitle Learner/Dual Subtitle Learner.xcodeproj` in Xcode.
3. Select the **Dual Subtitle Learner** target, open **Signing & Capabilities**, and pick your team. Do the same for the **Dual Subtitle Learner Extension** target.
4. At the top of Xcode, choose your iPhone as the run destination. Press **Run** (⌘R).
5. The first time only:
   - On the iPhone, turn on **Settings → Privacy & Security → Developer Mode**. The phone restarts.
   - With a free Apple ID, also trust your certificate under **Settings → General → VPN & Device Management**.
6. The app opens on the phone. You can close it; the extension lives in Safari.

With a free Apple ID, the app stops opening after 7 days, so repeat step 4. A paid Apple Developer account ($99 a year) removes that limit.

### 1.3 Turn the extension on in Safari

1. In Safari on the iPhone, open `https://m.youtube.com`.
2. Tap the page-menu button at the left of the address bar, then **Manage Extensions**. Turn on **Watchword CC** and tap ✓.
3. Open the menu again and tap **Watchword CC**.
   - When asked about `m.youtube.com`, choose **Always Allow…** (on your own phone), or **Allow for One Day**.
   - This also opens the settings popup (target language, translation engine, font size, vocabulary).

You can also reach this from **Settings → Apps → Safari → Extensions**.

### 1.4 Watch and learn

1. Open the video **in Safari**, not in the YouTube app.
   - If a link opens the app, long-press it and choose **Open in Safari**.
   - Or paste the link into Safari's address bar.
2. Turn on **CC** in YouTube's player. The extension uses YouTube's captions.
3. If you turned the extension on after the page loaded, reload the page once.

| Hold the phone… | You get |
|---|---|
| **Upright** | Subtitles in a strip under the video. Nothing covers the picture. |
| **Sideways** | Video fills the screen, with subtitles near the bottom |

- **⛶ button:** switches between the two by hand. Rotating the phone resets it.
- **Hide Safari's bar when sideways:** page menu → **Hide Toolbar**.
- **Tap a word:** opens the dictionary.
  - 🔊 plays the pronunciation.
  - 🎤 plays the speaker saying the word, then listens to you.
- **🔁 / 1× / 🎤 row:**
  - 🔁 loops the line.
  - 1× changes the speed.
  - 🎤 lets you say the whole line and get a score.
- **DS ON:** turns dual subtitles on and off.
- **Don't use YouTube's own fullscreen button.** iPhone fullscreen uses Apple's video player, which can't show these subtitles. Rotate the phone or use ⛶ instead.

The first time you use 🎤, Safari asks for microphone access; allow it.

---

## 2. Android phone (Firefox)

Firefox for Android runs extensions. Chrome and Edge on Android phones don't. Firefox has no speech recognition, so 🎤 practice won't appear. Tapping a word opens the dictionary.

### Option A: quick test over USB (temporary)

This lasts until Firefox restarts.

1. On the phone:
   - Install Firefox.
   - Turn on **Developer options → USB debugging** in Android settings.
   - In Firefox, turn on **Settings → Remote debugging via USB**.
2. On the computer:
   - Install the Android platform tools (`adb`).
   - Connect the phone and check it appears in `adb devices`.
3. From the repo root:

```bash
node scripts/build-browsers.mjs
npx web-ext run --source-dir dist/firefox -t firefox-android --adb-device <device-id> --firefox-apk org.mozilla.firefox
```

### Option B: install permanently

Firefox only installs extensions that Mozilla has signed. Unlisted signing is free and doesn't publish the extension.

1. Create API keys at <https://addons.mozilla.org/developers/addon/api/key/>.
2. Sign the Firefox build:

```bash
node scripts/build-browsers.mjs
npx web-ext sign --source-dir dist/firefox --channel unlisted --api-key "$AMO_JWT_ISSUER" --api-secret "$AMO_JWT_SECRET"
```

3. Copy the `.xpi` from `web-ext-artifacts/` to the phone.
4. In Firefox on the phone:
   - Go to **Settings → About Firefox** and tap the Firefox logo 5 times to unlock hidden options.
   - Go back to **Settings → Install extension from file** and pick the `.xpi`.
   - If that option doesn't appear in your Firefox version, use Firefox Nightly, or publish the extension on addons.mozilla.org.
5. Open `m.youtube.com` in Firefox, turn on CC, and use it as in section 1.4.

---

## 3. TV (your TCL)

Nothing can be installed into the TV's own YouTube app today. These options show the extension on the TV anyway.

### Option A: laptop over HDMI (simplest, works fully)

1. Connect the laptop to the TV with an HDMI cable, and pick that HDMI input on the TV.
2. On the laptop, open YouTube in Chrome or Edge with the extension installed (see the README).
3. Use YouTube's fullscreen (`F`). On a computer, the subtitles stay visible in fullscreen.
4. Use the laptop's keyboard or mouse to click words, or the shortcuts:
   - `A` previous line, `S` repeat, `D` next
   - `R` loop the line
   - `V` reveal blurred translation line

### Option B: wireless, cast a laptop tab (Google TV models)

TCL Google TV models have Chromecast built in.

1. In Chrome on the laptop, open the video with the extension running.
2. Open Chrome's menu **⋮ → Cast, save, and share → Cast…**, set **Sources** to **Cast tab**, and pick the TV.
3. Don't use the cast icon inside YouTube's player. It sends the video to the TV's YouTube app, which drops the subtitles.

This has a small delay, and the sound plays on the TV.

### Option C: wireless, mirror the iPhone (AirPlay models)

Some TCL models support AirPlay; check the TV's settings or the model page.

1. Set up the iPhone as in section 1 and hold it sideways (fill mode).
2. Open **Control Center → Screen Mirroring** and pick the TV.
3. The TV shows the phone screen, subtitles included. Tap words on the phone.

### Which TCL do you have?

Press **Home** on the remote:

- **Google TV** branding or a Play Store means Options B and C may work. The future companion and modified-app routes apply too.
- **Roku** branding means use Option A, or Option C if the TV lists AirPlay.

### Not built yet

- **Phone as a companion screen:** the TV plays the normal YouTube app, and the iPhone shows the subtitles and tappable words. They pair through YouTube's **Link with TV code**. This needs a sync test on your TCL first.
- **Modified YouTube app on a Google TV:** for example a fork of TizenTube Cobalt with our subtitles built in. This is much more work, and picking words with a TV remote is clumsy.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| No subtitles at all | Turn on **CC** in YouTube's player. Reload the page once after enabling the extension. |
| Each line appears twice | Update to the phone-layout build, then reload the page |
| Subtitles vanish in fullscreen on iPhone | Expected with Apple's player. Rotate the phone or tap ⛶. |
| The YouTube app opens instead of Safari | Long-press the link → **Open in Safari** |
| The extension doesn't appear in Safari | Check **Settings → Apps → Safari → Extensions**, and that it's allowed on `m.youtube.com` |
| The app won't open after a week (free Apple ID) | Run it from Xcode again (section 1.2, step 4) |
