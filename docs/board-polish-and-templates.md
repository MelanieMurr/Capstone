# Board templates and canvas polish

Implemented and verified locally on December 4, 2026. These frontend changes have not been redeployed.

## Templates

The dashboard offers keyboard-accessible radio choices with layout previews: Blank board, Mind map, Retrospective, and Project planner. Creating a board opens it immediately.

`src/lib/board/templates.ts` defines layouts using the existing version-1 board format. Instantiation reuses the validated clipboard/domain operations to assign fresh object IDs and remap attached connectors. Each instance is independent; templates contain no memberships, comments, approval records, credentials, or copied author identities. The existing database trigger assigns new note authorship to the creating user.

The server validates the requested template ID and title, generates the board ID, constructs the Yjs document, and encodes its initial binary state. `create_board_from_template` inserts the board and its matching document in a single PostgreSQL transaction. Its security-invoker permissions preserve existing ownership/RLS rules. Migration `20261204182058_board_templates.sql` was applied to the connected Supabase project. Existing creation RPC and boards remain compatible.

## Geometry

The owner's December 3 request supersedes the older ticket's Position & Size wording: all six fields are under a collapsed-by-default **Edit Object** disclosure. X/Y display at most one decimal; width/height display at most two. Unchanged focus/blur, opening/closing, and re-rendering do not save rounded values. Enter or blur commits an actual edit, Escape abandons the draft, stale drafts are rejected, and dimension validation prevents nonpositive/out-of-range sizes. Viewer and locked-object inputs stay disabled; disclosure state is personal UI state. Connectors do not expose misleading bounding-box controls.

## Sticky-note editing and layering

Select an unlocked note and choose Edit text, or double-click it to type inside the note. Its nearby toolbar offers size, bold, alignment, ink color, and existing range highlighting. Select text with the pointer or Shift+Arrow before applying a highlight. Enter finishes editing; Shift+Enter adds a line. Text changes and styles use the existing validated Effect edit pipeline, sharing, undo, and binary persistence. Optional styling fields preserve legacy note defaults.

Previously Konva rendered all backgrounds below a separate layer containing every text label. Now each nonconnector DOM object owns its own surface (HTML/SVG/emoji) and text in a single isolated stacking context. Their shared position, rotation, scale, and z-order prevent other notes, shapes, or stickers from separating a label from its surface. Konva continues rendering connectors underneath the objects. Shape hit regions retain their actual outline.

The grid's background offset follows the viewport translation and its spacing scales with zoom. Navigation still changes only personal viewport state.

## Cursor motion

Before this change, received cursor snapshots moved the DOM pointer directly to their latest position. The distributed server polls presence once per second and bounds cursor writes to one per 250 ms. Two independent authenticated browser contexts measured a median presence interval of **988 ms**. These server intervals and write rates were not changed.

Remote pointers now ease from their last rendered board coordinate to the latest received coordinate over a bounded **120 ms**. A new target replaces the old animation; motion never predicts indefinitely. Gaps over three seconds, teleports over 1,500 board units, and reduced-motion preferences snap immediately. Viewport pan/zoom is applied separately, immediately, without animating the local viewport. Removing a peer unmounts its animation and cancels its animation frame. Existing ordered WebSocket delivery and serial server polling prevent a backlog of out-of-order snapshots; existing reconnect/access/expiry handling removes absent peers.

A 1.9-second measurement with two signed-in users sampled 109 display frames and observed **nine distinct intermediate pointer positions**, rather than a single instantaneous jump. Each target schedules animation only until its 120 ms deadline; no document revisions or additional database writes are created by animation.

## Verification

- TypeScript check and production build passed; **277 tests across 38 files passed**.
- All four templates create independent IDs, retain connector references, and round-trip binary Yjs state. Mutating an instance does not mutate its template.
- Two approved temporary Supabase accounts signed in through separate browser contexts. Dashboard gallery creation opened the resulting board immediately. A private template board returned 404 to the other account before sharing; editor sharing enabled live inline edits. Both clients received the shared text, and reload restored it through binary Yjs state.
- A deliberately invalid note UUID caused the document insert trigger to fail after board insertion. The whole RPC rolled back; lookup confirmed no partial board remained.
- Chromium checks passed for inline typing, Shift+Enter, Enter, selection highlighting, bold/alignment, grid pan/zoom, and surface/text nesting. Separate cursor checks passed for reduced-motion snapping, bounded settling, viewport placement, and unmount removal. Unit checks cover interrupted targets, long gaps, teleports, stale geometry drafts, unchanged precision, dimension validation, and removal of optional note styles when restoring an older checkpoint.
- Supabase function privilege checks confirmed anonymous execution is denied, authenticated execution is allowed, and the function does not bypass RLS. Security advisor results showed no new findings.
- Test sessions were signed out, the two temporary accounts and their test boards were deleted, and the database reported zero remaining test accounts/boards. Private generated credentials were deleted. Temporary browser-test routes were removed before the production build.

No new dependencies were installed. No Git commit, push, or production redeployment was performed.

## Ink and shape-text follow-up — December 4, 2026

The owner's follow-up clarified that shapes are note-like objects and should have the same direct text editing and context toolbar. All six shape types now support double-click/Edit text, Enter/Shift+Enter, font size, bold, alignment, ink, and selection highlighting. Shape editors use the same inset text boxes as their labels; while typing, the shape's selection hit surface is removed so it cannot intercept the textarea. The editor receives pointer input inside the shape. Locked, grouped-selection, and viewer restrictions remain in place.

Chosen ink was previously passed through the automatic contrast helper, which could replace it with black or white. Sticky-note and shape text now honor the exact saved ink, in both the textarea and displayed label, including highlighted ranges. Automatic contrast remains the fallback for old sticky notes with no chosen ink. The color picker shows the actual displayed ink. Explicit low-contrast colors are honored as chosen.

Shapes gain optional fontWeight/textAlign fields without changing schema version 1. Existing Yjs object properties, validation, undo, and binary persistence carry the styles; no migration or package is required. The shared label/editor geometry and ink helpers are in src/lib/board/note-text.ts.

Verification: **305 tests across 43 files** passed. New checks cover exact ink, legacy automatic contrast, each shape's inset text bounds, styles, and binary round-trip. Chromium verified notes and all six shapes, actual textarea clicks, Enter/newlines, font/bold/alignment, highlighted ink, saved styles, and lock/unlock behavior. The temporary test route was removed before building. The final TypeScript check and production build passed. No deployment, commit, or push was performed for this follow-up.
