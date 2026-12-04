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

## 3. Study Circle Data Invariants
1. **Strict PII Separation**: `circle_profiles/{userId}` stores only public academic profile attributes (`username`, `displayName`, `classLevel`, `bio`, `interests`, `reputationPoints`, `questionsSolved`, `notesUploaded`, `contributorTier`, `goldenVerified`). Private contact data (`email`, `parentEmail`) remains isolated in `users/{userId}` (owner/admin only).
2. **Self-Role & Golden Verification Guard**: Newly created `circle_profiles` must initialize at `0` reputation, `Member` tier, and `goldenVerified: false`. Users cannot self-grant `goldenVerified: true` before meeting engagement thresholds (`reputationPoints >= 700 && questionsSolved >= 5 && notesUploaded >= 3`).
3. **Atomic Likes, Upvotes, Bookmarks & Group Membership**: `circle_posts/{postId}/likes/{uid}`, `circle_doubts/{doubtId}/upvotes/{uid}`, `circle_library/{itemId}/likes/{uid}`, and `circle_groups/{groupId}/members/{uid}` enforce 1-record-per-UID with `existsAfter()`/`!existsAfter()` counter syncs.
4. **Master Gate on Group Discussions**: Posting in `circle_groups/{groupId}/messages/{msgId}` strictly requires `exists(/databases/.../circle_groups/$(groupId)/members/$(request.auth.uid))`.
5. **Doubt Resolution Ownership**: Only the doubt author (`existing().authorUid == request.auth.uid`) or Admin may set `isResolved: true` and select `acceptedAnswerId`.
6. **Moderation & One-Report-Per-User**: `circle_reports/{reportId}` restricts reads to the reporter or Admin and prevents duplicate spam reporting via deterministic report IDs.

## 4. CONAN AI Chat & Account Security Invariants
1. **Strict Owner-Only Profiles (`conan_profiles/{userId}`)**: Contains student PII (`email`) and study settings (`selectedClass`, `board`, `themePreference`, `preferredModel`). Reads (`get`, `list`) and writes (`create`, `update`, `delete`) are strictly restricted to `request.auth.uid == userId`.
2. **Private Per-User Conversations (`conan_conversations/{conversationId}`)**: Every conversation binds `userId == request.auth.uid` immutably on creation. `allow list` strictly enforces `resource.data.userId == request.auth.uid`. Users can rename, update, or delete only their own conversations.
3. **Master-Gate Message Isolation (`conan_conversations/{conversationId}/messages/{messageId}`)**: Message creation validates parent ownership via `getAfter(...)` / `get(...)` on the parent conversation and binds `userId == request.auth.uid` and `conversationId == conversationId`. Message content exceeds bounds (>25,000 chars) or ghost fields are rejected.

## 5. CONAN PLAY — KALINGA Security Invariants
1. **Owner-Only Profile & Bounded Progression (`conan_play_profiles/{userId}`)**: New profiles MUST initialize with `firepower == 0`, `matchesPlayed == 0`, `wins == 0`, `kills == 0`, `deaths == 0`, `assists == 0`, `headshots == 0`. Updates require a non-empty server `verificationSignature` and strictly cap per-update deltas (`firepower <= existing().firepower + 950`, `matchesPlayed <= existing().matchesPlayed + 1`, `kills <= existing().kills + 60`) while keeping `userId` and `conanId` immutable.
2. **Immutable Verified Match History (`conan_play_matches/{matchRecordId}`)**: Append-only (`allow update: if false;`), owner-scoped reads (`resource.data.userId == request.auth.uid || isAdmin()`), and strict bounds (`fpEarned` between 25 and 950, `kills <= 60`, `createdAt == request.time`, valid `verificationSignature`).
3. **Public Non-PII Global Leaderboard (`conan_play_leaderboard/{userId}`)**: Contains zero PII (`email`, tokens excluded). Writes are strictly restricted to `isOwner(userId)` and MUST atomically match `getAfter(/databases/$(database)/documents/conan_play_profiles/$(userId)).data.firepower` so leaderboard scores cannot diverge from verified profile Firepower.

## 6. KALINGA Action RPG (Phase 01) Character Security Invariants
1. **Owner-Only Protagonist Isolation (`kalinga_rpg_characters/{userId}`)**: Reads (`get`, `list`) and writes (`create`, `update`) are strictly restricted to `request.auth.uid == userId` or `isAdmin()`.
2. **Immutable Internal Player ID & Starter Attribute Guard**: Every character binds a separate unique `playerId` (`^KLG-P-[A-Z0-9]{8}$`) immutably on creation. During Phase 01, starter attributes (`level == 1`, `health == 120`, `maxHealth == 120`, `stamina == 100`, `strength == 14`, `agility == 12`, `focus == 10`, `posture == 15`) are locked against client-side stat inflation while allowing full appearance, concept, face, hair, and costume customization updates.


