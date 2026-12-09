# Trybe Implementation Plan

|              |                                       |
| ------------ | ------------------------------------- |
| Version      | 0.1                                   |
| Last updated | 2026-10-26                            |
| Based on     | `docs/technical-requirements.md` v0.1 |

This plan says what to build and in what order. The technical requirements
document says how each part must work. Requirement IDs like `TRD-06` point
to that document.

## How to use this plan

- Work through phases in order. Inside a phase, backend and frontend tasks
  can run at the same time unless a dependency says otherwise.
- Tick a task only when it is merged into `main`.
- Put the task's requirement IDs in the pull request title or description.
- Update the progress table when a phase is done, and release a new version
  (README, "Versions and releases"): Phase 1 is `0.2.0`, Phase 2 `0.3.0`, and
  so on. The Play Store launch is `1.0.0`.
- Add a line to CHANGELOG.md under "Unreleased" in each pull request that
  changes what people see.
- Phase targets are rough. Move them when school gets busy, and write down
  the new target instead of skipping work.

Tags: **[BE]** Tristan, **[FE]** Lhenna, **[Both]** together.

## Progress

| Phase | Name                              | Target | Status      |
| ----- | --------------------------------- | ------ | ----------- |
| 0     | Foundation                        | TBD    | Done        |
| 1     | Accounts and profiles             | TBD    | Done        |
| 2     | Items, posts, and feed            | TBD    | Done, except the block filter (waits for Phase 5) |
| 3     | Trades core                       | TBD    | Done (2026-11-18) |
| 4     | Chat, meetup, completion, ratings | TBD    | Backend done (2026-11-24); chat screen left |
| 5     | Safety and compliance             | TBD    | In progress |
| 6     | Explore, PWA, and polish          | TBD    | In progress |
| M     | Mobile app (Expo)                 | TBD    | Not started |
| 7     | Play Store launch                 | TBD    | Not started |

### Wiring the website to the API (started 2026-12-09)

Most web screens were built on sample data. Tristan is wiring them to the
existing endpoints on the `frontend` branch, with Lhenna's OK: one batch per
commit, plan notes updated in the same commit ("Wired 2026-12-09" under each task).

- [x] 1. Feed, post detail, likes, saves (`8708ed8`)
- [x] 2. New post and add a tool: photo upload, items, posts (`fcbdf28`)
- [x] 3. Profile tabs: posts, gear for trade, reviews (`01c302c`)
- [ ] 4. Trades: inbox, propose, trade detail, counter, accept, decline, cancel
- [ ] 5. Chat (Realtime via `/api/auth/realtime-token`), requests, meetup, check-in, rate
- [ ] 6. Notifications: bell badge and list
- [ ] 7. Safety: report, block, mute, blocked list, delete account, admin queue
- [ ] 8. Search, Explore, and Saved. Needs backend first: a saved posts list, hobby counts
      and "near you" (EXP-01, EXP-03)
- [ ] Later backend gaps: notification settings (NOTIF-03), change email and password
      while logged in (AUTH-07)

Open decision: a public past trades list on profiles ("Trades" tab in Figma).
It has no endpoint and would show who traded with whom (see Phase 1, PROF-03).

## Timeline shape

```
Phase 0 → 1 → 2 → 3 → 4 → 5 ──→ 6 ─────────────→ 7
                 └─ M: mobile app, built screen by screen ─┘
                              └─ Play Store closed test runs here (14+ days)
```

Decided 2026-11-18: the store app is a native Expo app (Phase M), not the PWA
packaged with PWABuilder. The website keeps going through Phases 2 to 6.
Phase M builds each app screen once its API exists, so it runs alongside them.
The closed test starts when Phase 5 and the app's Phase M screens for those
phases are done.

The Google Play closed test needs at least 12 testers for 14 days in a row.
Build Phase 6 while it runs, so the 14 days are not wasted waiting.

## Decisions needed before each phase

| Before phase | Decision                                           | See            |
| ------------ | -------------------------------------------------- | -------------- |
| 1            | Minimum user age                                   | TRD section 21 |
| 1            | Default "who can message me"                       | TRD section 21 |
| 2            | Item photo limit and max upload size               | TRD section 13 |
| 2            | Saved boards or simple save                        | TRD section 21 |
| 6            | Followers, "Wanted" posts, dark mode, email digest | TRD section 21 |
| M            | Mobile log in (tokens) and bot check               | TRD section 10 |
| 7            | App Store at launch or after                       | TRD section 21 |

---

## Phase 0: Foundation

Goal: both of you can run the app, see real design tokens, and work from
shared contracts and mock data without blocking each other.

### Tasks

- [x] **[BE]** Next.js app in repo root, `src/` structure, CODEOWNERS
- [x] **[BE]** Add `AGENTS.md`, `docs/technical-requirements.md`, this plan
- [x] **[BE]** Update `README.md`: stack, setup steps, pnpm only, branch rules
- [x] **[BE]** Create Supabase dev project
- [x] **[BE]** Set up Drizzle, database connection (pooled and direct), first empty migration
- [x] **[BE]** `.env.example` with every variable from TRD section 17
- [x] **[BE]** Deploy to Vercel, preview deploys on pull requests
  - Live 2026-11-08 at https://trybe-puce.vercel.app (Vercel team "trybeappteam", Hobby plan,
    GitHub connected through LhennaV). Uses the dev Supabase project until a production one exists.
    Preview deploys come with the next pull request; check that one gets a link.
