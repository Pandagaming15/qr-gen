# Security Specification & Payload-First TDD

## 1. Data Invariants

1. **User Profile Isolation (`users/{userId}`)**: A user profile contains PII (`email`) and may only be read, created, or updated by the verified owner (`request.auth.uid == userId`). Blanket `list` across users is denied unless strictly scoped to `resource.data.uid == request.auth.uid`.
2. **QR Code Ownership (`qrCodes/{qrId}`)**: Every QR code document must have `ownerId == request.auth.uid`, valid `id`, `shortCode`, bounded strings, valid `design` map, and server-verified `createdAt`/`updatedAt == request.time`. Only the verified owner can read, list, create, update, or delete their QR codes.
3. **Public Dynamic Redirect Links (`publicLinks/{shortCode}`)**: A `publicLinks/{shortCode}` document cannot exist without a parent `qrCodes/{qrId}` owned by the same user (`exists()` + `get()` verification on create). Individual `get` is permitted by `shortCode` for QR redirect resolution without exposing `list` enumeration.
4. **Scan Events (`scanEvents/{scanId}`)**: A scan event may only be created if `publicLinks/{shortCode}` exists and `isActive == true`, and its `qrId` and `ownerId` match the `publicLinks` document verbatim, with `scannedAt == request.time` and zero PII fields. Reading/listing `scanEvents` is strictly limited to `resource.data.ownerId == request.auth.uid`.
5. **Custom Templates (`qrTemplates/{templateId}`)**: Templates belong strictly to `ownerId == request.auth.uid` for all operations (`get`, `list`, `create`, `update`, `delete`).

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Identity Spoofing on QR Create**: Creating `qrCodes/qr1` with `ownerId: "victim_uid"` while authenticated as `attacker_uid` -> `PERMISSION_DENIED`.
2. **Shadow / Ghost Field Injection**: Creating `qrCodes/qr1` with an extra field `isAdmin: true` -> `PERMISSION_DENIED` (`keys().hasOnly(...)`).
3. **Unverified Email Bypass**: Attempting write with `request.auth.token.email_verified == false` -> `PERMISSION_DENIED`.
4. **ID Poisoning**: Attempting `get` or `create` at `qrCodes/invalid$id..with..chars` or >128 char ID -> `PERMISSION_DENIED` (`isValidId()`).
5. **Immutable Field Tampering**: Updating `qrCodes/qr1` to change `ownerId` or `createdAt` -> `PERMISSION_DENIED`.
6. **Temporal Forgery**: Creating `qrCodes/qr1` with client-supplied past `createdAt` (`!= request.time`) -> `PERMISSION_DENIED`.
7. **Orphaned Public Link**: Creating `publicLinks/abc123` pointing to a non-existent `qrId` or another user's `qrId` -> `PERMISSION_DENIED`.
8. **Public Link Enumeration (`list`)**: Attempting `list` on `/publicLinks` -> `PERMISSION_DENIED`.
9. **Scan Event Forgery on Inactive QR**: Creating `scanEvents/s1` referencing a `publicLinks` doc with `isActive: false` -> `PERMISSION_DENIED`.
10. **Scan Event Owner Spoofing**: Creating `scanEvents/s1` where `ownerId` does not match `publicLinks/{shortCode}.ownerId` -> `PERMISSION_DENIED`.
11. **PII Leak via User List/Get**: Reading `/users/victim_uid` as `attacker_uid` -> `PERMISSION_DENIED`.
12. **Resource Exhaustion ("Denial of Wallet")**: Writing a 500KB string into `qrCodes/qr1.name` or `design.logo.dataUrl` -> `PERMISSION_DENIED`.
