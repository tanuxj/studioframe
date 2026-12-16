# Short-form writing workspace

Open a project’s **Short-form** module and select a script. The editor uses the existing `ShortDoc` metadata and beat records, with no schema or API changes.

The document header groups history, comments/tasks, named versions, platform copying, locking, and exports. Creator one-pagers, production sheets and CSV are available in **Export**. Every export and platform copy waits for the current working draft to save. A failed save keeps the draft in the editor and blocks copying/exporting stale content.

The overview shows total and target duration, spoken word count, hook/beat/CTA timing, remaining time and over-target feedback. The existing timing estimates and review advice are preserved. Planned durations override the word-based estimates; clearing a duration returns that scene to estimation. Duration fields accept seconds or `m:ss`, with the existing limits of ten minutes per scene and sixty minutes for the target.

Platform, aspect ratio and target length stay visible. **Advanced settings** contains creator, product/brand, music and disclosure information. **Post details** contains caption, hashtags and posting notes. Both sections start collapsed, show a content indicator when populated, and save directly into the existing metadata.

Scenes retain their stable beat IDs and all four text fields. Spoken dialogue is the primary writing surface; visual direction is secondary. On-screen text and production notes use expandable controls with previews when populated. Writing areas resize with text, available width and disclosure visibility.

Scene menus provide add below, duplicate, move up/down and confirmed deletion. Drag handles reorder the same beat records. Inline and bottom add actions focus the new scene without jumping to the start of the script. Duplicates receive a new ID and preserve all text/timing fields; comments and tasks remain attached to their original source IDs. The existing 200-scene limit and final-scene replacement behavior are preserved.

Keyboard shortcuts work while editing a scene:

- Ctrl/Cmd+S: save draft.
- Ctrl/Cmd+Shift+S: save a named version.
- Ctrl/Cmd+Enter: add a scene below.
- Ctrl/Cmd+Shift+D: duplicate the scene.
- Alt+Up/Down: move the scene.
- Alt+1/2/3: set Hook, Beat or Call to action.

History, comment/task permissions, archived/read-only states and locking use the existing integrations. Restoring a version refreshes timing inputs and the full saved metadata. Platform copying retains the backend’s existing behavior: spoken lines, on-screen text, production notes and creator/production metadata come across; visual directions, planned scene timing and post details reset for the new platform. The copy dialog explains this before submission.

The shared whole-document save controller now queues named saves and flush requests behind an in-flight autosave. Locking stops if the draft cannot be saved. Offline retries and optimistic concurrency remain in place; browser unload still warns about unsaved changes. This is not durable offline storage after closing the browser.

Verification covers queued versions, failed-save protection, stable-ID scene operations, all editable fields, duration estimates/overrides, save/reload, history restore, anchored comments/tasks, lock/unlock, current-draft exports, platform copy, and desktop/tablet/phone widths. Print views retain their existing shared styles.
