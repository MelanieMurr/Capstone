# CoCanvas's server-side OpenAI assistant

November 30, 2026: the project owner authorized the billed OpenAI API provider.
This supersedes the earlier local-only production AI scope. The default provider
is CoCanvas AI. Users sign in to CoCanvas and need editor access to a saved board;
they do not need OpenAI accounts or ChatGPT subscriptions.

## Configuration

Only the Next.js server receives `OPENAI_API_KEY`, `OPENAI_MODEL` (currently
`gpt-5.4-mini`) and `OPENAI_AI_ENABLED=true`. They are configured locally and in
Vercel's production environment. Never prefix these with NEXT_PUBLIC_, print the
key, commit it, or upload local ChatGPT tokens. The production domain remains
https://cocanvas-chi.vercel.app. Preview environments have no API credentials from
this rollout. Local subscription and CLI providers retain their local-only guards.
No new libraries were installed.

The preset Board tools use the existing OpenAI SDK and Responses API, an explicit official API endpoint,
`store:false`, strict JSON output, no tools, no retries, an 80-second timeout and
4,000 maximum output tokens. All output is validated against the response schema
and the exact submitted note IDs. Refusal, incomplete output and invalid references
produce an error and no board changes. Provider exception bodies are not sent to
the browser. `store:false` does not promise zero retention under OpenAI's policies.

## Request boundary and usage limits

The board AI route authenticates the session, verifies editor access, checks the
request origin, reads at most 60,000 bytes, and compares every selected note's text
to the saved shared document before reserving quota or invoking OpenAI. Only the
selected note IDs/text are sent; collaboration credentials and unrelated objects
are not included. The long provider/quota explanation was removed from the interface at the owner's request on December 4. Limits are still enforced, with feedback when a request is blocked. Board-tool results remain
previews until users confirm insertion, using the existing stale-source safeguards.

A request allows 1–20 unique sticky notes, at most 2,000 characters each and 12,000
characters combined. Model selection is server-controlled, not taken from client
input. Shared database limits are 4 requests per user per minute, 20 per user per
UTC day, 10 globally per minute and 100 globally per UTC day. Minute windows are
fixed UTC minute buckets. These are request/token controls, not a dollar budget.
Reservations count even if OpenAI fails; no automatic retries or billing fallback
are attempted. Apply `20261130174217_api_ai_request_limits.sql` before enabling AI.

Quota tables are private, have RLS enabled and grant clients no table access.
A private security-definer function has an empty search path, checks `auth.uid()`
and editor permission and atomically reserves global/user counters in a consistent
lock order. The public RPC is security invoker and denied to anonymous clients.
Calling the quota RPC directly can only consume quota, never reset counters or
invoke the paid provider. No note text is stored in the quota tables.

To disable paid generation, set OPENAI_AI_ENABLED=false and redeploy. Keep the key
server-side. Provider credit/rate failures produce a user-facing error. Manage
account/project billing controls separately in OpenAI; this rollout does not
change auto-recharge, payment methods or billing budgets.

## Verification

- Unit/route tests cover saved-board authorization, origin/input rejection, quota
  failure without inference, model/output limits, invalid references, disabled
  configuration and sanitized provider failures.
- The SQL integration test checks concurrent reservations, per-user/global caps,
  UTC day resets, viewer denial and anonymous/table-access restrictions against
  a disposable local PostgreSQL instance with simulated authentication.
- Three live API smoke requests use synthetic notes for summary, categorization
  and action items. These consume a small amount of the owner's API credits.
- After promotion, the owner's signed-in browser selected two existing activity
  notes and successfully received a validated summary preview through the hosted
  route. The preview was left open without inserting content or changing the board.
- All 237 unit/route/protocol tests and the production build passed. Signed-out
  public AI requests return 401. The deployment is
  `dpl_5mwr9g1VwwRP8EGGrbdQ8NpMUPcB`.

