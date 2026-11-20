# STUDYVERSE Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Owner-Only PII Isolation**: `users/{userId}` contains `email` and personal quota state; only `request.auth.uid == userId` or verified admin (`mallickhimanshusekhar1@gmail.com`) may `get` or `write`. `list` on `users` is restricted to `resource.data.uid == request.auth.uid || isAdmin()`.
2. **Public Non-PII Leaderboard**: `leaderboard_entries/{userId}` contains zero PII (`email`, `phone`, `utrReference` excluded) and is owned exclusively by `userId`.
3. **Free Quota & Atomic UPI Pro Unlock**:
   - New users MUST initialize with `isProUnlocked == false`, `aiQueriesUsed == 0`, and `freeQueryLimit == 5`.
   - `aiQueriesUsed` may increment by `+1` only when `existing().isProUnlocked == true || existing().aiQueriesUsed < existing().freeQueryLimit`.
   - `isProUnlocked` may transition from `false` to `true` ONLY atomically in the same batch that creates a valid `payment_submissions/{submissionId}` document (`existsAfter(...)`) with a valid 8–32 char alphanumeric `utrReference`.
4. **Immutable Quiz Records**: `quiz_attempts/{attemptId}` are append-only (`allow update, delete: if false;`) and tied to `request.auth.uid`.
5. **Owner-Only Billing Config**: `app_config/{configId}` writes are strictly restricted to `isAdmin()`.

## 2. Dirty Dozen Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. **Privilege Self-Escalation on Create**: Creating `users/uid1` with `isProUnlocked: true`.
2. **Quota Tampering**: Updating `users/uid1` to raise `freeQueryLimit` from `5` to `999`.
3. **Bypassing Free Limit**: Incrementing `aiQueriesUsed` from `5` to `6` when `isProUnlocked == false`.
4. **Unlock Without Payment Batch**: Setting `isProUnlocked: true` without creating a matching `payment_submissions` document.
5. **Shadow Ghost Field**: Creating `leaderboard_entries/uid1` with extra field `isAdmin: true`.
6. **UID Spoofing**: Creating `quiz_attempts/q1` with `userId: "other-user"`.
7. **ID Poisoning**: Creating `quiz_attempts/bad$id` with invalid characters or length > 128.
8. **Score Tampering**: Updating an existing `quiz_attempts/q1` document after submission.
9. **Leaderboard Scrape / Unverified Write**: Writing `leaderboard_entries/uid2` while authenticated as `uid1`.
10. **PII Leak Attempt**: Reading `users/uid2` while authenticated as `uid1`.
11. **Merchant Config Hijack**: Updating `app_config/billing` UPI number as a non-admin student.
12. **Client Timestamp Forgery**: Writing `createdAt` or `updatedAt` with a spoofed past/future timestamp instead of `request.time`.
