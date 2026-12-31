# Security Specification — Expense & Medicine Manager

## 1. Data Invariants
- Every document lives strictly inside `/users/{userId}/...` where `{userId}` equals `request.auth.uid`.
- Every document's `userId` field must equal `request.auth.uid` on `create` and remain immutable on `update`.
- All PII (`email`, `phone`, `businessName`) resides exclusively inside `/users/{userId}` and `/users/{userId}/suppliers/{supplierId}`, readable and writable only by the owning user.
- All numeric monetary and stock fields (`amount`, `quantity`, `quantitySold`, `costPrice`, `sellingPrice`, `totalAmount`, `totalPurchaseValue`, `totalSellingValue`) are validated as numbers with sane bounds (`>= 0` and `<= 1_000_000_000`).
- Every string field has explicit `.size()` bounds matching `firebase-blueprint.json`.
- Document IDs in path variables match `^[a-zA-Z0-9_\-]+$` and are `<= 128` characters.
- Temporal integrity: `createdAt == request.time` on `create`, `createdAt` immutable on `update`, and `updatedAt == request.time` on both `create` and `update`.
- Strict key allowlists (`hasAll` + `hasOnly` on `create`, `affectedKeys().hasOnly(...)` on `update`) prevent shadow fields.
- Array `expiryAlertDays` is bounded to `size() <= 12` and checks `size() > 0 && arr[0] is number` (or empty list).
- Purchases and sales must reference a medicine document belonging to the same user (`exists(...)` on `create` for `medicineId` in `/users/{userId}/medicines/{medicineId}`).

## 2. Dirty Dozen Attack Payloads (Must All Yield `PERMISSION_DENIED`)
1. Unauthenticated read of `/users/alice/expenses`.
2. Authenticated `bob` reading `/users/alice/expenses/exp_1`.
3. Authenticated `bob` listing `/users/alice/medicines`.
4. `alice` creating an expense with `userId: "bob"` (identity spoofing).
5. `alice` creating an expense with shadow field `isAdmin: true` (shadow write).
6. `alice` creating an expense with `amount: -500` (negative monetary value).
7. `alice` creating a medicine with a 200KB `name` string (resource poisoning).
8. `alice` updating an expense to change `userId` or `createdAt` (immutable field tampering).
9. `alice` creating an expense with fake client timestamp `createdAt: "2020-01-01"` (temporal forgery).
10. `alice` writing a sale for non-existent `medicineId: "ghost_med"` (orphaned write).
11. `alice` setting `settings.expiryAlertDays` to an array of 50 elements (array DoS).
12. `alice` passing an invalid document ID containing `$` or >128 chars (ID poisoning).

## 3. Master Source of Truth
All subcollections belong directly to `/users/{userId}`. Because ownership is bound to the path segment `{userId}` matching `request.auth.uid`, access checks require zero extra `get()` lookups for reads/lists while preserving instant cross-user isolation.
