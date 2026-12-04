# Object grouping and locking

Implemented December 3, 2026 with the existing stack. No packages, database
migrations, credentials or permission grants were added. Deployed December 3 to
https://cocanvas-chi.vercel.app; see docs/deployment.md for rollout checks.

## Interaction and policy

- Shift-click / Shift+Enter or drag a selection rectangle to select objects.
  Selecting any grouped member selects its whole group. Group merges the complete
  selected groups into one flat group; Ungroup removes their membership. Nested
  groups are not supported. Groups contain 2–1,000 objects and can include
  connectors. Membership is an opaque UUID on each object, not a reference to a
  separate canvas object, so deletion cannot leave a dangling group object.
- Dragging translates all members by the same amount. Attached connectors resolve
  from their targets; free endpoints translate with the selected connector.
  Ungroup before resizing or rotating individual members. No group scaling or
  group rotation control is provided in this version. Text/style changes to an
  unlocked individual member remain valid domain operations, but the group
  inspector presents group actions until it is ungrouped.
- Copying any member copies the complete group. Pasting creates fresh object and
  group IDs and unlocked copies. Original objects are untouched. Deleting a
  member deletes its complete group and affected attachments, as one operation.
- Lock/Unlock applies to the full selected groups. Any authorized editor can
  unlock; viewers cannot lock, unlock or edit. If any member is locked, the
  entire group is treated as locked, including partially locked imported data.
  Locking is an editing safeguard, not a separate authorization tier.
- Locked objects cannot be moved, resized, rotated, restyled, regrouped, edited,
  highlighted or deleted. Unlocking is a separate operation: combining an unlock
  with an edit is rejected. Pure lock metadata changes, including undoing a lock,
  are allowed for editors. Comments, votes, reading and copying remain available
  subject to their existing permissions.
- A standalone locked connector still follows unlocked attachment targets; its
  own fields are protected. Deleting a target that would delete a locked
  connector is rejected until that connector is unlocked. New AI content may
  be inserted alongside locked source notes; existing locked content is protected
  by the same canonical mutation guard as other edits.

Controls use native keyboard-operable buttons. Selected group members have dashed
outlines, group/lock badges and inspector feedback. The lock editor controls sit
outside disabled content fields so editors can unlock without enabling any viewer
permissions. Old documents omit the optional metadata and remain ungrouped/unlocked.

## Authoritative checks and concurrency

Effect operations validate grouping, metadata and lock transitions. The shared
projector validates a complete candidate against the current board before writing
any Yjs update. It rejects partial group deletion, partial regrouping and partial
group movement, and removes singleton memberships after stale grouping of a
deleted member. Normal editing, highlighted ranges, copy/paste and full-document
HTTP imports pass the same guard. HTTP rule violations return a conflict response.
Existing board authorization still determines whether a caller can edit at all.

The distributed server reloads current state before each CAS attempt and validates
the undo/redo candidate too. If another editor locked content after an older edit,
undo cannot override that lock. Rejected edits return authoritative state and clear
unsent optimistic commands with an explanation. If undo itself was blocked, that
connection reloads the saved document and resets its undo history; durable content
and teammates' changes remain intact. A later successful action clears the warning.
The legacy in-memory adapter validates undo before saving and closes the room on
invalid operations, forcing a reload from durable state.

Metadata uses the existing independent Yjs map fields and binary persistence.
Scoped undo preserves newer teammate regrouping. JSON exports and clipboard
payloads preserve groups; imported missing optional fields clear old map keys when
the operation is allowed. Restart local sync services and reload older clients
when updating/deploying the schema and protocol together.

## Verification

- 265 tests pass, including old-board compatibility; complete-group movement,
  attachment resolution and deletion; fresh unlocked grouped copies; edit,
  highlight and combined-unlock bypass rejection; resize rules; binary metadata;
  stale deletion/grouping cleanup and scoped undo after teammate regrouping.
- Independent distributed connections verified shared group/lock state, reopening
  from binary storage, full-group deletion/undo, viewer-forged unlock rejection,
  and undo/edit attempts against a newer remote lock without durable corruption.
  These tests use the existing simulated authorization/store, not production users.
- A synthetic local browser verified keyboard grouping, full-group drag, locked
  drag/delete denial, lock undo/redo, grouped clipboard copies, ungroup/unlock,
  reload restoration and viewer controls. No real accounts or production boards
  were created or changed for this ticket.
- Type checking, the production build and whitespace checks pass. No hosted
  multi-account or deployment result is claimed.
