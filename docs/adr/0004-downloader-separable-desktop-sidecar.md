# The social-media downloader is a separable, desktop-run module

Downloading from Instagram, Facebook, TikTok and Threads (including private stories) is for the owner's personal build only. It lives behind the cargo feature `downloader`, or in a private repo, so a public build never contains it. Downloads run on the desktop through the `gallery-dl` and `yt-dlp` sidecar binaries, using cookies from the local browser. Android only shares links into an encrypted inbox in D1, which the desktop processes when it is running. We rejected writing our own per-platform extractors in Rust, which would run on Android too, because the platforms change their private APIs every month or so, and those tools' communities already absorb that maintenance.

## Consequences

- Links to whole profiles are browsed and picked on the desktop. Android cannot download on its own.
- The sidecar binaries update themselves from official GitHub Releases, and only when the SHA256 matches.
- The `inbox` table and its handling belong to the downloader module, not to the core.
