# Screenwriting workspace

Projects open with a 64px global rail. The rail can expand; project modules sit in one compact navigation bar. The screenplay has a 230px scene navigator, a centered writing canvas, and an optional 280px inspector. Narrow screens open the navigator and inspector in native modal dialogs.

## One document

`ScreenplayDoc` contains the screenplay's stable block IDs, title page, page/draft settings, and optional authoring metadata. Scene notes and assignments reference the original heading block ID. Moving an outline card moves the actual scene block range. Character profiles and relationships live in the same versioned document. Existing project-wide character notes remain available separately.

The API validates the complete document and limits metadata sizes. Autosave and named checkpoints capture the screenplay and its authoring metadata together. Undo/redo covers both. Concurrent edits use the existing version checks and preserved conflict revisions; this is not a real-time shared-cursor editor.

## Pages and writing

`page-layout.ts` provides one layout engine for pagination, editing, history previews, print, plain text, and PDF. Letter and A4 geometry is defined in `geometry.ts`. Dual dialogue reserves both columns' height. Ordinary dialogue crossing pages receives `(MORE)` and character continuation cues.

On-screen pages use Courier Prime at 12pt before display zoom. A paragraph may have editable fragments on multiple pages; each fragment records its source text offsets. Edits are merged into the original block and focus is restored after repagination. Document structure is independent of the visual page fragments.

Enter advances to the next element; Tab and Shift+Tab cycle types. Alt+1–8 select screenplay elements. Ctrl/Cmd+S saves, Z/Shift+Z undo and redo, F/H open find and replace, and Ctrl/Cmd+Enter inserts a page break. The editor includes a shortcuts reference.

## Authoring and production

- Scene search and location, character, setting, and time filters; scene reordering, duplication, deletion, merging, splitting, and source navigation.
- Outline board with editable acts and sequences, story beats, plot points, character arcs, notes, scene colors/progress, and a timeline.
- Character profiles, named action appearances, dialogue cue counts, scene navigation, and an editable relationship map.
- Elements view uses the existing production breakdown records and permissions. Suggestions require explicit acceptance. Dismissing suggestions affects the current review session and can be reversed with **Review dismissed suggestions**.
- Draft status, name, revision-color badge, named checkpoints, scene numbering, and authorized whole-script locking. Revision color is draft metadata; it does not implement locked-page revision sheets or per-page color passes.

## Typewriter sound

The speaker toggle in the screenplay toolbar (also available in **Screenplay options**) enables soft mechanical typing sounds. It starts off and remembers the writer's choice in browser storage, independently of the screenplay. Letters, space, deletion, and carriage return have distinct sounds. Only editing the screenplay paper plays audio; search, settings, character profiles, navigation, shortcuts, paste, and read-only views stay quiet.

Web Audio synthesizes the sound locally without audio downloads or microphone access. Audio starts after a user gesture, deduplicates hardware keyboard/input events, supports mobile input and composed-text commits, and suspends immediately when switched off. Leaving the editor closes its audio context. The mouse toggle preserves the writer's caret.

## Export

Fountain, FDX, and plain-text downloads are generated from the current working document, including during a failed network save. PDF and server print previews use a saved draft. Writing notes, profiles, relationships, and structure-board metadata are excluded from screenplay exports. FDX supports the General element; Fountain has no distinct General element, so its text exports as action.

PDF retains the existing standard Courier font implementation and its Windows-1252 character limitation. Complex-script Unicode font embedding is outside this change. Ordinary and dual-dialogue continuations repeat the appropriate character cues across pages.

## Verification

Run `pnpm test:unit` in `backend` for document tests without a database. The integration suite still uses a dedicated database ending in `_test`; set `TEST_DATABASE_URL` to the local StudioFrame Postgres instance. The frontend supports `pnpm typecheck`, `pnpm lint`, `pnpm test`, and `pnpm build`.
