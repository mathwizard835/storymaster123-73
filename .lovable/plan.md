# Why the stories got worse, and how to restore them

## What happened (confirmed)

The story instructions were not changed. The last edit to them before this week was in September. The only thing that changed on Dec 11 was the AI model and one speed setting.

Two things caused the drop:

1. **The old model was filling gaps in our instructions. The new one follows them literally.**
   - Our instructions never say "write as *you*". They say "refer to the protagonist by this name" and, more vaguely, "address them directly". The old model chose "Jackson, you sprint...". The new model does what the first line says and writes "D skids to a stop".
   - Our instructions never list choice styles. The only example we give shows all three choices labelled "standard". The old model invented its own labels (creative, social, detective, clever, daring...). The new one copies the example.
2. **The model switch added a "low effort" speed setting** for both Sonnet 5.5 and Haiku 5.5. It was added to keep stories fast, and it makes the writing shorter and plainer.

Numbers from your own stories:

| | Before (Oct 18 – Nov 29, 18 stories, 57 scenes) | After (Dec 11, 1 story, 1 scene) |
|---|---|---|
| Scenes that speak to the child as "you" | 96% | 0% |
| Times "you/your" appears per scene | about 7 | 0 |
| Average scene length | 176 words | 142 words |
| Choice styles | 30+ different labels, only about 1 in 9 "standard" | all "standard" |

The "after" column is only one scene so far, so it shows the direction, not a precise measure.

Also confirmed: no story was saved between Nov 29 and Dec 11, which matches the old model being switched off on Nov 30.

## The fix

All of it is on the server, so it reaches the website and every iPhone immediately. No App Store update.

1. **Write as "you", always.** Add a clear rule: every scene speaks to the child directly ("Jackson, you..."), never "he/she/they" or the name alone as a spectator. Reword the "refer to the protagonist by this name" line so the two no longer conflict.
2. **Bring back real choices.** Require the three choices to be three different kinds of decision (for example brave, clever, kind, funny, sneaky), each with its own consequence, never three ways of doing the same thing. Replace the all-"standard" example with one that shows three different styles.
3. **Remove the "low effort" setting for story writing** on both models, so they write at full quality. Quizzes keep their current setting.
4. **Set a minimum scene length** so scenes stop coming out short (target 170–215 words; the 215 maximum stays).

Unchanged: safety rules, age and reading-level rules, story limits, Sonnet-to-Haiku switch after 20 stories.

## Checking it worked

- Generate test stories on both Sonnet 5.5 and Haiku 5.5 (first scene and a continuation scene) and compare against the "before" column: speaks as "you", three different choice styles, 170+ words.
- Time each one. If removing "low effort" makes scenes noticeably slower to appear, step down to a middle setting and re-test rather than going back to low.
- Check the server records for errors or cut-off scenes.
- You then start one real story in the app and confirm it feels right.

## Technical details

- File: `supabase/functions/generate-story/index.ts` only, then redeploy `generate-story`.
- `modelRequestOptions()`: drop `output_config: { effort: "low" }` for story calls; keep the quiz call as is. Keep `HAIKU_THINKING_HEADROOM`, raising it if test scenes truncate.
- `SYSTEM_PROMPT` VOICE section: add second-person rule.
- `profileBlock` PROTAGONIST NAME line and `stablePrefix` SCENE REQUIREMENTS: second-person wording, distinct choice archetypes, minimum word count; update the minimal JSON example's `type` values.
- Before editing, check how the app reads a choice's `type` so the suggested labels fit what it already handles (30+ free-form labels are already in saved stories).
- Save the "you" narration and distinct-choices rules to project memory under story generation logic.
