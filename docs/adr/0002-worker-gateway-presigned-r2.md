# A Cloudflare Worker gateway; devices never hold R2 credentials

Devices talk to a thin TypeScript Worker backed by D1. The Worker authenticates devices, writes metadata rows and issues presigned R2 URLs. Uploads and downloads then go directly between the device and R2. The rejected alternative was shipping R2 access keys to each device in the OS keystore. It is simpler, but one leaked device would expose the whole bucket, and individual devices could not be revoked. The Worker also enforces the 9.5 GB quota and is the sync endpoint. All of this stays in the Cloudflare free tier.

## Considered Options

- **Rust Worker (`workers-rs`) to share types with the core.** Rejected: the Worker is thin, and TypeScript on Workers is more mature. WebCrypto on Workers supports Ed25519 directly.
- **Multi-tenant hosted backend.** Deferred. A public release is self-hosted: one owner per Worker and bucket.
