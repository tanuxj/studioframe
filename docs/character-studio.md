# Character Studio

Open a screenplay and select **Characters**. The studio has a collapsible 240px cast navigator, a full-width profile, five contextual tabs, and an optional 280px summary. On tablets and phones, navigation and the summary open in modal drawers. The screenplay formatting toolbar is hidden while developing characters.

## Profiles and identities

Existing name-keyed screenplay profiles and relationships remain compatible. Legacy characters receive deterministic IDs from their first dialogue block or profile name; the first edit persists that ID. New characters get a UUID. Renaming preserves the ID, updates dialogue cues, named action references and both endpoints of relationships. The original project-note key remains available after a rename.

Overview covers description, age, role, pronouns, occupation and optional identity details. Development groups background, personality, motivation and arc prompts into expandable sections. The arc timeline reflects the same profile fields. Every field is optional. The existing versioned screenplay autosave and undo system saves profiles, appearance reviews, custom cast order and relationships together.

Duplication creates an independent ID and excludes scene reviews and private notes. Confirmed deletion hides the profile and removes its relationships without changing screenplay blocks. Removed profiles can be restored from the navigator; their previous profile information and identity are retained. Shared project notes and private notebooks are retained separately.

## Relationships and appearances

Relationships remain single records referenced from both profiles. The studio prevents creating a second relationship for the same character pair. Existing relationship labels are preserved. Type, description, emotional dynamics, conflict and progression are editable. The relationship map shows the selected character and up to ten connections; the complete relationship list remains below it.

Appearance tracking reads screenplay cues and whole-name action matches. Speech, off-screen/voice-over dialogue and uncertain action mentions are distinguished. Writers can mark an action mention as physically present, mentioned only, or excluded. Dialogue remains connected even if a prior action-only review excluded that scene. Appearance counts and first/last scenes are derived; clicking a scene opens its source in the screenplay. Detection does not infer physical presence from prose with certainty.

## Private and shared notes

Migration `0025_private_character_notes.ts` adds a separate notebook table. Records are scoped by organization, screenplay, authenticated user and stable character ID. The API derives the user from the session and never accepts a user ID from the request body. Other writers cannot read these notes. Personal notes do not enter screenplay content, exports, revisions or the shared project-note API.

The notebook has free writing, research, ideas, observations and alternative directions. A controller mounted in the screenplay editor keeps unsaved entries across tab and character switches. Saves debounce, serialize updates, advance versions and retry network failures. Conflicts preserve the local text and require review instead of overwriting a newer saved version. Pending work triggers a navigation-away warning on browser unload and a best-effort final save. A failed save is not an offline notebook that survives closing the browser.

Shared project notes are accessible in **Character actions → Shared project notes** with the existing explicit save action. They remain labeled as shared across the project and are never presented as personal notes.

## References and assistance

Optional JPG, PNG or WebP references use the existing authenticated media upload and download service, with a 5 MB client limit. Profiles store the asset ID; screenplay exports omit references. Removing a reference detaches it from the profile without deleting the shared media asset.

Browser uploads require storage CORS to allow the configured app origin. The local storage configuration allows `http://localhost:3000`; a preview on a different port needs its own allowed origin.

Contextual writing prompts use the current profile and connections. They are labeled as prompts and never apply edits. An AI generation provider is not configured or introduced by this change.

## Verification

Character data tests cover legacy compatibility, stable-ID rename, safe deletion/restoration, duplication, reviewed participation, schema validation and metadata round trips. Database integration tests verify private-note isolation from other writers and shared notes, concurrency, membership and validation. Frontend tests exercise edits during an in-flight save, multiple character notebooks, retries and conflict preservation. Browser checks cover the five tabs, creation, profile and arc edits, synchronized relationships, appearance review, source navigation, rename, duplication/deletion, search, sorting, summary and responsive drawers.
