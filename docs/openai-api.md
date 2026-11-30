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

The Responses API uses the existing OpenAI SDK, an explicit official API endpoint,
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
are not included. The UI explains this before users run requests. Results remain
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
