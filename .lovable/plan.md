# Paying family shown the paywall again (night of Dec 18)

## What the records show
- The only account using the app last night was **monicakurella@gmail.com**, on iPhone, from 9:16 pm to 9:38 pm Eastern (Dec 19, 02:16–02:38 UTC). A full five-scene story was finished in that visit. One other account (davenmantri@gmail.com) was on earlier, around 10:20 am Eastern.
- Monica's Adventure Pass is **active and paid through Jan 6, 2027**. It was bought on Dec 7 and has not been cancelled, expired or replaced since. Nothing on it changed last night.
- No second payment was recorded last night for any account. The only payment activity on Dec 17–18 was two ordinary monthly renewals for other families (bhadsavle@gmail.com and sarabayats@yahoo.com), each continuing from the previous month's end date.
- No account was deleted: there are no subscriptions left behind without an owner, and no new accounts or fresh sign-ins since Dec 16.
- Both Ahren accounts (ahren.kurella@ and ahrenkurella@) have no subscription at all and were not used last night, so they are very unlikely to be the account involved.
- Monica's history does include a real lapse: the pass ended on Nov 3 and was bought again on Dec 7. That lapse was reported by Apple, not caused by the app.

## What is not confirmed
- That Monica is the family who reported it. She is the only match for "Kurella" and "last night", but nobody has confirmed it.
- What Apple did when the pass was bought again. Apple's records are not reachable from here, and the purchase service's logs for last night returned nothing. If Apple already had an active subscription, it normally says so and does not charge twice, but that has not been checked.
- Whether the paywall actually appeared on her phone. The visit shows three quick restarts at 9:18 pm, which would fit a paywall detour, but does not prove one.

## Most likely cause
The subscription was never lost. The app wrongly decided it could not see it, and showed the paywall to a family that had paid. Two weaknesses in the paywall check, both re-read in the code today, allow exactly this:

1. When the subscription lookup fails (weak connection, sign-in not ready yet), the app treats the failure as "no subscription". It then also erases its own note that this family had paid, which removes the safety net meant for this situation.
2. Before showing the paywall, the iPhone app never asks Apple whether the family already has an active subscription.

## Steps
1. **Confirm the family and check for a double charge.** The owner asks the family what they saw and whether Apple charged them twice (Apple purchase history, or the customer's page in RevenueCat). A duplicate charge is refunded through Apple.
2. **A failed lookup no longer counts as "not subscribed".** The lookup reports failure separately from "no subscription found". On failure, the paywall check keeps the last known paid state and does not erase it.
3. **Ask Apple before showing the paywall on iPhone.** If the app's own records show no subscription, it checks Apple's answer for the signed-in account first. If Apple says active, the family goes straight in.
4. **Retries really re-check.** The paywall's quick retries skip the 30-second remembered answer so each one looks again.
5. **Tests** for: lookup failure versus genuinely no subscription, the paid note surviving a failure, Apple-says-active letting the family in, and a truly expired pass still reaching the paywall.
6. **Release.** These changes live in the app, so the website gets them on publish and iPhones need a new App Store version.

## Safeguards
- A family whose pass has truly ended still sees the paywall. Nothing here gives free access.
- No prices, plans, payment records or story limits change. No one's subscription is edited by hand.
- Web visitors are unaffected: the paywall gate only runs in the iPhone app.

## Technical details
- `src/lib/subscription.ts` `getUserSubscription()`: the catch block returns `{ subscription: null, plan: null }`, identical to a clean empty result. Add an optional `error: true` field on failure (existing callers keep working) and a way to bypass `subscriptionCache` for a forced check.
- `src/App.tsx` `RequireSubscription.runCheck()`: on `error`, take the existing fail-open path (`readCachedSub`) instead of `setHasSub(false)` + `writeCachedSub(user.id, false)`. Retries call the forced check.
- Before the negative result is accepted on native: `initializeRevenueCat()` → `identifyUser(user.id)` → `checkSubscriptionStatus()` from `src/lib/iapService.ts`; when `isSubscribed`, call `setIapGrace(user.id)`, `writeCachedSub(user.id, true)` and admit. Guard against an older check overwriting a newer one after an account switch.
- Tests beside `tests/storyRecovery.test.ts`; the decision logic is pulled into a small pure function so it can be tested without a device.

## Optional ideas
- If Apple says active but the app's records have no matching row, new stories would still be refused by the server. A server-side check that verifies the purchase with RevenueCat and records it would close that gap, and would reach existing installs without an update. Worth doing only if step 1 shows this happened.
- The Apple update handler marks the old pass cancelled before saving the new one, and reports success even if saving fails. Making that one safe step would prevent a family ever being left with nothing after a renewal. No such failure has been seen.

## Still open from earlier
- A signed-in story on Sonnet 5.5 has not been checked by me since the wording fix.
