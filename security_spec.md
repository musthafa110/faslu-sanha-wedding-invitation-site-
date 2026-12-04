# Security Specification — Faslu & Sanha Wedding Invitation

## 1. Data Invariants
1. Every document in `wedding_attendance/{responseId}` must use an unguessable token-based ID matching `^att_[a-f0-9]+$` (28–64 characters) and `data.responseId == responseId`.
2. `guestName` is optional: must be a string between 0 and 100 characters.
3. `familyMemberCount` must be an integer between `1` and `10`.
4. `createdAt` and `updatedAt` must match `request.time` on creation; `createdAt` and `responseId` are immutable on update, and `updatedAt` must match `request.time`.
5. Public visitors can never `list` `wedding_attendance` or `delete` any record.
6. Administrators have strictly read-only (`get`, `list`) access to `wedding_attendance`; admin `create`, `update`, and `delete` operations are denied in Firestore Security Rules.
7. Admin authentication requires a verified Google account (`email_verified == true` and authorized email or entry in `/admins/{uid}`).

## 2. Adversarial Payloads ("Dirty Dozen")
1. **Shadow Field Injection**: `{ responseId, guestName: "Amina", familyMemberCount: 2, isAdmin: true, createdAt, updatedAt }` -> Denied (`keys().hasOnly(...)`).
2. **Short/Guessable Document ID**: Document ID `"123"` -> Denied (`isValidResponseTokenId`).
3. **Mismatched `responseId` Field**: Doc ID `att_...a` with `data.responseId: "att_...b"` -> Denied (`data.responseId == responseId`).
4. **Non-string `guestName`**: `guestName: null` or `{ "$gt": "" }` -> Denied (`guestName is string`).
5. **Resource Exhaustion / Giant Name**: `guestName` of 2,000 characters -> Denied (`size() <= 100`).
6. **Zero Family Members**: `familyMemberCount: 0` -> Denied (`familyMemberCount >= 1`).
7. **Over-Limit Family Members**: `familyMemberCount: 11` -> Denied (`familyMemberCount <= 10`).
8. **Float Family Members**: `familyMemberCount: 2.5` -> Denied (`familyMemberCount is int`).
9. **Client-Spoofed Timestamp**: `createdAt` set to past date instead of `serverTimestamp()` -> Denied (`createdAt == request.time`).
10. **Immutable Field Tampering on Update**: Modifying `createdAt` or `responseId` during update -> Denied (`affectedKeys().hasOnly(...)` & equality check).
11. **Public Collection Enumeration**: Unauthenticated `getDocs(collection(db, 'wedding_attendance'))` -> Denied (`allow list: if isAdmin()`).
12. **Admin Write / Delete Attempt**: Signed-in admin calling `updateDoc` or `deleteDoc` on `wedding_attendance` -> Denied (`!isAdmin()` on writes, `allow delete: if false`).
