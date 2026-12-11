// Admin-only aggregate analytics reader.
//
// Returns ONLY aggregate counts/averages — no raw events, no identifiers.
// Caller must be authenticated AND have the 'admin' role.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Max-Age": "86400",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

// Rough Anthropic price estimates (USD per 1M tokens). Source-of-truth lives
// outside this function; numbers below are intentionally conservative.
const MODEL_COSTS: Record<string, { in: number; out: number }> = {
  "claude-sonnet-4-20250514": { in: 3, out: 15 },
  "claude-haiku-4-5-20251001": { in: 1, out: 5 },
  "claude-sonnet-5-5": { in: 2, out: 10 },
  "claude-haiku-5-5": { in: 0.1, out: 0.5 },
};

function estimateCost(model: string | undefined, tokensIn: number, tokensOut: number): number {
  const c = MODEL_COSTS[model ?? ""] ?? { in: 3, out: 15 };
  return (tokensIn / 1_000_000) * c.in + (tokensOut / 1_000_000) * c.out;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  // Auth: must be a logged-in admin.
  const authHeader = req.headers.get("Authorization");
  if (!authHeader || !authHeader.toLowerCase().startsWith("bearer ")) {
    return new Response(JSON.stringify({ error: "unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const token = authHeader.slice("bearer ".length).trim();

  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false },
  });

  const { data: userData, error: userErr } = await userClient.auth.getUser(token);
  const userId = userData?.user?.id;

  if (userErr || !userId) {
    console.error("analytics-rollup auth failed", userErr);
    return new Response(JSON.stringify({ error: "unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });

  const { data: roleData, error: roleErr } = await admin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();

  if (roleErr || !roleData) {
    return new Response(JSON.stringify({ error: "forbidden" }), {
      status: 403,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Window: default last 7 days, max 90.
  let days = 7;
  try {
    const url = new URL(req.url);
    const d = Number(url.searchParams.get("days"));
    if (Number.isFinite(d) && d >= 1 && d <= 90) days = Math.floor(d);
  } catch { /* ignore */ }

  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

  // Pull recent events (capped). Service role bypasses RLS but we never expose
  // raw rows to the client — only aggregates derived below.
  const { data: events, error: evtErr } = await admin
    .from("analytics_events")
    .select("event_category,event_name,session_token,meta,created_at")
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(50_000);

  if (evtErr) {
    console.error("analytics-rollup read failed:", evtErr);
    return new Response(JSON.stringify({ error: "read failed" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const rows = events ?? [];

  // ---------- 1. System-level usage (aggregate) ----------
  const sessions = new Set<string>();
  let storiesGeneratedTotal = 0;
  let storiesFromCache = 0;
  let storiesNew = 0;
  const storiesPerSession = new Map<string, number>();

  // ---------- 2. Performance + cost ----------
  const latencies: number[] = [];
  let costTotal = 0;
  const modelCounts = new Map<string, number>();

  // ---------- 3. Subscription ----------
  const subscriptionEvents = { started: 0, renewed: 0, churned: 0, trial: 0 };
  const planDistribution = new Map<string, number>();

  // ---------- 4. Content ----------
  const lengthDistribution = new Map<string, number>();
  const themeDistribution = new Map<string, number>();
  const ageBucketUsage = new Map<string, number>();

  // ---------- 5. Cache ----------
  let cacheHits = 0;
  let cacheMisses = 0;
  const promptHashFreq = new Map<string, number>();
  const cacheByDay = new Map<string, { hits: number; misses: number }>();

  // ---------- 6. Funnel ----------
  // Total event counts (one per session-step is fine; client de-dupes per session).
  const FUNNEL_STEPS = [
    "app_opened",
    "story_started",
    "story_completed",
    "paywall_viewed",
    "parent_gate_opened",
    "subscription_started",
  ] as const;
  const funnelCounts: Record<string, number> = Object.fromEntries(
    FUNNEL_STEPS.map((s) => [s, 0]),
  );

  for (const r of rows) {
    sessions.add(r.session_token);
    const meta = (r.meta ?? {}) as Record<string, unknown>;
    const day = (r.created_at as string).slice(0, 10);

    if (r.event_category === "system" && r.event_name === "story_generated") {
      storiesGeneratedTotal += 1;
      storiesPerSession.set(
        r.session_token,
        (storiesPerSession.get(r.session_token) ?? 0) + 1,
      );
    }

    if (r.event_category === "performance" && r.event_name === "story_latency") {
      const ms = Number(meta.latency_ms);
      if (Number.isFinite(ms)) latencies.push(ms);
      const tokIn = Number(meta.tokens_in) || 0;
      const tokOut = Number(meta.tokens_out) || 0;
      const model = typeof meta.model === "string" ? meta.model : undefined;
      if (model) modelCounts.set(model, (modelCounts.get(model) ?? 0) + 1);
      costTotal += estimateCost(model, tokIn, tokOut);
    }

    if (r.event_category === "subscription") {
      const evt = String(meta.event ?? "");
      if (evt in subscriptionEvents) {
        (subscriptionEvents as any)[evt] += 1;
      }
      const plan = typeof meta.plan === "string" ? meta.plan : null;
      if (plan) planDistribution.set(plan, (planDistribution.get(plan) ?? 0) + 1);
    }

    if (r.event_category === "content" && r.event_name === "story_started") {
      const len = typeof meta.length_bucket === "string" ? meta.length_bucket : null;
      if (len) lengthDistribution.set(len, (lengthDistribution.get(len) ?? 0) + 1);
      const theme = typeof meta.theme_category === "string" ? meta.theme_category : null;
      if (theme) themeDistribution.set(theme, (themeDistribution.get(theme) ?? 0) + 1);
      const age = typeof meta.age_bucket === "string" ? meta.age_bucket : null;
      if (age) ageBucketUsage.set(age, (ageBucketUsage.get(age) ?? 0) + 1);
    }

    if (r.event_category === "cache") {
      const hit = meta.hit === true;
      if (hit) {
        cacheHits += 1;
        storiesFromCache += 1;
      } else {
        cacheMisses += 1;
        storiesNew += 1;
      }
      const dayBucket = cacheByDay.get(day) ?? { hits: 0, misses: 0 };
      if (hit) dayBucket.hits += 1; else dayBucket.misses += 1;
      cacheByDay.set(day, dayBucket);

      const ph = typeof meta.prompt_hash === "string" ? meta.prompt_hash : null;
      if (ph) promptHashFreq.set(ph, (promptHashFreq.get(ph) ?? 0) + 1);
    }

    if (r.event_category === "funnel") {
      if (r.event_name in funnelCounts) {
        funnelCounts[r.event_name] += 1;
      }
    }
  }

  // Funnel conversion rates between consecutive steps. A rate is null when
  // the previous step has no events in the window (avoids divide-by-zero
  // and prevents misleading "0%" values from showing up).
  function rate(numerator: number, denominator: number): number | null {
    if (denominator <= 0) return null;
    return numerator / denominator;
  }

  const funnelRates = {
    app_to_story_started: rate(funnelCounts.story_started, funnelCounts.app_opened),
    story_started_to_completed: rate(funnelCounts.story_completed, funnelCounts.story_started),
    completed_to_paywall: rate(funnelCounts.paywall_viewed, funnelCounts.story_completed),
    paywall_to_parent_gate: rate(funnelCounts.parent_gate_opened, funnelCounts.paywall_viewed),
    parent_gate_to_subscription: rate(funnelCounts.subscription_started, funnelCounts.parent_gate_opened),
  };

  const definedRates = Object.values(funnelRates).filter(
    (v): v is number => typeof v === "number",
  );
  const avgFunnelRate = definedRates.length
    ? definedRates.reduce((a, b) => a + b, 0) / definedRates.length
    : null;

  const sessionStoryCounts = Array.from(storiesPerSession.values());
  const avgStoriesPerSession = sessionStoryCounts.length
    ? sessionStoryCounts.reduce((a, b) => a + b, 0) / sessionStoryCounts.length
    : 0;

  const cacheTotal = cacheHits + cacheMisses;
  const cacheHitRate = cacheTotal > 0 ? cacheHits / cacheTotal : 0;

  // Top cached prompt hashes — anonymous, frequency only, max 20.
  const topCached = Array.from(promptHashFreq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 20)
    .map(([hash, count]) => ({ hash, count }));

  const cacheHitRateOverTime = Array.from(cacheByDay.entries())
    .sort()
    .map(([date, v]) => ({
      date,
      hit_rate: v.hits + v.misses > 0 ? v.hits / (v.hits + v.misses) : 0,
      hits: v.hits,
      misses: v.misses,
    }));

  // Subscriptions snapshot from user_subscriptions (parent-level only).
  const { count: activeSubsCount } = await admin
    .from("user_subscriptions")
    .select("*", { count: "exact", head: true })
    .eq("status", "active");

  // ---------- Subscriber monthly usage tiers ----------
  // For all currently-active subscribers, count stories started in the last
  // 30 days per user, then bucket into ≥20/≥40/≥60/≥80/≥100 cohorts. Window
  // is always 30 days regardless of the dashboard `days` selector.
  const THIRTY_DAYS_AGO = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const TIER_THRESHOLDS = [20, 40, 60, 80, 100];
  let subscriberUsageTiers = TIER_THRESHOLDS.map((threshold) => ({
    threshold,
    subscribers: 0,
    percent: 0,
  }));

  try {
    // Paginate active subscribers (Supabase default cap is 1000).
    const subUserIds: string[] = [];
    const PAGE = 1000;
    let from = 0;
    while (true) {
      const { data: subPage, error: subErr } = await admin
        .from("user_subscriptions")
        .select("user_id")
        .eq("status", "active")
        .range(from, from + PAGE - 1);
      if (subErr) throw subErr;
      if (!subPage || subPage.length === 0) break;
      for (const row of subPage) {
        if (row.user_id) subUserIds.push(row.user_id as string);
      }
      if (subPage.length < PAGE) break;
      from += PAGE;
    }

    const uniqueSubUserIds = Array.from(new Set(subUserIds));
    const totalSubs = uniqueSubUserIds.length;

    if (totalSubs > 0) {
      // Count stories per user in the last 30 days. Chunk the IN clause to
      // keep URLs reasonable and paginate within each chunk.
      const counts = new Map<string, number>();
      const CHUNK = 200;
      for (let i = 0; i < uniqueSubUserIds.length; i += CHUNK) {
        const chunk = uniqueSubUserIds.slice(i, i + CHUNK);
        let chunkFrom = 0;
        while (true) {
          const { data: storyRows, error: storyErr } = await admin
            .from("user_stories")
            .select("user_id")
            .in("user_id", chunk)
            .gte("started_at", THIRTY_DAYS_AGO)
            .range(chunkFrom, chunkFrom + PAGE - 1);
          if (storyErr) throw storyErr;
          if (!storyRows || storyRows.length === 0) break;
          for (const r of storyRows) {
            const uid = r.user_id as string;
            counts.set(uid, (counts.get(uid) ?? 0) + 1);
          }
          if (storyRows.length < PAGE) break;
          chunkFrom += PAGE;
        }
      }

      subscriberUsageTiers = TIER_THRESHOLDS.map((threshold) => {
        let hit = 0;
        for (const c of counts.values()) {
          if (c >= threshold) hit += 1;
        }
        return {
          threshold,
          subscribers: hit,
          percent: Number((hit / totalSubs).toFixed(4)),
        };
      });
    }
  } catch (e) {
    console.error("subscriber_usage tier calc failed:", e);
  }


  const result = {
    window: { days, since },
    system: {
      stories_generated_total: storiesGeneratedTotal,
      stories_served_from_cache_total: storiesFromCache,
      stories_generated_new_total: storiesNew,
      active_sessions_total: sessions.size,
      avg_stories_per_session: Number(avgStoriesPerSession.toFixed(2)),
      cache_hit_rate: Number(cacheHitRate.toFixed(4)),
    },
    performance: {
      avg_story_generation_latency_ms: latencies.length
        ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
        : 0,
      p95_latency_ms: Math.round(percentile(latencies, 95)),
      estimated_cost_total_usd: Number(costTotal.toFixed(4)),
      estimated_cost_per_story_usd: storiesGeneratedTotal > 0
        ? Number((costTotal / storiesGeneratedTotal).toFixed(6))
        : 0,
      model_usage_breakdown: Object.fromEntries(modelCounts),
    },
    subscription: {
      total_active_subscriptions: activeSubsCount ?? 0,
      events_in_window: subscriptionEvents,
      subscription_type_distribution: Object.fromEntries(planDistribution),
    },
    content: {
      story_length_distribution: Object.fromEntries(lengthDistribution),
      prompt_category_distribution: Object.fromEntries(themeDistribution),
      age_bucket_usage: Object.fromEntries(ageBucketUsage),
    },
    cache: {
      cache_hit_rate_over_time: cacheHitRateOverTime,
      cache_misses_total: cacheMisses,
      top_cached_prompt_hashes: topCached,
    },
    funnel: {
      step_counts: funnelCounts,
      conversion_rates: funnelRates,
      average_conversion_rate: avgFunnelRate,
    },
    subscriber_usage: {
      window_days: 30,
      total_active_subscribers: activeSubsCount ?? 0,
      tiers: subscriberUsageTiers,
    },
  };

  return new Response(JSON.stringify(result), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
