# Pehlook

An AI visual shopping assistant: an Expo app, a Next.js website, and Supabase functions. Plans are in `docs/`; `docs/09-Progress.md` holds the phases, tasks, blockers and decisions.

## Before and after a task

1. Read the task in `docs/09-Progress.md` and the documents it touches.
2. While building, run the checks that cover the change. Before saying something is done, run `pnpm check`, then `pnpm test:e2e`. Report failures as they are.
3. Update `docs/09-Progress.md`. A task is Done only when its "Done when" is true and someone else has checked it.

## Rules

- No raw colours: use `packages/tokens`. No text in the apps: use `packages/shared/i18n`, in English and Hindi.
- `packages/shared/src/checks` has no network, database or other outside code.
- Never put personal data, photos or secrets in logs.
- Screens follow `docs/08-UI-UX-Design.md` exactly.
- `apps/mobile/android` is generated: change `app.json` instead.
- Expo and Next.js are newer than most examples, so check their current docs. Add Expo libraries with `pnpm exec expo install`, so versions match.

## Testing quickly

- **Test screens in Chrome while building** (`pnpm test:e2e`), not on the phone.
- Use the virtual phone (`pnpm android`, with `pnpm dev` open) only for what a phone alone can show: camera, keyboard, permissions, no signal, native libraries.
- Look at a screenshot of every new screen. Tests can't see that something looks wrong.
- Don't run `pnpm check` and `pnpm test:e2e` at the same time: both build the website.
- Pehlook's Supabase uses ports 583xx, and its phone is `emulator-5580`. Other projects run on this Mac: never stop, reset or change theirs.

## End of every phase

When every task of a phase that can be built is written, and before the next phase starts:

1. Run `pnpm check` and `pnpm test:e2e`, and make sure the work is committed. Ask the owner first if they have not said to commit.
2. Run the agents in `.claude/agents/`: `code-reviewer` and `manual-qa` together, then `e2e-tester` when `manual-qa` has finished. Give each the phase number, the commit where the phase began, and whether to use the phone (only if native parts changed).
3. They only report. Check each finding yourself, fix every real one, and add a test for it.
4. Run `pnpm check` and `pnpm test:e2e` again. Send fixes for a Blocker or Major back to the agent that found it for a second look.
5. Save a short result in `docs/reports/phase-<number>.md`: what was found, fixed, and left, and why.
6. Start the next phase only when every test passes and no Blocker or Major is open.

The owner asked for this on 30 December 2026. Do not skip it.
