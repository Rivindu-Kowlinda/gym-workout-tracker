# Formset

Formset is an offline-first personal training journal for iPhone. The React and TypeScript application runs entirely in the browser. All five tabs work locally, including exercise demonstrations and charts.

## Run on this Mac

From the project folder, use Node 22.13 or newer.

```sh
npm ci
npm run build
npm run preview -- --port 5173 --strictPort
```

Open [the local tracker](http://127.0.0.1:5173/). Use the same address and browser each time to retain access to the same device data. The production preview serves the bundled app and its service worker on loopback. For hot-reloading development, use `npm run dev -- --port 5175`. Development and production use separate origins in this configuration.

## Install on iPhone

Open [Formset](https://formset-training.vercel.app/) in iPhone Safari and wait for **Settings → Offline resources cached**. Tap **Share → Add to Home Screen**, enable **Open as Web App** if shown, and tap **Add**. Open Formset from the new icon while connected and confirm the cache status before going offline.

The hosted app has its own browser storage. To carry over an existing journal, export a JSON backup from the original installation and restore it in the hosted app.

### Optional private Wi-Fi preview

To serve the app directly from this Mac, use a private HTTPS connection for the first load. An iPhone’s loopback address refers to the phone itself. The optional LAN preview serves the compiled application files.

1. Join the same private Wi-Fi network on both devices. Find the Mac’s private IPv4 address in the network details.
2. Use a TLS certificate covering that address, issued by a CA your iPhone trusts. If you use mkcert for local development, generate a certificate for the LAN address and follow its iOS instructions for trusting the public root certificate. Keep private keys outside the project and on the Mac. [mkcert mobile-device setup](https://github.com/FiloSottile/mkcert#mobile-devices)
3. Build the app, then run the following command with your own LAN address and PEM paths.

```sh
npm run iphone -- 192.168.1.20 /path/to/lan-cert.pem /path/to/lan-key.pem
```

4. Open the displayed HTTPS URL in iPhone Safari. In Settings, wait for **Offline resources cached**.
5. In Safari, tap **Share → Add to Home Screen**. Enable **Open as Web App** if shown, then tap **Add**. Launch Formset from its home-screen icon once while connected, and check the cache status there before going offline. [Apple’s installation guide](https://support.apple.com/en-az/guide/iphone/iphea86e5236/26/ios/26)
6. Use the same origin when installing updates. The initial LAN preview and later updates require the Mac. The cached app can run at the gym with the Mac disconnected. Secure contexts are required for service workers. [Secure contexts](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Secure_Contexts)

The installed iPhone journal and the Mac browser can have separate storage. Use Settings → Export JSON backup and Restore JSON backup to transfer data deliberately.

## Training and timing

- The programme repeats Monday through Sunday. Selecting a different day on Home changes the workout you can start. Sessions record their actual start time and their selected programme day.
- Each session snapshots its movements and prescriptions. Programme changes apply to future sessions.
- Log kilograms as the total load lifted in one repetition. For a pair of dumbbells lifted together, add the two weights. Unilateral targets and results are entered per side. Volume and repetition totals include both sides.
- Each set’s disclosure opens optional RIR and notes. The default target is 2–3 RIR. A progression suggestion requires the upper target across every prescribed set at a consistent weight with recorded RIR of at least 2. Applying a suggestion requires confirmation of technique and changes only outstanding sets.
- Rest defaults to the lower end of the prescribed range. The initial timer is 60 seconds for cardio/core exercises whose programme specifies no rest. Transition rest starts at 90 seconds. Both are configurable.
- Elapsed time covers the whole session. Active, rest and paused time partition that interval. Exercise durations are active time on each movement. Cardio minutes are actual durations entered in completed cardio sets. Pausing the rest countdown extends rest, while pausing the workout accrues paused time.
- Rest uses absolute deadlines. iOS can suspend audio and JavaScript while locked. The app reconciles the deadline when it resumes. Alerts depend on device support.
- Consistency measures distinct scheduled sessions completed out of six per week. Streaks follow consecutive local training dates with Sundays available for recovery. The first logged performance establishes a record. Estimated 1RM uses weighted sets of up to ten reps.

## Storage and backups

The versioned, validated localStorage record contains templates, the exercise library, settings, active session, set details, completed sessions and records. Each edit is staged synchronously to survive an immediate close, then committed under a cross-tab Web Lock where available. The previous save supports recovery from a damaged primary record. Unsupported or invalid imports leave current data intact.

Settings exports a complete JSON backup, including an active session and its timer. Restoration, programme reset, history deletion and full deletion each have an explicit confirmation. CSV is a set-level export for analysis.

Browser storage and offline caches can be cleared or evicted. Regular JSON exports kept outside browser storage are the reliable backup.

## Media

The application precaches all bundled demonstration frames, artwork, fonts and chart code. Photo demonstrations loop between the source movement positions. The supported split squat, cable lateral raise and converging chest press use original animated movement diagrams. Bike, leg-curl and mobility entries identify the illustrated option or phase. A custom movement without matching media displays its technique instructions and a missing-demonstration notice.

The bundled exercise photos come from [Free Exercise DB](https://github.com/yuhonas/free-exercise-db). Its licence is included in `public/media/LICENSE.txt`.

The built-in image generator produced `public/media/training.jpg` for the dashboard. The final image prompt was “Use case: photorealistic-natural. Wide cinematic photograph for a premium private gym tracker workout card, aspect ratio 2.4:1. A low-angle closeup of a rack of heavy, worn black iron round dumbbells, chrome knurled handles, overlapping circular end plates catching hard white overhead strip lighting. One very large clearly recognizable dumbbell dominates the right foreground, the repeated rack recedes diagonally to the left. Dark industrial gym, background bokeh with a distant long overhead strip. Editorial sports campaign photography on 35mm, monochrome, subtle grain, deep charcoal shadows, silvery highlights. Image extends all the way to edges, leave left third darker for white interface copy. No people, no logos, no captions, no overlay, no watermarks.”

## Verify

```sh
npm test
npm run build
npm run preview -- --port 5173 --strictPort
```

With the preview running, execute `npm run test:browser` in another terminal. The browser tests use installed Google Chrome and a temporary profile. They exercise all six training days, recovery day selection, per-set inputs, timer controls, reloading, reopening, offline operation, progression, history editing, template changes, JSON restoration, CSV export and mobile layout. Test data stays in the isolated profile.
