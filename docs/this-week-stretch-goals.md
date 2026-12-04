# This Week stretch goals — November 30, 2026

Implemented all four tickets using existing React/Next.js, Effect, Zod, Konva,
Supabase and Yjs dependencies. No new package was installed. These changes were
deployed December 3 to https://cocanvas-chi.vercel.app. The additive personal-appearance migration is applied to the
existing Supabase project.

## Personal appearance

Expand Appearance in the right inspector. Choose Light, Dark or System, select a
canvas background color, or Reset background. System follows live OS changes.
Shared content, revisions and collaborators' views remain independent.

For saved boards, the server loads the signed-in user's private user_appearance
row before rendering. RLS permits only that user's select/insert/update. The API
uses the session identity, rejects additional fields, bounds request bytes and
checks mutation origin. System CSS applies before hydration, including background
and free-text contrast. Demo preferences use validated local storage; failure
falls back to System. Failed remote saves report that persistence failed while
keeping the appearance usable for the visit. Workspace surfaces, dialogs, inputs,
toolbars, selection/focus and navigation use theme tokens. Rendering adapts text
and connector contrast without changing stored colors.

## More labeled shapes

Select Shape (S), choose Rectangle, Ellipse, Circle, Triangle, Rhombus (diamond)
or Pentagon, then click the canvas or use the keyboard-accessible Add button.
Change an existing shape using Shape type in the inspector. Labels use Content;
move, resize, rotation, styling, copy/paste, deletion and undo use the normal flow.
Circles remain circular within their bounds. Polygon/ellipse clip paths provide
geometry-specific pointer hits, with bounding selection outlines and resize handles.
Connector attachments project onto the outline, then follow its rotation.

Labels occupy conservative inscribed rectangles and shrink as needed to 8px.
Very long labels may still exceed the space; resize the shape or read/edit the
complete text in Content. Old shapes retain rectangle defaults. New shapes
round-trip through binary Yjs without migrating existing content.

## Canvas minimap

The upper-right overview shows content and the current viewport. Click/drag to
navigate, use arrows while focused to pan, or Home / Fit content to fit. Show/hide
is keyboard accessible and resets to visible on a new visit; visibility is not
stored. Viewers can navigate. Navigation creates no shared edit or undo entry.

Bounds include rotated/resized objects and connector endpoints. Empty boards have
an 800×600 default extent. Fit respects the existing 25–200% zoom limits; very
large boards report the minimum zoom and remain navigable through the overview.
Up to 500 objects get simplified rectangles; larger boards use at most 1,536
occupied cells. Dragging freezes the mapping until release to prevent drift as
the viewport expands its bounds. Resize and remote content refresh the overview.

A local 30-run layout benchmark with 10,000 objects measured median 3.27ms and
95th percentile 6.62ms, using 132 cells for that fixture. This measures computation,
not whole-app rendering or a universal frame-rate guarantee.

## Notebook-style highlighting

Select text in Content with the mouse or Shift+Arrow, then choose yellow, green,
blue or pink, or Clear to remove highlighting from that selection. Notes, free
text and labeled shapes share escaped HTML text/span rendering above Konva
geometry. Only selected characters receive color. Enter finishes editing;
Shift+Enter inserts a newline. Viewer editing controls are disabled.

Each object supports 12 ranges. Immutable source-text anchors and UTF-16 bounds
allow deterministic rebasing across insertions/deletions/replacements and uniquely
identifiable quotes across disjoint edits. Invalid ranges and emoji-splitting
boundaries are rejected. Fully deleted ranges are hidden; empty/stale selections
give feedback. Applying color replaces overlap locally; clearing splits remaining
portions. Concurrent overlapping ranges have deterministic priority by highlight
ID. Old plain text needs no migration. Anchors retain prior source text and are
included in JSON exports; this is not a secure text-erasure feature.

Commands address independent highlight IDs stored in separate Yjs map entries.
Capacity replacement deletes an old entry before adding a new one. Undo preserves
teammates' ranges and unrelated text/geometry edits. Binary state, JSON exports and
copied objects preserve ranges. Restart local collaboration services after the
schema/protocol update, and reload old clients when deploying these features.

## Verification and cleanup

- Unit/domain checks cover geometry, resize/style/delete, attachments, old defaults,
  bounds, large-board simplification, contrast, overlap/removal, Unicode, text
  rebasing, capacity replacement, independent undo and binary/JSON restoration.
- Synthetic browser checks covered personal background/reset/reload, independent
  theme contexts, new labeled shapes, keyboard highlighting on notes/text/shapes,
  escaped markup, rotation, overview keyboard/show-hide/viewport, mobile sizing,
  save/reload and viewer navigation.
- With explicit user approval, two temporary real Supabase accounts verified
  separate persisted themes, RLS privacy and forged-preference denial, editor
  sharing of all four highlighted shapes, undo retaining teammate highlights,
  binary-backed reopening, reconnection, and viewer UI/server denial of a forged
  highlight command. Appearance and navigation left board revisions unchanged.
- Test boards and both approved temporary accounts were deleted; cascading test
  preferences/memberships and the private credentials file were removed. Existing
  accounts/boards were not altered by cleanup.
- Security review introduced no new warnings. Existing password-protection and
  informational private quota-table notices belong to earlier configuration.

The reusable real-browser check is tests/integration/stretch-goals-browser.mjs.
It is opt-in and accepts only local app/socket URLs and dedicated cocanvas-stretch
fixture accounts; it deletes only its own created board. Supply
COCANVAS_TEST_FIXTURES, COCANVAS_STRETCH_TEST_URL, COCANVAS_STRETCH_SYNC_URL and
PLAYWRIGHT_BROWSERS_PATH as needed. Account provisioning/cleanup are separate
explicit actions. The verified run used ports 3011/1239 with real Supabase auth
and storage, rather than the deployed public UI.
