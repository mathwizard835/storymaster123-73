import { describe, expect, test } from "bun:test";
import { decideSubscriptionGate, isKnownPaid, writeCachedSub } from "../src/lib/subscriptionGate";

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };

describe("paywall gate", () => {
  test("a failed check never paywalls a known subscriber, and keeps the paid note", () => {
    expect(decideSubscriptionGate({ lookup: "failed", appleActive: false, knownPaid: true })).toEqual({ allow: true, remember: "keep" });
  });
  test("a failed check with no paid note still reaches the paywall, without erasing anything", () => {
    expect(decideSubscriptionGate({ lookup: "failed", appleActive: false, knownPaid: false })).toEqual({ allow: false, remember: "keep" });
  });
  test("Apple says active: family goes in even when our records show nothing", () => {
    expect(decideSubscriptionGate({ lookup: "none", appleActive: true, knownPaid: false })).toEqual({ allow: true, remember: true });
    expect(decideSubscriptionGate({ lookup: "failed", appleActive: true, knownPaid: false }).allow).toBe(true);
  });
  test("a truly ended pass still sees the paywall, even with an old paid note", () => {
    expect(decideSubscriptionGate({ lookup: "none", appleActive: false, knownPaid: true })).toEqual({ allow: false, remember: false });
  });
  test("an active pass goes in", () => {
    expect(decideSubscriptionGate({ lookup: "active", appleActive: false, knownPaid: false })).toEqual({ allow: true, remember: true });
  });
});

describe("paid note", () => {
  test("lasts 24 hours, per account", () => {
    const s = mem(); writeCachedSub("u", true, s);
    const at = JSON.parse(s.getItem("smq.sub.known.u")!).at;
    expect(isKnownPaid("u", at + 23 * 3600_000, s)).toBe(true);
    expect(isKnownPaid("u", at + 25 * 3600_000, s)).toBe(false);
    expect(isKnownPaid("other", at, s)).toBe(false);
    expect(isKnownPaid(null, at, s)).toBe(false);
  });
  test("is erased only by an explicit 'not subscribed'", () => {
    const s = mem(); writeCachedSub("u", true, s); writeCachedSub("u", false, s);
    expect(isKnownPaid("u", Date.now(), s)).toBe(false);
  });
});
