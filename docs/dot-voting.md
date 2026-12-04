# Dot voting

Implemented December 2, 2026, using existing React/Next.js, Effect, Zod and
Supabase dependencies. The additive migration is applied to the hosted database;
the application was deployed December 3 to https://cocanvas-chi.vercel.app.
No existing board content was modified by deployment.

## Use

Open a saved board and choose Voting in the right inspector. The owner chooses
1–10 votes per person (default 3) and whether viewers may participate (default
yes), then starts the round. Eligibility is frozen to the saved sticky notes at
that moment, up to 1,000 notes. One person may cast at most one vote per note.
Totals remain visible during voting; individual ballots are not shared.

Participants use the note's numbered dot button or the Voting list to vote or
withdraw their own votes. Remaining allowance is shown in text, and keyboard
users can activate controls with Enter/Space. Viewers retain view-only canvas
permissions even when allowed to vote. Closing freezes voting and shows ranked
results, with deterministic ordering for ties. Reset requires an explicit
Discard votes and reset confirmation, clears results permanently, and returns to
idle. Starting another round then generates a fresh round identity.

## Concurrency and permissions

The board's Yjs document is unchanged by voting; votes and round configuration
live in separate tables with RLS enabled and no direct client table grants.
Public invoker RPC wrappers call private, guarded security-definer functions
with an empty search path. Every request uses auth.uid(), verifies board access,
and never accepts a voter identity from the caller. Only the owner manages rounds.
The HTTP route also authenticates, validates strict bounded input and checks origin.

Writers lock the document, membership and round in a consistent order. A locked
round serializes allowance checks and insertions across tabs and Vercel instances.
Desired-state votes are idempotent: repeating selected=true does not add another
vote and repeating selected=false does not remove someone else's vote. Stale round
identities and votes after closing are rejected, without changing the new round.

Deleting a note removes its votes, refunds its voters' allowance and removes that
ID from current eligibility. Undoing the deletion does not restore votes or
eligibility; a later round can include it again. Newly added/copied notes also
wait for the next round. Revoking membership removes that person's votes. Changing
an editor to viewer removes votes if the round excludes viewers. This cleanup
also applies to closed results; the feature is not an immutable historical audit.

The UI polls every two seconds, with timeouts, cancellation and stale-response
guards. Disconnecting pauses feedback; after recovery it reloads authoritative
counts. Errors are visible and do not optimistically spend votes. Results survive
reload through database storage. Voting does not create board revisions, Yjs
updates or canvas undo entries. Reset only affects voting data.

## Verification

- The full suite has 257 passing tests; type checking and the production build pass.
- A disposable PostgreSQL fixture used owner/viewer/outsider identities and multiple
  independent connections to test simultaneous last-vote requests, per-person
  independence, repeats/withdrawals, forged voter fields, owner-only management,
  a close transaction blocking a late vote, fresh rounds, deleted/recreated notes,
  revocation, permission grants and persisted result reads. No production users
  or boards were created for these tests.
- Two synthetic browser sessions verified owner start/close, explicit reset/cancel,
  viewer keyboard voting without canvas editing, allowance feedback, withdrawals,
  cross-session polling and results after reload. HTTP responses were mocked;
  database races and authorization were tested separately against PostgreSQL.
- Hosted schema/privilege readback verified no direct authenticated vote writes,
  no anonymous RPC access and security-invoker public wrappers. Security review
  added no new warnings. Actual hosted multi-account UI testing remains separate
  from these local/mocked checks and is not claimed here.

To repeat SQL checks, initialize a disposable local cluster at
/private/tmp/cocanvas-voting-tests on port 55459, apply
tests/fixtures/voting-bootstrap.sql and the dot_voting migration, then run:

    COCANVAS_VOTING_TEST_SOCKET=/private/tmp/cocanvas-voting-tests node --test tests/integration/dot-voting.test.ts

The fixture deliberately simulates auth and board access; never apply it to the
hosted project. The opt-in test rejects other socket paths.