- [x] **[BE]** Pull request checks: lint, type check, test, build
- [x] **[BE]** Set up Vitest with one passing test
- [x] **[BE]** Set up Sentry (client and server)
- [x] **[BE]** `src/shared/contracts/common.ts`: response shape, error codes, pagination
- [x] **[Both]** Draft contracts for users, items, posts, trades in `src/shared/contracts/`
  - Drafted 2026-11-08: `items.ts`, `posts.ts`, `trades.ts`, `photos.ts` (users and hobbies
    were done in Phase 1). Decided by Tristan 2026-11-08 (TRD section 21): one hobby per post,
    no cash-only offers, fixed rating tags (Lhenna's list), "worn" shows as "Well loved".
    Also in the draft: trade responses use "me"/"them", cash is whole pesos up to PHP 1,000,000,
    up to 4 photos per item (Proposed).
    Lhenna followed them in PR #21 (2026-11-09): ProposeForm has no cash-only offers, and
    condition labels and rating tags come from the contracts.
- [x] **[BE]** Mock data file built from the contracts
  - `src/shared/mocks/index.ts`, checked against the schemas by `tests/unit/shared/mocks.test.ts`.
- [x] **[FE]** Design tokens in `src/app/globals.css` with `@theme`, hex values from Figma
- [x] **[FE]** Fonts with `next/font`: Lilita One and Nunito
- [x] **[FE]** Layout shell: bottom nav on mobile, sidebar on desktop
- [x] **[FE]** Base components: Button, Input, Chip, Badge, Avatar, Card, Sheet, Toggle

### Done when

- `pnpm dev` works on both laptops.
- A pull request gets a Vercel preview and green checks.
- Base components match the Figma designs on a phone screen.
- Mock data compiles against the shared contracts.

---

## Phase 1: Accounts and profiles

Goal: a person can sign up, verify their email, pick hobbies, and have a
profile.

**Depends on:** Phase 0, minimum age decision.

### Tasks

- [x] **[BE]** Tables: users, hobbies, user_hobbies. Seed the hobby list
- [x] **[BE]** Enable RLS on all tables from day one
- [x] **[BE]** Supabase Auth: sign up, log in, log out, reset password (AUTH-01, AUTH-06)
  - Endpoints in `src/app/api/auth/`. Tested live on the dev project 2026-11-07.
    Email templates in Supabase point to `/api/auth/confirm` (`type=email` and `type=recovery`).
- [x] **[BE]** Email verification and custom SMTP (AUTH-05)
  - SMTP: Brevo free plan (300 emails a day), sending from a verified Gmail
    sender for now. Before launch: buy a domain and authenticate it in Brevo,
    so emails come from a Trybe address and don't land in spam.
    The Brevo SMTP key ("trybeapp") expires 2027-11-07, or after 90 days
    without use. When it expires, sign up and reset emails stop sending.
    When the app moves to Vercel, update the Site URL in Supabase Auth settings.
- [x] **[BE]** Turnstile verification on sign up and log in (AUTH-02)
  - Done 2026-11-13: Cloudflare widget `Trybe`, Lhenna's widget on all four forms (PR #26), and
    CAPTCHA turned on in Supabase with the widget's secret key (the secret lives only there).
    Checked from outside: sign up and log in without a token answer CAPTCHA_FAILED, and a real
    sign up on the live site sent the verification email.
- [x] **[BE]** Store terms acceptance and age confirmation (AUTH-03, AUTH-04)
  - The sign up trigger (migration 0004) refuses accounts without both and stores the times.
- [x] **[BE]** Endpoints: `GET /api/me`, `PATCH /api/me`, `GET /api/users/:handle`, `GET /api/hobbies`
- [x] **[BE]** Handle uniqueness and validation
- [x] **[BE]** Profile photo upload (shared upload helper, also used in Phase 2)
  - Built 2026-11-11: `POST` and `DELETE /api/me/photo`. The browser shrinks photos first
    (`src/shared/images/resizeForUpload.ts`, decided 2026-11-11), the server re-encodes with
    sharp (`src/server/uploads/`), files go to the public `photos` bucket (migration 0006).
    Left: Lhenna wires Edit profile to `resizeForUpload()` and `POST /api/me/photo`.
- [x] **[Both]** Logo in one place: `src/shared/brand.ts` (added 2026-11-11)
  - Lhenna moved all screens, icons, and the offline page to `BRAND` (PR #26). Nothing is
    hard-coded any more.
- [x] **[BE]** Derived "new trader" flag (PROF-04)
  - `src/server/users/newTrader.ts`. Decided by Tristan 2026-11-10: the badge stays until the
    account is 30 days old AND has 3 completed trades. Lhenna to confirm.
- [x] **[BE]** "Other" hobby from onboarding (PROF-01)
  - Decided by Tristan 2026-11-10: typed hobbies are saved as hobby requests in their own
    table, not shown on the profile. Popular ones get added to the list by migration.
    Lhenna to confirm. Built 2026-11-10: `hobby_requests` table (migration 0005),
    `otherHobbies` in `PATCH /api/me` and `GET /api/me` (up to 5, owner only).
    Left: Lhenna wires the onboarding "Other" field to `otherHobbies`.
- [x] **[FE]** Landing screen
- [x] **[FE]** Sign up with terms checkbox, age confirmation, Turnstile
- [x] **[FE]** Log in, forgot password, verify email screens
  - Also the reset password page and the resend link.
- [x] **[FE]** Onboarding: hobbies you have and want to try (PROF-01)
  - Wired 2026-11-14 (PR #29): `GET /api/hobbies`, then `PATCH /api/me` with `hobbies`,
    `otherHobbies`, and the city.
- [x] **[FE]** Own profile and other user's profile (PROF-02, PROF-03)
  - Both real (PR #29): other people's profiles read `getPublicProfile`. The posts and gear
    tabs are empty until `GET /api/users/:handle/posts` exists (added to Phase 2 below);
    trade history and reviews come with Phases 3 and 4.
  - Tabs wired 2026-12-09: both profiles show Posts, For trade, and Reviews from
    `/api/users/:handle/posts`, `/items`, and `/reviews`, paged. Open decision: a public past
    trades list ("Trades" tab in Figma) has no endpoint and would show who traded with whom, so
    it's left out for now; the trade count stays in the trust stats. Sample profiles keep their
    sample tabs until search and saved are wired.
- [x] **[FE]** Edit profile (PROF-06)
  - Saves name, handle, bio, city, and the profile photo (with crop). Log out works.
- [x] **[FE]** Settings screen layout (SET-01), links can be placeholders
  - Real since 2026-11-17: email (masked) and "Who can message me" (CHAT-06, `PATCH /api/me`).
    Left: change email and change password while logged in need endpoints (AUTH-07, BE);
    blocked users waits for Phase 5; notification toggles wait for NOTIF-03.
- [x] **[Both]** First drafts of Terms, Privacy Policy, Community Guidelines pages

### Done when

- A new user can sign up, receive the email, verify, onboard, and see their
  profile on a real phone.
- An unverified user cannot reach post or trade actions.
- No report count appears anywhere public (PROF-07).

---

## Phase 2: Items, posts, and feed

Goal: users can add gear, post what they made, and browse a feed.

**Depends on:** Phase 1, photo limit decision.

### Tasks

- [x] **[BE]** Tables: categories, items, item_photos, posts, post_photos, post_items, post_hobbies, likes, saves
  - Built 2026-11-13 (migrations 0007 to 0009), approved by Tristan: a separate `photos` table
    (upload first, attach by id), and `posts.hobby_id` instead of `post_hobbies` (one hobby per
    post). 74 categories seeded, "Other" last in every hobby. RLS on all, audit on items and posts.
- [x] **[BE]** Image pipeline: type check, size limit, strip EXIF and GPS, resize, WebP (TRD section 13)
  - `src/server/uploads/` (built with the profile photo) and `POST /api/photos` (2026-11-13):
    full size 1600px and 400px thumbnail. The browser shrinks first with `resizeForUpload()`.
- [x] **[BE]** Item endpoints: list mine, create, edit, delete (ITEM-01 to ITEM-05)
  - Plus `GET /api/categories?hobby=`. Reserved and traded items can't be edited or deleted.
- [x] **[BE]** Post endpoints: create, get, edit, delete (POST-01, POST-09)
- [x] **[BE]** Derive "for trade" from tagged items (POST-02)
  - Computed when read: a post is for trade while any tagged item is up for trade and available.
- [x] **[BE]** Feed endpoint with hobby filter and cursor pagination (POST-05)
  - Hidden posts and suspended authors are left out. Tested: no repeats when new posts arrive.
- [x] **[BE]** Like and save endpoints (POST-06, POST-07)
- [x] **[BE]** `GET /api/users/:handle/posts` and the person's gear up for trade, for the profile tabs (PROF-03)
  - Done 2026-11-17: `/api/users/:handle/posts` and `/api/users/:handle/items` (up for trade and
    available only). Tests run and passed by Tristan.
- [x] **[BE]** Hide blocked and muted users' posts in the feed (ready for Phase 5 tables)
  - Done 2026-11-29 with the Phase 5 blocks and mutes (`notBlockedOrMutedBy` in `listFeed`).
- [x] **[FE]** New post step 1: pick up to 6 photos, camera
  - Wired 2026-12-09: photos are shrunk with `resizeForUpload()` and uploaded to `POST /api/photos`
    when the post is shared (not on pick), in order, cover first.
- [x] **[FE]** New post step 2: title, caption, hobby, tools used
  - Wired 2026-12-09: `GET /api/hobbies`, saved with `POST /api/posts`, then opens the new post.
    A failed share can be retried without uploading or creating anything twice.
- [x] **[FE]** Add a tool sheet: photo, name, category, condition, up for trade, looking for
  - Wired 2026-12-09: `GET /api/categories?hobby=` for the post's hobby (picked first), photo
    required, `POST /api/items` on share. Not built: tagging gear you already own (not in the plan).
- [x] **[FE]** Feed: hobby chips, Pinterest-style grid, "Up for trade" badge (POST-03)
  - Wired 2026-12-09 (Tristan, with Lhenna's OK): `GET /api/feed` with hobby chips (your hobbies
    when logged in, every hobby when not) and cursor paging on scroll. The signed-in "near you"
    banner is hidden until EXP-03 exists.
- [x] **[FE]** Post detail with tools list; "Propose a trade" only on for-trade posts (POST-04)
  - Wired 2026-12-09: `GET /api/posts/:id` in the browser (likes, saves, blocks per viewer), photo
    carousel, real tools. Left: the propose page still reads sample posts (Batch 4, trades).
- [x] **[FE]** Like and save buttons with 44px tap areas
  - Wired 2026-12-09: `POST/DELETE /api/posts/:id/like` and `/save`, optimistic, logged out goes
    to log in.
- [x] **[FE]** Empty and loading states for feed and profile tabs

### Done when

- A user can add an item, post with photos, and see it in the feed.
- Uploaded photos have no GPS data (check one with an EXIF viewer).
- Feed scrolls without duplicates while new posts arrive.

---

## Phase 3: Trades core

Goal: the trade state machine works and is tested, and users can propose,
counter, accept, decline, and cancel.

**Depends on:** Phase 2.

### Tasks

- [x] **[BE]** Tables: trades, trade_offers, trade_offer_items
  - Built 2026-11-17 (migrations 0010 and 0011): RLS, audit, and checks for self-trades, cash
    (whole pesos, both amount and direction), and cancel reasons. Decided with Tristan: a deleted
    account keeps the other person's trade history (ids become null, "Deleted user"), and
    offers keep a copy of each item's name. Meetup and completion columns come with Phase 4.
- [x] **[BE]** Deleting an item cancels the pending trades that use it (reason `item_unavailable`,
      decided 2026-11-17)
  - Trigger `trg_items_cancel_trades` (migration 0012), so it also runs when a deleted account
    takes its items. It also cancels accepted trades then and frees the other person's items.
- [x] **[BE]** State machine in `src/server/trades/` (TRD section 11)
  - `transitionTrade()` and `canRespond()` in `src/server/trades/stateMachine.ts` (Tristan,
    reviewed and completed 2026-11-13): outsiders, confirm complete, and API error codes.
- [x] **[BE]** Tests first: every allowed and forbidden transition
  - The whole matrix from `docs/testing.md` 7.1 as data in `tests/unit/server/trades/matrix.ts`
    (72 cases plus completion). The same matrix runs against the database functions in
    `tests/integration/db/trade-functions.test.ts`, all 72 cases since 2026-11-21.
- [x] **[BE]** Tests: two people acting on the same trade at the same time
  - `tests/integration/db/trade-concurrency.test.ts` (2026-11-17): double accept, accept vs cancel,
    and five rounds of two trades racing for one item.
- [x] **[BE]** Tests: accepting a trade with an item already reserved elsewhere
- [x] **[BE]** Row locking with `SELECT ... FOR UPDATE` on trades and items
  - `app.trade_propose`, `_counter`, `_accept`, `_decline`, `_cancel` (migration 0012), called from
    `src/server/trades/write.ts`. Database codes become AppErrors in `dbErrors.ts`; a deadlock
    becomes `CONFLICT` (409, retry).
- [x] **[BE]** Propose endpoint, requires verified email (TRD-01, TRD-02, TRD-09)
- [x] **[BE]** Counter, accept, decline, cancel endpoints (TRD-03, TRD-04, TRD-08)
- [x] **[BE]** On accept: reserve items, auto-cancel other pending trades using them (TRD-06)
  - Done in `app.trade_accept`. The endpoint itself comes with the accept endpoint above.
- [x] **[BE]** Trade list and trade detail endpoints
  - Done 2026-11-17: `POST /api/trades`, `GET /api/trades` (`?status=`, cursor paging, most
    recently changed first), `GET /api/trades/:id`, and `/counter`, `/accept`, `/decline`, `/cancel`.
    Every action returns the updated trade detail. Answers are from the viewer's side ("me"/"them").
    A trade someone isn't in is a 404, so ids can't be probed. Contract change for Lhenna to
    confirm: `other` is null for a deleted account ("Deleted user"), and offer items use
    `offerItemSchema` (id, condition, and thumbUrl null once the item is deleted). Meetup,
    completion, and ratedByMe are placeholders until Phase 4. Tests: `tests/integration/trades/`.
- [x] **[BE]** Return `409` with a clear error code on state conflicts
- [x] **[FE]** Propose a trade: pick their items and yours, balance with cash (with direction) or items (TRD-01, TRD-02)
- [x] **[FE]** Empty state when the user has no gear (TRD-10)
- [x] **[FE]** Trades list with status chips
- [x] **[FE]** Offer card with Accept, Counter, Decline
- [x] **[FE]** Waiting state when you made the current offer (TRD-05)
- [x] **[FE]** Counter offer screen
- [x] **[FE]** Handle `409` errors with a friendly message and a refresh
  - All Phase 3 screens are done on `sampleTrades`. Left: wire them to the trade endpoints
    once they exist (propose, counter, accept, decline, cancel, list, detail).

### Done when

- All trade tests pass in the pull request checks.
- Two browsers acting on the same trade at once always end in one clear result.
- An item cannot end up reserved in two trades.

---

## Phase 4: Chat, meetup, completion, ratings

Goal: a trade can go all the way from offer to rating.

**Depends on:** Phase 3.

### Tasks

- [x] **[BE]** messages table with RLS so only trade members can read (TRD section 12)
  - Done 2026-11-22 (migrations 0017 and 0018): one select policy for the two people in the trade,
    through `rls.is_trade_member()` (a small `rls` schema for policy helpers), and `messages` added
    to the `supabase_realtime` publication. No write policies. Tested with real user tokens.
    For Lhenna: subscribe to `postgres_changes` INSERT on `messages` with `trade_id=eq.<id>`
    while signed in; load older ones from `GET /api/trades/:id/messages`.
- [x] **[BE]** Send message endpoint with validation and block check (CHAT-01)
  - `POST` and `GET /api/trades/:id/messages` (newest first, cursor paging). Open while the
    trade is pending or accepted, read only after. 404 for anyone outside the trade. Left: the
    block check waits for the blocks table (Phase 5), in the endpoint and in the RLS helper.
- [x] **[BE]** Requests inbox logic for first contact (CHAT-02)
  - Done 2026-11-23 (migrations 0022 and 0023, rules in TRD section 21, agreed by both):
    `conversations` table, one per pair, for messages outside a trade. `POST /api/conversations`
    (by handle), `GET /api/conversations?box=chats|requests`, `GET`/`POST /api/conversations/:id/messages`,
    and `/accept`, `/decline`. No completed trade together: a request, one message until accepted
    or replied to. "Traded only" refuses strangers (403). Declining is silent; asking again works
    after 7 days. Messages RLS now covers conversations too. Contract:
    `src/shared/contracts/conversations.ts`. Left: block checks (Phase 5).
- [x] **[BE]** Contact info detection for phone numbers and outside apps (CHAT-04)
  - `asksForContact()` in `src/server/messages/contactInfo.ts`: phone numbers, emails, app names,
    and "number mo" style asks. The message is still sent; `asksForContact: true` shows the warning.
- [x] **[BE]** Offer and system messages written automatically on trade actions
  - Done 2026-11-22 (migration 0019): triggers, so every change writes them in the same
    transaction, including system cancels. Each offer or counter becomes an offer card from its
    maker; accepted, declined, completed, and cancelled (with the reason) add a short system line
    without names, so it reads right for both people.
- [x] **[BE]** meetup_spots table, seed safe spots for starting cities (MEET-02)
  - Done 2026-11-23 (migrations 0020 and 0021) with the two Quezon City spots from the meetup
    screen, same ids, so its sample data keeps working. `GET /api/meetup-spots?city=` (public).
    Left: more spots and cities before launch; retired spots are switched off, never deleted.
- [x] **[BE]** Meetup propose and confirm endpoints (MEET-01)
  - `POST /api/trades/:id/meetup` and `/meetup/confirm` through `app.trade_set_meetup` and
    `app.trade_confirm_meetup` (trade locked first). Accepted trades only, an active spot, a time
    within 60 days. A new suggestion replaces the old one; the suggester counts as confirmed.
    Trade detail fills `meetup`, and the chat gets "Meetup suggested" and "Meetup confirmed"
    lines (Philippine time). The `trades_expire_meetups` job runs daily (migration 0025).
- [x] **[BE]** Both-sides completion and "didn't show up" cancel (MEET-05, MEET-06)
  - Done 2026-11-21 (migrations 0015 and 0016): `POST /api/trades/:id/complete` through
    `app.trade_confirm_complete`. Each side confirms once (safe to repeat); when both have, the
    trade is completed and its items become traded. Trade detail shows `completion.confirmedByMe`
    and `confirmedByThem`. "Didn't show up" is `cancel` with `no_show` (Phase 3). Left: the
    no-show report waits for the reports table (Phase 5).
- [x] **[BE]** ratings table, one per rater per trade (RATE-01)
  - Done 2026-11-18 (migrations 0013 and 0014): `POST /api/trades/:id/ratings` through
    `app.rating_submit` (locks the trade, completed trades only, once per person). New error code
    `TRADE_NOT_COMPLETED` (409) in `common.ts`, for Lhenna to confirm. Profiles now show the real
    rating, review count, and completed trades; the small user cards still show none (left).
    Reviews tab: `GET /api/users/:handle/reviews` (done 2026-11-20, shown ratings only, paged).
- [x] **[BE]** Hide ratings until both rate or 7 days pass, using a scheduled job (RATE-02)
  - The second rating reveals both at once; the hourly `ratings_reveal` pg_cron job reveals
    the rest after 7 days. pg_cron is turned on by migration 0014 (first job).
- [x] **[BE]** notifications table and in-app notification endpoints (NOTIF-01)
  - Done 2026-11-24 (migrations 0024 and 0025): triggers write them for offers, counters,
    accept, decline, cancel, complete, meetups, messages (unread ones from one chat fold into
    one), message requests, and ratings. The person who acted is never told.
    `GET /api/notifications`, `GET /api/notifications/unread` (bell badge), `POST /api/notifications/read`.
    Contract: `src/shared/contracts/notifications.ts`. Also built: `trades_expire_meetups` and
    `notifications_purge` daily jobs. Left: push (NOTIF-02, Phase 6).
- [ ] **[FE]** Chat screen with Supabase Realtime subscription (CHAT-05)
  - Chat UI done on sample messages. Left: the Realtime subscription and the send endpoint.
  - Backend for it done 2026-12-07: `GET /api/auth/realtime-token` returns the cookie session's
    `{ accessToken, expiresAt }` (cookies are HttpOnly). Pass it to `supabase.realtime.setAuth()`
    and fetch it again before `expiresAt`. Contract: `realtimeTokenSchema` in `src/shared/contracts/auth.ts`.
- [x] **[FE]** Requests tab with "Reply" or "Accept chat" wording (CHAT-03)
- [x] **[FE]** Contact info warning banner
  - Done in the browser while typing. Left: also show the server's CHAT-04 result.
- [x] **[FE]** Set up the meetup screen with map and checklist (MEET-03, MEET-04)
  - Leaflet + OpenStreetMap map added 2026-11-17 (`src/components/trades/MeetupMap.tsx`), on two
    sample Quezon City spots in the `MeetupSpot` contract shape. Left: `GET /api/meetup-spots?city=`
    and the meetup propose and confirm endpoints. Before launch, check the OpenStreetMap tile
    usage policy still fits our traffic.
- [x] **[FE]** Confirm handoff and "didn't show up" actions
- [x] **[FE]** Rate your trade screen (stars, tags, note)
- [x] **[FE]** Notifications list and bell badge
- [x] **[FE]** Desktop trades layout: list, chat, trade details panel
  - Phase 4 screens run on sample data. Left: wire them to the chat, meetup, completion,
    rating, and notification endpoints once they exist.

### Done when

- Two test accounts can finish a full trade on real phones: propose, counter,
  accept, chat, set meetup, confirm, rate.
- A third account cannot read that trade's messages, even through Supabase
  directly.
- Ratings stay hidden until both rate.

---

## Phase 5: Safety and compliance

Goal: everything Google Play and the law require is in place, so testers can
use the app safely.

**Depends on:** Phase 4.

### Tasks

- [x] **[BE]** reports, blocks, mutes tables and endpoints (SAFE-01, SAFE-02, SAFE-03)
  - Done 2026-11-29 (migrations 0027 and 0028; behavior decided with Tristan, TRD section 21):
    `POST /api/reports` (with `alsoBlock`), `POST`/`DELETE /api/users/:handle/block` and `/mute`,
    `GET /api/me/blocks`. Blocking is one way and silent and cancels active trades between the two
    (`app.user_block`). "Didn't show up" cancels now file a report. Contract:
    `src/shared/contracts/safety.ts`; `GET /api/users/:handle` adds `blockedByMe` and `mutedByMe`.
- [x] **[BE]** Apply blocks everywhere: feed, search, profiles, chat, trades
  - Feed, post detail, profile and its tabs, trade proposals and counters, trade chat,
    conversations, and the messages RLS policy (`rls.viewer_blocked`). Left: search (Phase 6) and
    reviews on a profile.
- [x] **[BE]** Admin role and admin-only endpoints
  - Done 2026-11-29 (migrations 0030 and 0031): `users.is_admin`, granted only with
    `pnpm admin:grant <handle>` (`scripts/admin.mjs`), never through the API. `isAdmin` on
    `GET /api/me` shows the admin link. `/api/admin/*` is a 404 for everyone else.
- [x] **[BE]** Admin can hide content and suspend accounts (SAFE-05)
  - `POST /api/admin/reports/:id/resolve` with hide, suspend, or dismiss: the three buttons on the
    report queue. Hide works on posts, reviews, and messages; suspend hides the account, cancels its
    active trades, and bans its log in; `DELETE /api/admin/users/:handle/suspend` undoes it. Every
    open report on the same thing closes too. Hidden posts are deleted after 90 days.
- [x] **[BE]** Account deletion: cancel active trades, delete data (DEL-01, DEL-03)
  - Done 2026-11-29 (migration 0029): `DELETE /api/me` with `{ confirm: "DELETE" }` runs
    `app.account_delete` in one transaction (cancel active trades, delete their chat messages,
    delete the account and everything that cascades, strip them from the audit log), then deletes
    their Storage files. Trades, ratings they wrote, and reports they filed stay as "Deleted user".
    The public page (DEL-02) signs in on the website and calls the same endpoint.
- [x] **[BE]** Rate limits on every API route, tighter on sign up, log in, posts, proposals,
      messages, reports. Pick the shared store first (TRD section 21)
  - Done 2026-11-29: every route goes through `checkRateLimit` in `handleRoute`. Postgres store
    for now (migration 0026), swappable for Upstash Redis in one file. Limits in TRD section 21.
- [x] **[BE]** Security review against TRD section 14
  - Done 2026-12-02 (results table in TRD section 14): HttpOnly and Secure session cookies,
    security headers, `app` functions closed to browser roles (migration 0033), critical
    audit fix. Open: full CSP (report-only first), request id, Turnstile enforcement, block
    filter for search and reviews.
- [x] **[BE]** Purge jobs needed before launch (`docs/database.md` sections 8 and 9): enable
      pg_cron, `users_purge_unverified`, `audit_log_purge`, and orphan photo cleanup.
      The other jobs come with the features they clean up after.
  - 2026-11-29 (migration 0026): `users_purge_unverified` (daily), `audit_log_purge` (weekly),
    and `rate_limits_purge` (hourly) are scheduled; pg_cron has been on since 0014. Left: orphan
    photo cleanup (a Vercel Cron route using the Storage API; SQL can't delete Storage files).
  - Done 2026-11-30: `GET /api/cron/orphan-photos`, daily at 19:45 UTC from `vercel.json`,
    behind `CRON_SECRET`. Deletes unused photo rows and stray files older than 24 hours.
- [x] **[BE]** Index check before launch (`docs/database.md` section 6.3): no unused
      indexes, no foreign keys without an index
  - Done 2026-12-02: no FK without an index, nothing redundant, hot queries checked with
    `explain`. Migration 0032 adds three partial indexes (two purge jobs, open reports per
    target). Unused-index check moves to a month after launch, on production traffic.
- [x] **[FE]** Report flow from profiles, posts, trades, reviews, messages
- [x] **[FE]** Block and mute from profile menu; blocked users list in settings
- [x] **[FE]** Simple admin page for the report queue (SAFE-04)
- [x] **[FE]** Delete account flow with a clear confirmation screen
- [x] **[FE]** Public account deletion page that works without the app (DEL-02)
- [x] **[FE]** Safety tips page and "Trade safely" card (SAFE-06)
  - Phase 5 screens are UI only. Left: wire report, block, mute, the admin queue, and
    account deletion to their endpoints once they exist.
- [ ] **[Both]** Final Terms, Privacy Policy, Community Guidelines (SAFE-07)
- [ ] **[Both]** Legal pages per TRD section 15 "Legal pages and consent": cookies and third
      parties in the privacy policy, no-refund line in the Terms, re-ask when the Terms change,
      and check the local laws listed there
- [ ] **[Both]** Accessibility pass: contrast, 44px targets, labels, alt text, keyboard-only use,
      and a list of font, icon, and image licenses (TRD section 16)

### Done when

- Every item in TRD section 15 "Google Play" is checked.
- A blocked user disappears from the blocker's app everywhere.
- Deleting an account removes the user's data and frees their reserved items.

**Next:** start the Play Store closed test (Phase 7, first part).

---

## Phase 6: Explore, PWA, and polish

Goal: discovery works, the app installs well, and it feels finished.
Runs during the closed test.

**Depends on:** Phase 5 and the open decisions listed above.

### Tasks

- [x] **[BE]** Search endpoint for posts, items, people (EXP-02)
  - Done 2026-12-08: `GET /api/search` with trigram matching (migration 0034), people + posts,
    best match then newest, hobby and trade/inspo filters, blocked authors left out.
    Contract `src/shared/contracts/search.ts` and `MOCK_SEARCH` need Lhenna's OK.
- [ ] **[BE]** Hobby counts and "near you" by city (EXP-01, EXP-03)
- [ ] **[BE]** Web push notifications (NOTIF-02)
- [ ] **[BE]** Sitemap, robots.txt, metadata for public pages
  - robots.txt done 2026-11-11 (`src/app/robots.ts`): production allows public pages and blocks
    logged-in ones; previews and local builds block everything. Left: `src/app/sitemap.ts`
    (then add it to robots.ts), and per-page titles and descriptions for posts and profiles.
- [x] **[FE]** Explore screen
- [x] **[FE]** Search screen and results
  - Explore and search run on sample data. Left: wire to the search, hobby count, and
    "near you" endpoints (EXP-01 to EXP-03).
- [x] **[FE]** Notification settings toggles (NOTIF-03)
  - UI only. Left: save the settings once the endpoint exists.
- [x] **[FE]** PWA manifest, icons, offline page
- [x] **[FE]** Unique titles and descriptions for posts and profiles
  - Profiles and posts use real data (posts since 2026-12-09, from `getPostDetail`).
- [ ] **[Both]** Performance pass against TRD section 16 (the "Speed" row: lazy loading,
      debounced search, caching)
- [ ] **[Both]** Fix bugs reported by closed test testers
- [ ] **[Both]** Build any open-decision features you chose to include

### Done when

- The app installs from the browser on Android and shows the offline page
  without a connection.
- Feed loads within the TRD target on a mid-range Android phone.
- No open bugs marked critical from testers.

---

## Phase M: Mobile app (Expo)

Goal: a native Android app with native mobile design, on the same API as the
website. Each screen is built once its endpoints exist.

**Depends on:** the docs update (this change), Tristan's mobile log in.

### Setup

- [ ] **[FE]** Expo app in `mobile/` with Expo Router and TypeScript (strict), added to the pnpm workspace
- [ ] **[FE]** NativeWind with the `DESIGN.md` tokens, light, dark, and high contrast
- [ ] **[FE]** Fonts (Lilita One, Nunito) and `phosphor-react-native` icons
- [ ] **[FE]** App shell: native tab bar (Feed, Explore, +, Trades, Profile), stack screens, safe areas
- [ ] **[FE]** API client: `apiRequest` from `src/shared/` with the API URL and Bearer token, TanStack Query
- [ ] **[FE]** App icon and splash screen from the Figma App Logo page
- [x] **[BE]** Log in and sign up return the session for the app (TRD section 10, Auth)
  - Done 2026-11-21: `POST /api/auth/token` (same body as login) returns
    `{ user, session: { accessToken, refreshToken, expiresAt } }`, no cookies. Sign up needs no
    change (no session until the email is verified). Logout takes the Bearer token too.
- [ ] **[FE]** `/captcha` page for Turnstile in a WebView (TRD section 21; a page, so Lhenna's, decided
      2026-11-21). It posts the token back to the app; the API side already takes `captchaToken`.
- [x] **[BE]** Confirm the API accepts Bearer tokens on every endpoint
  - Checked 2026-11-21: every signed-in route goes through `getSessionUser`, which reads the
    Bearer token first. Only the website's cookie log in and the email link (`/api/auth/confirm`)
    use cookies, by design.

### Screens

- [ ] **[FE]** Welcome, sign up (terms, age, Turnstile), log in, forgot password, verify email (AUTH-01 to AUTH-06)
- [ ] **[FE]** Onboarding: hobbies and city (PROF-01)
- [ ] **[FE]** Feed with hobby chips and pull to refresh (POST-03, POST-05)
- [ ] **[FE]** Post detail, like, save, "Propose a trade" only on for-trade posts (POST-04, POST-06, POST-07)
- [ ] **[FE]** New post and add a tool: camera, photo picker, shrink before upload (POST-01, ITEM-01)
- [ ] **[FE]** Profile, other people's profiles, edit profile with photo (PROF-02, PROF-03, PROF-06)
- [ ] **[FE]** Propose, counter, trades list, offer card, waiting state (TRD-01 to TRD-10)
- [ ] **[FE]** Chat with Realtime, requests, contact info warning (CHAT-01 to CHAT-05)
- [ ] **[FE]** Meetup with map and checklist, confirm handoff, rate (MEET-01 to MEET-06, RATE-01)
- [ ] **[FE]** Notifications and push (NOTIF-01, NOTIF-02)
- [ ] **[FE]** Explore and search (EXP-01, EXP-02)
- [ ] **[FE]** Settings, report, block, mute, delete account, safety tips (SET-01, SAFE-01 to SAFE-06, DEL-01)

### Done when

- The full trade flow works in the app on a real Android phone.
- The app passes the same safety checks as the website (report, block, delete account).
- Every screen works in light, dark, and high contrast.

---

## Phase 7: Play Store launch

Goal: Trybe is live on the web and Google Play.

### Part A: Start right after Phase 5

- [ ] **[BE]** Supabase production project on the Pro plan, backups on
- [ ] **[BE]** Production environment variables in Vercel
- [ ] **[BE]** Domain connected to Vercel
- [ ] **[Both]** Create the Google Play developer account
- [ ] **[FE]** Build the app with EAS Build and upload it with EAS Submit (replaces PWABuilder, decided 2026-11-18)
- [ ] **[Both]** Store listing: name, description, screenshots, icon, privacy policy URL
- [ ] **[Both]** Data safety form, including account deletion link
- [ ] **[Both]** Content rating questionnaire, answer honestly about user content
- [ ] **[Both]** Recruit at least 15 testers (aim higher than 12 in case some drop out)
- [ ] **[Both]** Start the closed test and keep testers opted in for 14 days

### Part B: After the closed test

- [ ] **[Both]** Apply for production access in Play Console
- [ ] **[Both]** Final check: the app on a real Android phone, the website on a real iPhone
- [ ] **[BE]** Run production migrations, check Sentry is receiving events
- [ ] **[Both]** Release to production
- [ ] **[Both]** Watch reports, errors, and sign ups daily for the first two weeks

### Done when

- Trybe is downloadable from Google Play and reachable on the web.
- Reports are being reviewed within a set time.

---

## After launch (not planned yet)

- Apple App Store for the Expo app, if not done at launch
- Google sign in (AUTH-08)
- Followers, saved boards, "Wanted" posts if cut from v1
- Moving to Vercel Pro and registering a business once Trybe earns money
