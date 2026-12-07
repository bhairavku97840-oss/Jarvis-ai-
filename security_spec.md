# JARVIS AI — Firestore Security Specification (Phase 0 TDD)

## 1. Master Relationship Mapping & Data Invariants

- **Default Deny:** Every unmatched path in `/databases/{database}/documents` is explicitly denied (`allow read, write: if false`).
- **`/users/{userId}` (UserProfile — Private PII):**
  - Strictly private to `request.auth.uid == userId` with `request.auth.token.email_verified == true`.
  - Collection listing (`/users`) is completely forbidden (`allow list: if false`).
  - `uid` and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
  - Self-assigned role/admin shadow fields (`role`, `isAdmin`, `isVerified`) are forbidden via strict `hasAll` + `hasOnly` and `affectedKeys().hasOnly(...)`.
- **`/users/{userId}/conversations/{conversationId}` (Conversation):**
  - Belongs to `/users/{userId}` (Master Gate: parent user doc must exist via `existsAfter`/`getAfter` on create, `exists`/`get` on read/update/delete).
  - `id == conversationId`, `ownerId == userId == request.auth.uid`, both immutable.
  - `list` queries explicitly enforce `resource.data.ownerId == request.auth.uid`.
- **`/users/{userId}/conversations/{conversationId}/messages/{messageId}` (ChatMessage):**
  - Belongs to `/users/{userId}/conversations/{conversationId}` (Master Gate via `existsAfter`/`getAfter` on create so atomic `writeBatch` creation with parent conversation works, and `exists`/`get` on update/delete/get).
  - Stored in a subcollection (no unbounded arrays inside conversation documents).
  - Deterministic `messageId` prevents duplicate message writes.
  - `id`, `conversationId`, `ownerId`, `role`, and `createdAt` are immutable after creation.
  - `list` queries explicitly enforce `resource.data.ownerId == request.auth.uid && resource.data.conversationId == conversationId`.

## 2. The "Dirty Dozen" Adversarial Payloads (Expected: PERMISSION_DENIED)

1. **Unauthenticated Profile Read:** `GET /users/alice` with `auth = null`.
2. **Cross-User PII Read:** `GET /users/alice` authenticated as `bob` (`email_verified: true`).
3. **Blanket User Directory Listing:** `LIST /users` authenticated as `alice`.
4. **Unverified Email Write:** `CREATE /users/alice` with `auth.uid = 'alice'`, `email_verified = false`.
5. **Shadow Field / Privilege Escalation:** `CREATE /users/alice` containing `{"isAdmin": true, "role": "superadmin", ...}`.
6. **Identity Spoofing on Conversation Create:** `CREATE /users/alice/conversations/c1` with `{"ownerId": "bob", ...}` as `alice`.
7. **ID Poisoning / Path Traversal Payload:** `CREATE /users/alice/conversations/bad$id..with.1500chars` (fails `isValidId`).
8. **Forged Client Timestamp:** `CREATE /users/alice/conversations/c1` with `createdAt = Timestamp(2020-01-01)` instead of `serverTimestamp()`.
9. **Immutable Field Tampering:** `UPDATE /users/alice/conversations/c1` attempting to alter `ownerId`, `id`, or `createdAt`.
10. **Orphaned Message Write:** `CREATE /users/alice/conversations/nonexistent/messages/m1` without an existing parent conversation.
11. **Oversized Message Content (Denial of Wallet):** `CREATE /users/alice/conversations/c1/messages/m1` with `content.length > 32000`.
12. **Unfiltered / Cross-User Message Update (Role Flip + Value Poisoning):** `UPDATE /users/alice/conversations/c1/messages/m1` attempting to flip `role` from `"assistant"` to `"user"` or inject `error: "not-a-boolean"`.
