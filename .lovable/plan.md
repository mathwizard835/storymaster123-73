# Restore story writing (retired AI model)

## What is wrong

Every new story fails right after personalization because the AI model that writes the stories, Claude Sonnet 4.5, was switched off by Anthropic on November 30, 2026. Your server logs show each request being refused with "model was not found. It was retired on 2026-11-30".

- Affected: every family with fewer than 20 stories (they are served by Sonnet), and all end-of-story quizzes.
- Not affected: families with 20+ stories and the free demo, which use Claude Haiku 4.5 (still running).
- Nothing the families did, and unrelated to the crash fix or the paywall changes.

## The fix

Move story writing and quizzes to Anthropic's named replacement, Claude Sonnet 5.5.

- This is a server-side change. It reaches the website and every iPhone immediately, with no App Store update.
- It uses your existing Anthropic key. Nothing new to buy; Sonnet 5.5 is priced lower than the old model ($2 / $10 per million tokens vs $3 / $15).
- Story rules, safety rules, prompts, reading levels and the "switch to Haiku after 20 stories" rule stay exactly as they are.

## Steps

1. Switch the model for stories and quizzes to Sonnet 5.5.
2. Adjust the request for the new model so stories stay as fast as before and are not cut short (the new model "thinks" before answering by default, which would eat into the story length limit).
3. Make the code that reads the AI's reply tolerant of the new reply shape, for stories, retries and quizzes.
4. Deploy, then test live: a new story (scene 1), a continuation scene, and a quiz. Check the logs show no errors.
5. Update the cost-tracking table and the saved project note about which models are used.

## Safeguards

- Haiku path (20+ stories, demo) is left untouched.
- No change to limits, subscription checks, or the app itself.
- I will only report it fixed after a real story generates end to end.

## Worth knowing

Claude Haiku 4.5 is still running, but Anthropic's guaranteed date for it (October 15, 2026) has passed, so it could be retired with 60 days' notice. Once stories are working again, I recommend a small follow-up: an automatic fallback so a retired model never takes story writing down again. Not included in this fix to keep it fast and small.

## Technical details

File: `supabase/functions/generate-story/index.ts`

- Replace `claude-sonnet-4-5-20250929` with `claude-sonnet-5-5` at the quiz call (line ~550) and the default `selectedModel` (line ~781).
- Per Anthropic's Sonnet 5.5 migration guide, for requests using Sonnet 5.5 only (not Haiku 4.5): add `thinking: { type: "between_tools" }` (the supported way to turn off up-front thinking; `disabled` returns 400) and an explicit `output_config: { effort: "low" | "medium" }`. Build these as a conditional spread keyed on `selectedModel` in `callAnthropic`, `callAnthropicStream` and the quiz call, so the Haiku request body is byte-identical to today.
- Replace `content?.[0]?.text` reads (lines ~566, ~1156, ~1293, ~1398) with a small helper that joins blocks where `type === "text"`. The streaming parser already filters on `text_delta`, so it needs no change.
- Verified absent in this function: `temperature`/`top_p`/`top_k`, assistant prefill, forced tool choice, beta headers — none of the other 400-triggering settings apply.
- `supabase/functions/analytics-rollup/index.ts`: add `claude-sonnet-5-5: { in: 2, out: 10 }` to `MODEL_COSTS` (keep existing entries for historical rows).
- Update memory `ai/generation-model-switching.md` to name Sonnet 5.5.
- Deploy `generate-story` and `analytics-rollup`; verify with `curl_edge_functions` (stream and non-stream, scene 1 + continuation + quiz) and `edge_function_logs`.
