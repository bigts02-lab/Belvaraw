# Raw Fashion Hub — Firestore Security Specification

## Data Invariants
1. Only verified admin accounts (`rawmarket360@gmail.com` with `email_verified == true` or UIDs listed in `/admins/{uid}`) may create, update, or delete `/products`, `/activities`, `/alerts`, or `/settings`.
2. `/orders` contains customer PII (`customerEmail`, `customerPhone`, `shippingAddress`) and must only be readable by the order's owning authenticated user (`resource.data.userId == request.auth.uid`) or a verified admin.
3. Terminal order statuses (`delivered`, `cancelled`) cannot be modified by non-admin callers.
4. All document IDs must conform to `^[a-zA-Z0-9_\-]+$` with maximum length 128 characters.
5. Every string and list field has an explicit `.size()` bound, and every write enforces exact key allowlists (`hasAll`/`hasOnly` or `affectedKeys().hasOnly()`).

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated write to `/products/rfh-croc-leather-top` with price `0.01`.
2. Spoofed admin write where `request.auth.token.email == 'rawmarket360@gmail.com'` but `email_verified == false`.
3. Shadow-field injection on `/products/p1` adding `isVerified: true`.
4. Resource poisoning using a 1,500-character document ID on `/orders/{hugeId}`.
5. Non-owner reading another customer's `/orders/{orderId}` PII document.
6. Unscoped `list` scrape on `/orders` by a non-admin customer without `where('userId', '==', uid)`.
7. Non-admin attempting to read `/alerts` or `/settings/low_stock_alerts`.
8. Non-admin attempting to escalate privileges by creating `/admins/{uid}`.
9. Value poisoning: updating `/orders/{orderId}` status to an invalid string `"free_item"`.
10. Immutability bypass: attempting to overwrite `userId` or `createdAt` on an existing `/orders/{orderId}`.
11. Unbounded array attack: creating `/orders/{orderId}` with 100 items exceeding max size `25`.
12. Fake timestamp injection: setting `serverCreatedAt` to a client-forged date instead of `request.time`.
