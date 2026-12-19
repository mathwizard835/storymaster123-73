# Keep each account's data separate on a shared phone

## What I checked
I read the code that saves things on the phone, and looked at today's records for the two accounts used on iPhone (davenmantri@ and monicakurella@).

## What is true

**1. Stories saved on the server are locked to their account.** Every story lookup asks only for the signed-in account's stories, and the server refuses to hand over anyone else's. No story from one account was opened or copied into the other today.

**2. The phone itself keeps several things that are not tied to an account.** These stay on the phone when a different account signs in. Confirmed in the code:

| Kept on the phone, shared by every account | Where it shows up |
|---|---|
| Level, experience and skills | Home screen, parent mode, achievements |
| Achievements and "stories finished" total | Home screen, parent mode, achievements |
| The last few finished stories (titles, tags) | "Recent Stories" on the home screen, when the account has fewer than 3 of its own |
| Stories saved for offline reading | Story gallery, when the phone is offline or the load fails |
| The last child profile typed in (name, age, interests) | Used to write a new story if the story screen opens without a fresh profile |
| Items, learning progress, quiz results | Inside a story |

The level and totals are the worst case: when an account signs in, the app deliberately keeps the *higher* of "what this account earned" and "what is already on the phone". So a second account inherits the first account's level, achievements and story total, in parent mode too.

**3. The name in parent mode comes from the account, not from the phone.** It is the hero name typed for that account's most recently *finished* story:
- monicakurella@ shows "Mantri-Kurella" (finished Dec 18, 9:37 pm Eastern)
- davenmantri@ shows "Mantri" (finished Dec 17)

So the name is not leaking between accounts. It can still look wrong because it changes whenever a story is finished under a different hero name, and these two accounts have very similar names and football stories.

## What is not confirmed
- **Which story appeared on your phone.** The records show that at 12:18 pm Eastern today, on davenmantri@, "The Runaway Pigskin" (hero "Mantri", started Dec 17 on that same account) was opened and closed again. That story belongs to davenmantri@. If you saw a different title, or saw it in the "Recent Stories" list rather than as an open story, it came from the phone's shared list in the table above.
- Whether the numbers you saw in parent mode were the carried-over ones. The code makes that happen whenever two accounts use one phone, but I have not seen your screen.

## The fix

### Step 1: Confirm what you saw
Tell me the title or hero name of the story that appeared and which account you were signed in to. The fix below is the same either way; this only tells us whether anything else needs looking at.

### Step 2: Clear the phone's saved data when a different account signs in
- The phone remembers which account its saved data belongs to.
- When a different account signs in, everything in the table above is cleared before any screen is shown, then rebuilt from that account's own history on the server.
- Signing out and back in to the *same* account clears nothing.
- The first time the updated app opens, it does this clean-up once, because phones that have already been shared may hold mixed data.

### Step 3: Stop the "keep the higher number" rule from crossing accounts
The rule stays (it protects progress earned seconds ago from being overwritten), but only compares against data that belongs to the same account. Step 2 guarantees that.

### Step 4: Remove the two fallbacks that can show another account's stories
- Home screen "Recent Stories": the phone's own list is only used when it belongs to the signed-in account.
- Offline gallery: same rule.

### Step 5: Tests
Small automated tests for the rule, beside the existing ones:
- A different account signing in clears level, achievements, finished-story list, offline stories, child profile, items, learning and quiz data.
- The same account signing in again keeps everything.
- The crash-recovery save for an unfinished story survives for its own account and is ignored for another.
- Things that belong to the phone, not the account, are never cleared: the phone's ID, the "seen the intro" flag, notification choice, and each account's own "has paid" note.

Then a check in the running app: sign in as one account, note the level and recent stories, sign out, sign in as a second account, and confirm the home screen and parent mode show only the second account's data.

### Step 6: Release
- Website: live when you publish.
- iPhone: needs a new App Store version, because this code lives in the app. It can ride along with the paywall protection build if that has not been submitted yet.

## Safeguards so nothing else breaks
- No server data is touched. Nothing is deleted from any account; only the copy on the phone is cleared, and it is rebuilt from the account's history.
- Crash recovery, the paywall protection, subscriptions, story writing and story instructions are not changed.
- One visible side effect: after the one-time clean-up, a level could drop slightly on a phone that held extra experience the server never recorded. On a shared phone that "extra" is usually the other account's.

## Optional ideas (not included unless you want them)
- Parent mode could show the name from the account's most recent story of any kind (finished or not), or let the parent set the child's name once in settings, so it stops changing with each hero name.

## Technical details
- New `src/lib/accountScope.ts`: owner marker key `smq.local_owner`; `ensureLocalDataOwner(userId)` compares and, on mismatch or missing marker, removes `smq.character`, `smq.achievements`, `smq.abilities`, `smq.inventory`, `smq.learning_progress`, `smq.quiz`, `smq.completed_stories` from localStorage; `smq.profile`, `smq.current_story`, `smq.offline_stories`, `smq.offline_stories_timestamp` through `mobileStorage`; `premium-theme`; calls `clearSceneCache()`; drops `sm_story_checkpoint_v1` only when its `userId` differs. Pure core takes a storage object so it can be tested like `storyRecovery.ts`.
- Never cleared: `smq.device_id`, `hasSeenOnboarding`, `notifications-enabled`, `push-token`, `smq.sub.known.<uid>`, IAP grace keys, `smq.analytics_session`, `demo_story_used`, `sm_version_reload_at`, Supabase auth keys.
- `src/hooks/useAuth.tsx`: await `ensureLocalDataOwner(session.user.id)` before `setLoading(false)` in both the `onAuthStateChange` handler and the `getSession()` bootstrap, so `ProtectedRoute` holds the loading screen until local data is clean. `Dashboard` and `ParentDashboard` read `loadCharacter()`/`loadAchievements()` in `useState` initialisers, so the clean-up must finish before they mount. Guard against a stale call when the account changes mid-clean-up.
- `src/lib/syncProgress.ts`: no logic change needed once local data is owner-scoped; `existingLocal`/`existingCharacter` are then always the same account's.
- `src/pages/Dashboard.tsx` (line 40, 786–879) and `src/pages/StoryGallery.tsx` offline fallback: unchanged in behaviour, safe because their sources are cleared on account change.
- Tests: `tests/accountScope.test.ts`.
- No database migration, no edge function change.
