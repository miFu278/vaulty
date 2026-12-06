# Contract: Seekable Encrypted File Format (spike v0)

The spike version of the format from [research R1](../research.md#r1-seekable-chunk-encryption-format--design-change), which the Owner approved on 2026-12-06. P1 adds a whole-file compression flag in the reserved header bytes (`docs/design.md` §7).

## Layout

```
offset 0   magic        4 bytes   "VLT0"
       4   version      1 byte    0x00
       5   chunk_log2   1 byte    22  (C = 2^22 = 4 MiB plaintext per chunk)
       6   reserved     2 bytes   0x0000
H = 8      chunk 0      ciphertext(len_0) || tag(16)
           chunk 1      ...
           chunk N-1    final chunk (last flag set), 0 < len ≤ C, or len = 0 only when the file is empty
```

- Algorithm: ChaCha20-Poly1305 (IETF, 12-byte nonce), keyed by the file's 32-byte DEK.
- Nonce for chunk *i*: `i` as an 11-byte big-endian integer, followed by one flag byte: `0x01` on the final chunk and `0x00` on every other chunk.
- Associated data: the 8 header bytes, on every chunk.
- Every chunk except the last holds exactly C plaintext bytes.

## Required behaviours (tests in `spikes/stream-format`)

| # | Given | Then |
|---|---|---|
| F1 | random plaintext of sizes 0, 1, C-1, C, C+1, 3C+7 | `decrypt(encrypt(p)) == p` |
| F2 | any single bit flipped in a chunk or in the header | decryption of that chunk fails |
| F3 | the final chunk removed (truncation at a chunk boundary) | decryption reports the stream as truncated (no chunk carries the last flag) |
| F4 | two chunks swapped | both fail to authenticate |
| F5 | a final chunk with extra chunks appended after it | rejected |
| F6 | `read_range(start, end)` for ranges inside a chunk, spanning 2 or more chunks, ending at EOF, and starting in the final short chunk | returns exactly `p[start..=end]` and decrypts only the chunks it touches |
| F7 | a wrong DEK | first chunk fails, and no plaintext is returned |

## Range mapping

`chunk(p) = p >> chunk_log2`; `ct_offset(i) = 8 + i·(C + 16)`; `ct_len(i) = len_i + 16`.

Ciphertext length is `8 + plaintext_len + 16·N`, where `N = max(1, ceil(plaintext_len / C))`.
