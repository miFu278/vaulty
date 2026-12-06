# All transfers run in a persistent background queue

No upload or download ever blocks the UI. A queue in the Rust core, persisted in SQLite, runs every transfer and resumes after a restart through R2 multipart. New items appear in their folder immediately with an "uploading" state. The D1 row is written only after the object upload has completed. A transfer holds only that file's DEK, so auto-lock (which zeroizes the master key) does not stop it.

## Consequences

- Android needs a foreground service from a Kotlin plugin, with a silent, low-priority progress notification. The `dataSync` type is limited to about 6 h/day on Android 15+. Uploads run only on unmetered networks (Wi-Fi), with no per-file override.
- The desktop app stays resident. Closing the window hides it, and only Quit exits. Stock GNOME on Fedora has no tray, so relaunching the app brings back the existing window (single-instance), and a tray icon is added only where a tray exists.
- Queued uploads keep their DEKs sealed by a device-bound Transfer Key (no user authentication), stored apart from the SQLCipher cache. A process the system restarts while the app is locked can therefore continue without the Master Key. We accept this because an upload's source file is already plaintext on the device.
- Viewing does not go through the queue. It streams through `vault://`.
