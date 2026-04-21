# Firebase Security Specification

## Data Invariants
1. **User Ownership**: A user document at `/users/{userId}` can only be accessed by the user with UID `userId`.
2. **Withdrawal Integrity**:
   - `userId` in `WithdrawalRequest` must match the authenticated `request.auth.uid`.
   - `status` defaults to `PENDING` on creation. Only Admins can modify `status`.
   - `amount` must be between 10 and 100,000 coins.
   - `upiId` must contain an '@' symbol.
3. **Immutability**: Once created, `userId` and `amount` of a withdrawal request cannot be changed (except by Admins).

## The Dirty Dozen Payloads (Negative Tests)

1. **Identity Spoofing**: Attempt to create a user profile for someone else.
   - Target: `/users/target_uid` (as user `attacker_uid`)
   - Payload: `{ "coins": 1000000, "doneTasks": [] }`
   - Expected: `PERMISSION_DENIED`

2. **Withdrawal Hijacking**: Attempt to create a withdrawal request for another user's coin balance.
   - Target: `/withdrawals/hijack_id`
   - Payload: `{ "userId": "victim_uid", "amount": 1000, "status": "PENDING" ... }`
   - Expected: `PERMISSION_DENIED`

3. **Self-Approval**: Attempt to approve your own withdrawal request.
   - Target: `/withdrawals/my_req`
   - Payload: `{ "status": "APPROVED" }` (on existing document)
   - Expected: `PERMISSION_DENIED` (unless Admin)

4. **Negative Withdrawal**: Attempt to withdraw a negative amount.
   - Target: `/withdrawals/neg_id`
   - Payload: `{ "amount": -500 ... }`
   - Expected: `PERMISSION_DENIED`

5. **Resource Exhaustion**: Attempt to use a giant string as a UPI ID.
   - Target: `/withdrawals/giant_id`
   - Payload: `{ "upiId": "A".repeat(2000) ... }`
   - Expected: `PERMISSION_DENIED`

6. **Shadow Field Injection**: Attempt to inject an `isVerified` hidden field.
   - Target: `/users/my_id`
   - Payload: `{ "coins": 100, "doneTasks": [], "isVerified": true }`
   - Expected: `PERMISSION_DENIED` (due to strict schema)

7. **Date Spoofing**: Attempt to set a future date. (Harder to validate purely with rules without `request.time` but we'll try).

8. **Admin Privilege Escalation**: Attempt to add yourself to `/admins/` collection.
   - Target: `/admins/attacker_uid`
   - Payload: `{ "role": "admin" }`
   - Expected: `PERMISSION_DENIED`

9. **Terminal State Break**: Attempt to change a `REJECTED` request back to `PENDING`.

10. **Listing Leak**: Attempt to list all users as a regular user.
    - Expected: `PERMISSION_DENIED`

11. **Orphaned Request**: Create withdrawal for a non-existent project (not applicable here, but for a valid user).

12. **Malicious ID injection**: Use `../../../` in document ID (ID poisoning).

## Implementation Rules
The `firestore.rules` file will implement these protections using the "Eight Pillars" of hardened rules.
