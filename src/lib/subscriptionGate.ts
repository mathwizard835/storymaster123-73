// Paywall decision helpers for the native subscription gate.
// Rule: a family that has paid is never asked to pay again. A subscription
// check that FAILED (network blip, sign-in still settling) is not the same as
// "no subscription" and must never show the paywall to a known subscriber.

const SUB_CACHE_PREFIX = 'smq.sub.known.';
const SUB_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

type NoteStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

type CachedSub = { active: boolean; at: number };

const readCachedSub = (userId: string, store: NoteStore): CachedSub | null => {
  try {
    const raw = store.getItem(SUB_CACHE_PREFIX + userId);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedSub;
    if (!parsed || typeof parsed.active !== 'boolean' || typeof parsed.at !== 'number') return null;
    return parsed;
  } catch { return null; }
};

export const writeCachedSub = (userId: string, active: boolean, store?: NoteStore) => {
  try {
    const s = store ?? localStorage;
    // Only cache POSITIVE entitlement. Caching `false` would poison the
    // fail-open fallback: a single bad check (e.g. race right after purchase)
    // would persist and paywall the user on the next network error.
    if (active) {
      s.setItem(SUB_CACHE_PREFIX + userId, JSON.stringify({ active: true, at: Date.now() }));
    } else {
      s.removeItem(SUB_CACHE_PREFIX + userId);
    }
  } catch { /* ignore */ }
};

/** True when this device saw an active subscription for the user in the last 24 hours. */
export const isKnownPaid = (userId: string | null | undefined, now = Date.now(), store?: NoteStore): boolean => {
  if (!userId) return false;
  try {
    const cached = readCachedSub(userId, store ?? localStorage);
    return !!cached && cached.active && (now - cached.at) < SUB_CACHE_TTL_MS;
  } catch { return false; }
};

/** 'active' = paid plan found, 'none' = clean answer with no paid plan, 'failed' = could not check. */
export type SubLookup = 'active' | 'none' | 'failed';

export const decideSubscriptionGate = (input: {
  lookup: SubLookup;
  appleActive: boolean;
  knownPaid: boolean;
}): { allow: boolean; remember: boolean | 'keep' } => {
  if (input.lookup === 'active' || input.appleActive) return { allow: true, remember: true };
  // Could not check: trust what this device last knew, and never erase it.
  if (input.lookup === 'failed') return { allow: input.knownPaid, remember: 'keep' };
  // Clean "no subscription" answer and Apple does not say otherwise.
  return { allow: false, remember: false };
};
