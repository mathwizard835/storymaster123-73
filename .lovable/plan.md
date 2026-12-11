# Restore story writing (retired AI model)

## What is wrong

Every new story fails right after personalization because the AI model that writes the stories, Claude Sonnet 4.5, was switched off by Anthropic on November 30, 2026. Your server logs show each request being refused with "model was not found. It was retired on 2026-11-30".

- Affected: every family with fewer than 20 stories (they are served by Sonnet), and all end-of-story quizzes.
- Not affected today: families with 20+ stories and the free demo, which use Claude Haiku 4.5 (still running, but past its guaranteed date).
- Nothing the families did, and unrelated to the crash fix or the paywall changes.

## Does this need an app update?

No. Story writing happens on your server, not inside the app. The fix reaches the website and every iPhone the moment it is deployed. No App Store submission, no Apple review, nothing for families to install.

## The fix

Move both models to Anthropic's current versions, as you asked:

- Claude Sonnet 4.5 -> Claude Sonnet 5.5 (stories for families under 20 stories, and all quizzes)
- Claude Haiku 4.5 -> Claude Haiku 5.5 (families with 20+ stories, and the free demo)

It uses your existing Anthropic key. Nothing new to buy, and both new models are cheaper than the ones they replace (Sonnet $2 / $10 per million tokens vs $3 / $15; Haiku $0.10 / $0.50 vs $1 / $5).

Story rules, safety rules, prompts, reading levels and the "switch to Haiku after 20 stories" rule stay exactly as they are.

## Steps

1. Switch stories and quizzes to Sonnet 5.5, and the Haiku path to Haiku 5.5.
2. Adjust the requests for the new models so stories stay fast and are not cut short. Both new models "think" before answering by default, and that thinking counts against the story length limit.
3. Make the code that reads the AI's reply tolerant of the new reply shape, for stories, retries and quizzes.
4. Handle the case where a new model declines a request, so the child sees the normal "try again" message instead of a broken screen.
5. Deploy, then test live on both models: a new story (scene 1), a continuation scene, a quiz, and the free demo. Check the logs show no errors.
6. Update the cost-tracking table and the saved project note about which models are used.

## Safeguards

- No change to limits, subscription checks, or the app itself.
- Sonnet is fixed and verified first, since that is what is down right now. Haiku is switched and verified straight after in the same deployment window.
- If Haiku 5.5 produces worse or failing stories in the live test, I will keep Haiku 4.5 (still working) for that path and tell you, rather than break the families who are fine today.
- I will only report it fixed after real stories generate end to end on both models.

## Technical details

File: `supabase/functions/generate-story/index.ts`

- Model IDs: `claude-sonnet-4-5-20250929` -> `claude-sonnet-5-5` (quiz call ~line 550, default `selectedModel` ~line 781); `claude-haiku-4-5-20251001` -> `claude-haiku-5-5` (guest default ~line 781, 20+ stories branch ~line 794). Update the related log strings.
- Thinking / effort, built by one small helper keyed on the model and spread into `callAnthropic`, `callAnthropicStream` and the quiz body:
  - Sonnet 5.5: `thinking: { type: "between_tools" }` (the supported way to run without up-front thinking; `disabled` returns 400) plus explicit `output_config: { effort: "low" }` (raise to medium only if live output quality needs it).
  - Haiku 5.5: no off switch is documented, so leave `thinking` unset and send `output_config: { effort: "low" }`.
- `max_tokens`: thinking counts toward it. Keep the existing budget logic, and for Haiku 5.5 add fixed headroom to the value sent upstream (initial call and retry) so a short thinking block cannot truncate the scene. Sonnet with `between_tools` keeps today's budgets.
- Replace `content?.[0]?.text` reads (~lines 566, 1156, 1293, 1398) with a helper that joins blocks where `type === "text"`. The streaming parser already filters on `text_delta`, so thinking deltas are ignored.
- Treat `stop_reason: "refusal"` as a failed generation that flows into the existing error response (no retry loop).
- Verified absent in this function: `temperature`/`top_p`/`top_k`, assistant prefill, forced tool choice, beta headers, and prompt instructions asking for `<thinking>`/`<reasoning>` output.
- `supabase/functions/analytics-rollup/index.ts`: add `claude-sonnet-5-5: { in: 2, out: 10 }` and `claude-haiku-5-5: { in: 0.1, out: 0.5 }` to `MODEL_COSTS`; keep existing entries for historical rows.
- Update memory `ai/generation-model-switching.md` and the Core line in the memory index to name Sonnet 5.5 and Haiku 5.5.
- Deploy `generate-story` and `analytics-rollup`; verify with `curl_edge_functions` (stream and non-stream; scene 1, continuation, quiz; guest path) and `edge_function_logs`.
