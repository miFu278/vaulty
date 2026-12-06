# End-to-end encryption with a master key and per-file keys

Everything is encrypted on the device before it reaches Cloudflare: file content, thumbnails and all metadata (names, folders, tags, hashes). A random master key encrypts metadata. Each file has its own random DEK, which is stored inside that file's encrypted metadata and used to encrypt the content in independently sealed 4 MiB ChaCha20-Poly1305 chunks. This is a STREAM construction: the nonce is the chunk counter plus a last-chunk flag. We chose it over libsodium secretstream because secretstream chains state through every chunk, so a video could not seek without decrypting everything before the seek point. We chose this over relying on R2's at-rest encryption because anyone holding the R2 credentials could read the vault. Per-file keys mean rotating the master key re-encrypts only metadata, and a background transfer can run while the app is locked holding just one DEK.

## Consequences

- The server cannot search, preview or deduplicate. Thumbnails, perceptual hashes and search are all computed on the device against a local SQLCipher cache.
- The server still sees object ids, approximate sizes (no padding, because space is limited to 10 GB) and change sequence numbers.
- There is no server-side recovery. Losing every device and the recovery key loses the data.
