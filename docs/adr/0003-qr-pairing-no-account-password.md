# Devices join by QR pairing; there is no account password

A new device gets the master key only from an existing device. The existing device scans a QR code from the new one, signs the new device's Ed25519 key, registers it with the Worker, and sends the master key over an X25519 channel. The only other way back into the vault is a 24-word recovery key printed on paper. We rejected a password-derived key: it would let anyone with the password and access to the server attempt an offline brute force, and it adds a second secret that is weaker than the recovery key.

## Consequences

- With no device left and no recovery key, the vault cannot be recovered, by design.
- The first device registers with a one-time setup secret set in the Worker's environment.
- Revoking a device is automatic. Rotating the master key afterwards is a separate, confirmed step that also issues a new recovery key.