The SQL suite is `COCANVAS_AI_TEST_SOCKET=/private/tmp/cocanvas-api-quota-test
node --test tests/integration/ai-quotas.test.ts` after preparing an isolated test
cluster with `tests/fixtures/ai-quota-auth-bootstrap.sql` and applying the migration.
Its access-check fixture is a test double;
board authorization is also covered separately by route tests.

Official references:
- https://developers.openai.com/api/docs/guides/structured-outputs
- https://developers.openai.com/api/docs/models/gpt-5.4-mini


## Conversational Assistant — December 4, 2026

Assistant now defaults to **Chat**. Users can ask general questions without choosing an operation or selecting notes, continue the conversation, start a new chat, stop an in-flight reply, and copy responses. Enter sends; Shift+Enter adds a line. The existing three operations and local provider choices remain under **Board tools**. The requested long OpenAI/usage blurb is removed.

The conversation stays in React memory for the current board view. Switching to Design, Voting, or Board tools retains it. Reloading or leaving the board clears it. It is not written to Yjs, browser storage, or a shared chat table. Other collaborators receive only replies a user explicitly adds to the board.

`POST /api/boards/[id]/ai/chat` uses the existing saved-board authentication, editor access check, origin validation, server-only API configuration, and shared quota reservation. It accepts only alternating user/assistant text roles. The model and system instructions are server-controlled. The route checks a 160,000-byte body limit, at most 25 messages and 32,000 transcript characters; individual user messages are limited to 4,000 characters. The client sends up to 12 recent complete exchanges, removing oldest complete exchanges when needed to fit the character budget. Visible conversation text is replayed; provider reasoning state is not persisted or replayed.

Optional note IDs are resolved from the authorized saved board. No client-supplied note text, foreign note, deleted note, or non-note object becomes trusted context. Selection limits remain 20 notes, 2,000 characters per note, and 12,000 characters combined. Notes are identified as untrusted reference material in the prompt. Chat works without note context.

Chat uses the existing configured model and Responses API with `store:false`, no tools, no automatic retries, an 80-second timeout, and at most 2,400 output tokens. Replies must be complete, nonempty text of at most 10,000 characters. It can explain, brainstorm, draft, and help plan; it has no browsing, file-access, or autonomous board-editing tools. The interface safely renders a Markdown subset without interpreting provider HTML.

**Add to board** is an explicit, separate action. The reply becomes a new standalone text object through the existing Effect validation, editing/lock rules, live collaboration, undo, and binary Yjs persistence pipeline. Existing objects are not rewritten. The viewport moves to the added object. Reading, chatting, copying, selecting context, and switching tabs do not edit shared board content.

The same per-user/global usage counters cover chat and Board tools. Removing their explanatory paragraph did not disable budget controls, require a new key, change model, or introduce subscription authentication. No schema migration or additional package is needed.

Verification: a live API test sent two short synthetic messages and confirmed the follow-up recalled the pretend project name. No user board data was used. Chromium checks cover the default Chat view, multiline entry, Enter, Markdown, optional context IDs, three-message follow-up history, retaining chat across tabs, explicit insertion, rate-limit feedback, restoring the draft after Stop, and New chat. Route/provider tests cover private access, viewer denial, cross-site rejection, body/message limits, canonical notes, quota failures before inference, output limits, and sanitized errors. The temporary test route and live-test file were removed before building. No new test accounts were created.

Implementation follows the [official OpenAI conversation-state guide](https://developers.openai.com/api/docs/guides/conversation-state). This is a text conversation inside CoCanvas; ChatGPT's separate product features such as web browsing, file uploads, and persistent account-wide chat history are not enabled by this change.

Final local checks: all **297 tests across 42 files** passed, followed by focused inspector/panel regression checks after lazy mounting was added. TypeScript and the final production build passed. Desktop browser checks passed for the complete chat flow; mobile checks confirmed the composer and Send control are reachable. Assistant-mode tabs support arrow keys, Home, and End. No deployment, commit, or push was performed for this change.
