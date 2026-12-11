# Put story writing back the way it was

## What effort level was it before?

There was none. Before Dec 11 the story-writing code sent no effort setting at all, so the AI ran at its normal, full level. The "low effort" setting was added by me on Dec 11 during the model switch, to keep stories fast on the new models. That was the wrong trade.

## What exactly caused the change

Two things changed on Dec 11. Nothing else did; the story instructions have not been edited since September.

1. **The AI model itself.** The maker switched off the old model (Sonnet 4.5) on Nov 30, which is why stories were failing. It was replaced with Sonnet 5.5 and Haiku 5.5.
2. **The "low effort" setting**, added in the same change for both new models.

Measured on your own stories:

| | Before (Oct 18 – Nov 29, 57 scenes) | After (Dec 11, 1 scene) |
|---|---|---|
| Scenes that speak to the child as "you" | 96% | 0% |
| Average scene length | 176 words | 142 words |
| Choice styles | 30+ different kinds | all "standard" |

## One honest limit

A full revert is not possible, because the old model no longer exists and cannot be turned back on. What can be reverted is everything we control: the settings.

## The fix

1. **Remove the "low effort" setting** from story writing on both Sonnet 5.5 and Haiku 5.5, so the request is sent the same way it was before Dec 11.
2. **Story instructions: not touched.** Not one word.
3. Everything else stays: safety rules, limits, Sonnet-to-Haiku switch after 20 stories.

This is on the server only. It reaches the website and every iPhone at once, with no App Store update.

## Checking it worked

- Generate test stories on both models (a first scene and a follow-on scene) and compare with the "Before" column: speaks as "you", different kinds of choices, about 176 words.
- Time each one to make sure scenes still appear quickly, and check the server records for errors or cut-off scenes.
- Report the results to you with the actual story text.

If the stories match the old ones, we are done. If the new model still writes differently with the old settings, that difference comes from the model itself, and I will show you the examples and ask before changing anything else.

## Technical details

- File: `supabase/functions/generate-story/index.ts`, then redeploy `generate-story`.
- In `modelRequestOptions()`, remove `output_config: { effort: "low" }` for both models. The pre-Dec-11 request had no `output_config`, `thinking` or `temperature` fields.
- Keep the Sonnet thinking setting and `HAIKU_THINKING_HEADROOM` as they are; raise the headroom only if test scenes come back cut off.
- `SYSTEM_PROMPT`, `profileBlock` and `stablePrefix` are left unchanged.
