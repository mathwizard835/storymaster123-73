# Investigate Ahren’s unexpected paywall

## Priority and scope
Determine whether a paid subscription was cancelled, failed to synchronize, belongs to another identity, or was incorrectly rejected by the app. Do not charge again, grant unverified access, merge accounts, or alter payment records while investigating.

The owner does not know the payment source; the incident-time question remains open. Implementation waits for approval; this investigation changes no app code or live data.

## Confirmed account evidence
- `ahren.kurella@gmail.com` maps to account `0c7640c4-5bfa-41f0-8120-8ffa771de50b`.
- That account has **no subscription rows**, including active, cancelled or expired rows. There are also none keyed by its account ID as device ID.
- A separate account, `ahrenkurella@gmail.com`, exists and also has no user-linked subscription rows. Do not merge these identities based on email similarity alone.
- The conversation’s June 19, 2026 investigation already recorded no subscription row for the dotted account. The current absence therefore does **not establish a recent cancellation**.
- The latest stored story activity for the dotted account is February 4, 2026; latest recorded app-session activity is October 5, 2026, marked web. Those records cannot date the newly reported incident.
- No matching support requests were found. Recent RevenueCat function logs were unavailable and the historical account-log search returned no rows; neither result establishes absence of payment events.
- No external-service connections are available through the connector tools. Apple/RevenueCat or Stripe payment status has not been independently verified.

## Confirmed code risks, not confirmed incident causes
1. `getUserSubscription()` catches lookup failures and returns the same null result as a successful lookup with no subscription. `RequireSubscription` treats that result as non-subscribed, so its error fallback is bypassed and previously positive local evidence can be removed.
2. The gate’s short retries call the same 30-second subscription cache without invalidating a cached negative result. Those retries need not obtain fresh evidence.
3. Apple purchases grant a local ten-minute grace flag. The client attempts to insert a subscription, but the current subscription RLS policies only permit authenticated SELECT of the caller’s own rows; client activation is not a reliable persistence path.
4. The gate does not call the existing RevenueCat subscription-status helper before rejecting access after that grace period. A missed webhook can therefore leave Apple-confirmed payment absent from the app’s subscription table.
5. The RevenueCat handler cancels old active rows before inserting replacement rows and acknowledges insert failures with success. That can leave a user without a replacement after an error. No such event has been demonstrated for Ahren.
6. RevenueCat cancellation marks rows cancelled; the client allows cancelled rows until their future expiration, but new-story server enforcement queries only active rows. These paths are inconsistent for still-paid cancellation periods. This does not explain an account with no rows by itself.

## Investigation steps
1. Obtain payment source and approximate last-working/first-paywall times.
2. Match the actual store transaction or Stripe customer/subscription to the correct StoryMaster account. For Apple, check the active entitlement, expiration, purchase identity/aliases, transfer history and relevant webhook deliveries. For web, check payment status, paid period and webhook delivery. Use a connected service when available; otherwise the owner supplies redacted status/event details or connects it.
3. If payment remains active, identify precisely why no row is linked to this account. Distinguish an anonymous purchase, wrong sign-in identity, missing delivery, rejected insert and expired subscription before choosing a repair.
4. Restore access only from verified payment evidence through an authenticated server-side reconciliation path. Do not request another payment or manually invent an expiration date.

## Conditional correction plan
- Separate lookup failure from confirmed lack of entitlement; preserve existing positive state during a recoverable verification failure without changing authoritative billing status.
- Make retries fetch fresh evidence and prevent overlapping checks or old-account responses from overwriting newer state.
- If Apple synchronization is implicated, verify payment server-side and persist it for the authenticated owner; keep elevated credentials out of the app. Ensure initialization and identity attachment finish before checking purchases.
- If webhook replacement failure is implicated, make reconciliation idempotent and avoid removing valid access before a replacement has safely persisted. Return retryable failures for unsuccessful processing.
- Align client and story-generation checks on verified paid-through dates, while distinguishing cancellation at renewal from actual expiration, refund or revocation.
- Change only paths supported by the investigation and the owner’s approval. Do not widen RLS, add free stories, alter prices or switch providers.

## Tests and release checks
Add targeted tests for lookup errors versus true absence, fresh retries, account switching, still-paid cancellation periods and confirmed expiration. If Apple synchronization is changed, also cover missed delivery, duplicate/delayed events, failed replacement and restoration to the correct identity.

Exercise the affected payment path with a verified subscription: sign in, resume, background/return, create a story and restore purchases. A code test or database query alone cannot confirm the original on-device symptom is fixed.

A server-only reconciliation correction can reach existing installs; changes to the native gate or purchase flow require a new iOS release. Decide release scope after identifying the cause.

## Earlier task: Anthropic warning
The December 12 email reports three retired-Sonnet failures on **December 11**, without individual times. Current source uses Sonnet 5.5/Haiku 5.5 and later December 11 records include Sonnet 5.5 at 20:52 and 20:56 UTC. Exact origins of those three failures remain unconfirmed. No model or prompt change is justified by that email alone. A fresh signed-in story check remains open.
