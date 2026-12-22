# HireWise AI Security Specification (Payload-First TDD)

## 1. Data Invariants
1. **Recruiter Isolation (PII Protection)**: Every document in `users`, `jobs`, `candidates`, `screenings`, and `evaluations` belongs strictly to a single authenticated, email-verified recruiter (`ownerId == request.auth.uid`, or document ID `userId == request.auth.uid` for `/users/{userId}`). Candidate PII (`email`, `phone`, `fullName`, `rawTextPreview`) is never readable or listable by any other user.
2. **Referential Integrity**: A `candidate` document cannot be created without referencing an existing `jobId` owned by the same recruiter. A `screening` document cannot be created without referencing both an existing `jobId` and an existing `candidateId` owned by the same recruiter.
3. **Immutable Audit History**: `screenings` and `evaluations` are append-only historical audit snapshots (`allow update: if false;`), while owners may delete their own records.
4. **Action-Based Updates & Terminal State Guard**: `jobs` and `candidates` only allow explicit allowlisted field groups on update. Once a `job` reaches status `closed`, no further modifications are permitted.
5. **Temporal & Schema Integrity**: All `createdAt` fields must equal `request.time` on creation and never change on update. All `updatedAt` fields must equal `request.time` on update. No shadow/ghost keys allowed on create or update.
6. **Bounded Payloads**: Every string and array enforces strict upper bounds (`.size() <= MAX`) to prevent Denial-of-Wallet resource exhaustion.

## 2. The "Dirty Dozen" Attack Payloads
1. **Cross-Tenant Read**: User B executes `get /candidates/{userACandidateId}` → `PERMISSION_DENIED`.
2. **Blanket List Query**: User B executes `list /candidates` without `where('ownerId', '==', userB)` → `PERMISSION_DENIED`.
3. **Owner Spoofing on Create**: User A creates `/jobs/j1` with `ownerId: userB` → `PERMISSION_DENIED`.
4. **Unverified Email Write**: User with `email_verified: false` attempts to create `/jobs/j1` → `PERMISSION_DENIED`.
5. **Shadow Ghost Field**: User A creates `/jobs/j1` with extra key `isAdminApproved: true` → `PERMISSION_DENIED`.
6. **Orphan Candidate**: User A creates `/candidates/c1` referencing non-existent `jobId: "missing-job"` → `PERMISSION_DENIED`.
7. **Cross-Tenant Job Reference**: User A creates `/candidates/c1` referencing User B's `jobId` → `PERMISSION_DENIED`.
8. **ID Poisoning**: User A creates `/jobs/{150-char-invalid$id}` → `PERMISSION_DENIED`.
9. **Array Bomb**: User A creates `/jobs/j1` with `requiredSkills` array of length 50 → `PERMISSION_DENIED`.
10. **Immutable Screening Tampering**: User A attempts `update /screenings/s1` changing `overallScore` to `100` → `PERMISSION_DENIED`.
11. **Terminal State Bypass**: User A attempts `update /jobs/closedJob` changing `title` after `status == 'closed'` → `PERMISSION_DENIED`.
12. **Timestamp Forgery**: User A creates `/jobs/j1` with client-forged `createdAt: 2020-01-01` → `PERMISSION_DENIED`.
