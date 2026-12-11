# Bring back "you" storytelling on Sonnet 5.5

## What I checked

- **The model is Sonnet 5.5.** Every story request records the model name the AI company sends back. For the last two signed-in stories (02:52 and 03:05 UTC today) it reads `claude-sonnet-5-5`. Guest/demo stories read `claude-haiku-5-5`, as intended.
- **No effort setting is being sent.** Same as before Dec 11.
- **The latest story is still third person.** "The Case of the Missing Colors": "A gasped… A knelt down…", and all three choices are labelled "standard".

## Why it happens

The story instructions contain these lines, unchanged since September:

- "Refer to the protagonist by this name in the narrative and choices."
- "Introduce [name] as the protagonist."
- An example where all three choices are labelled "standard".

Nothing says to write as "you". The retired model wrote "Jackson, you're in the middle of cadet training…" on its own and invented its own choice styles (creative, social, detective, clever, daring…). Sonnet 5.5 does exactly what the words say: it uses the name and copies the example.

The old model cannot be brought back, and there is no setting that changes this. The only fix is to state in the instructions what the old model was doing unprompted.

## The change (wording only, three places)

Everything else in the instructions stays word for word: safety rules, modes, age and reading-level tuning, length, format.

1. **Hero name line** — replace "Refer to the protagonist by this name in the narrative and choices" with:
   "The reader IS this hero. Write the narrative in second person: use 'you' and 'your' for everything the hero does, sees and feels. Use the name only when speaking to the hero (for example '[name], you're…') or when another character says it. Never describe the hero as he, she, they, or by name in third person."
2. **Opening-scene line** — replace "Introduce [name] as the protagonist" with "Put the reader straight into the action as the hero, addressed as 'you'."
3. **Choice styles** — in the example, replace the three "standard" labels with three different ones (clever, daring, kind) and add one line: "Give each choice a different one-word style that fits it (such as creative, clever, daring, kind, funny, detective, social). Use 'standard' only when nothing else fits. Keep 'secret' for ability choices."

Not changing: models, token limits, effort (none), anything in the app itself. No App Store update is needed; it goes live for the website and every iPhone at once.

## Testing before I call it done

1. Publish the story writer, then generate several brand-new opening scenes plus follow-on scenes through the demo path (Haiku 5.5) and check: narrated as "you", three different choice styles, valid format, safety unchanged.
2. Sonnet 5.5 only runs for signed-in accounts, which I cannot sign into. I will ask you to start one new story, then read it straight from the database and report the "you" count, choice styles and word count against the old numbers (96% of scenes used "you", average 176 words).
3. Scene length is currently about 125–140 words versus 176 before. I will measure it after this change and report it; I will not touch the length wording unless you ask.

## Technical details

- File: `supabase/functions/generate-story/index.ts` only.
  - `profileBlock` "PROTAGONIST NAME" line (~line 970).
  - `stablePrefix` minimal example and "SCENE REQUIREMENTS" first bullet (~lines 988–992).
  - `dynamicTail` "THIS SCENE" opening instruction (~line 1007).
- `SYSTEM_PROMPT`, `modelRequestOptions()`, `upstreamMaxTokens()` and model constants untouched.
- Client `Choice.type` is a loose label; stories before Nov 30 already stored 30+ different values, so no app change is needed.
- Deploy `generate-story`, check its logs for parse failures or retries.
- Update project memory to record that stories are narrated in second person.
