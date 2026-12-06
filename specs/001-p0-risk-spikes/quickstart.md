# Quickstart: Running the P0 Spikes

A validation guide: what to install, how to run each spike, and what a pass looks like. Record every result in `findings.md` using the fields in [data-model.md](data-model.md#spike-finding).

## 0. Prerequisites (Owner installs; facts from [research R8](research.md#r8-toolchain-on-the-owners-machine))

Desktop (Fedora 45). JDK 21 is not packaged on F45; JDK 25 is used, and a Temurin 21 tarball is the fallback if Gradle rejects 25:

```bash
sudo dnf install webkit2gtk4.1-devel librsvg2-devel java-25-openjdk-devel ffmpeg-free
```

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
```

Open a new terminal (or `source ~/.cargo/env`) so `cargo` resolves to `~/.cargo/bin`, then:

```bash
rustup target add aarch64-linux-android armv7-linux-androideabi x86_64-linux-android
```

```bash
cargo install tauri-cli --version '^2' --locked
```

Android SDK without Android Studio: unzip the command-line tools to `~/Android/Sdk/cmdline-tools/latest`, set `JAVA_HOME=/usr/lib/jvm/java-25-openjdk`, `ANDROID_HOME=$HOME/Android/Sdk`, and add `cmdline-tools/latest/bin` and `platform-tools` to `PATH`. Then install with the Android CLI (`sdkmanager` is deprecated):

```bash
android --no-metrics sdk install platform-tools platforms/android-36 build-tools/37.0.0 ndk/30.0.16248370
```

Set `NDK_HOME=$ANDROID_HOME/ndk/30.0.16248370`, enable USB debugging on the phone, and check that `adb devices` lists it.

Cloudflare: create the bucket `vaulty-spike` and an R2 API token scoped to that bucket (Object Read & Write), then set the Worker secrets from [spike-worker-api.md](contracts/spike-worker-api.md):

```bash
pnpm -C spikes/worker dlx wrangler secret put SPIKE_TOKEN
```

(Repeat for `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` and `R2_ACCOUNT_ID`.)

## 1. Automated checks

```bash
cargo test --manifest-path spikes/Cargo.toml
```

```bash
pnpm -C spikes/worker test
```

Pass when: all tests F1–F7 from [chunk-format.md](contracts/chunk-format.md) and the Worker contract tests are green.

## 2. Spike 1: encrypted video streaming

1. Generate assets: `assetgen video --size 500M --out spikes/assets/` writes `test.mp4.vlt`, the DEK, the marker and the SHA-256.
2. Linux: `cargo tauri dev` in `spikes/app`, open the Video screen, and choose transport A.
3. Android: `cargo tauri android dev` with the phone connected, push the asset into app storage, and choose transport A.
4. On each platform, play the video, then seek to 10 random positions including the last 5%. Time each resume.
5. Check the request log ([media-channel.md](contracts/media-channel.md#instrumentation-for-the-finding)): `Range` headers present, 206 responses.
6. Plaintext scan, run after closing the app. Linux: search `~/.local/share/<app-id>`, `~/.cache/<app-id>` and `/tmp` for the marker. Android: run `adb shell run-as <app-id>` and search the app's files and cache directories.
7. If transport A fails on a platform, repeat steps 2–6 with transport B.

Pass (per platform): all 10 seeks resume in ≤ 2 s (SC-002) and the marker is found 0 times (SC-003). Record which transport passed.

## 3. Spike 4: resumable R2 upload (Linux)

1. `assetgen file --size 300M` → `r2-upload start file.vlt`.
2. Kill the process (`Ctrl-C`, or `kill -9`) after at least 30% of parts are done.
3. `r2-upload resume <session>`. Count the parts uploaded on resume.
4. Download the object (`wrangler r2 object get`, see [spike-worker-api.md](contracts/spike-worker-api.md#verifying-byte-identity)) and compare its `sha256sum` with the local ciphertext SHA-256.
5. Set the sign expiry to 60 s for one run, to prove a mid-upload re-sign works.
6. Start an upload, then `r2-upload abort`, and confirm the parts are gone.

Pass: hashes match, at most 1 part re-sent (SC-006), re-sign works, and abort cleans up. If presigned PUTs fail signing, rerun with `--transport proxy` and record that.

## 4. Spike 2: background upload on Android

1. In the app's Upload screen, pick a 300 MB generated file and start it on Wi-Fi. A UIDT job is scheduled.
2. Press Home. The app auto-locks; the debug panel shows "Master Key held: no". Wait 10 minutes or more.
3. While it runs, turn Wi-Fi off with mobile data on, and watch the per-app traffic for 60 s (`adb shell dumpsys netstats`). Then turn Wi-Fi back on.
4. Repeat with the app process killed mid-upload (`adb shell am kill <app-id>`) to test the JobService restart path.
5. When done, compare object hashes as in spike 4.
6. Note what the notification looked like: one notification, silent, gone when finished.
7. Repeat one upload with notification permission denied (Settings → Apps → Notifications). The upload must still finish; record what happens to the progress notification.

Pass: the upload completes and the hash matches (SC-004); no upload bytes go over mobile data after 30 s (SC-005); it resumes on Wi-Fi without restarting; the Master Key is not held while locked. If UIDT fails, repeat with the WorkManager fallback.

## 5. Spike 3: biometric and PIN unlock (Android)

1. Set up: generate a test Master Key and wrap it twice (biometric, PIN).
2. Unlock 10 times by fingerprint and 10 times by PIN. Each unlock must show the same key fingerprint (a hash of the key, never the key itself).
3. Enter a wrong PIN 3 times: no key is released and the counter reads 3.
4. Add a fingerprint in Android Settings, then try biometric unlock. Record the result (expected: key invalidated). PIN must still work.
5. Confirm from the plugin source or the Keystore attributes that the key needs user auth (not a UI-only gate), and that it is non-exportable and backed by secure hardware (spec US3 scenario 5).

Pass: 10/10 each way (SC-007), enrollment behaviour recorded, PIN survives. If `biometricCipher` is UI-only, switch to the Kotlin `CryptoObject` fallback.

## 6. Spike 5: Linux credential store

1. `keystore-desktop store`, then `keystore-desktop get`: the values match.
2. Restart the terminal session, then `get`. Reboot, then `get`.
3. Stop gnome-keyring (or run in a session without it), then `store` and `get`. There must be a clear error and no file written.
4. As a second local user, `get`: it fails.

Pass: steps 1–4 behave as described (SC-008, FR-017).

## 7. Close-out

- Every spike has a `recorded` finding (SC-001).
- List the proposed edits for the Owner: R1 (format), R7 (Transfer Key), plus any transport or fallback switches from the runs (SC-009).
- Delete the test objects. Keep the bucket only if P1 will reuse it.
