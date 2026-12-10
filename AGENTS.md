# Trybe: Agent Guide

Read this before writing any code. If a task conflicts with this file, stop and ask.

## What Trybe is

A mobile-first app for trading hobby tools and equipment. Users post what they
made plus the tools they used, browse a Pinterest-style feed by hobby, and
propose trades on tagged items: item for item, or with a cash or item top-up.
Cash is agreed in the app and handed over in person. Trybe never holds or
sends money and does not handle shipping.

Trust comes from ratings, trade history, account age, email verification, and
a "new trader" badge. The UI must never imply more protection than that.

Delivered as two clients on one API (decided 2026-11-18):

- **Mobile app:** a native app built with Expo (React Native) in `mobile/`,
  published on Google Play (and the App Store, see Open decisions). It uses
  native mobile design, not a packaged website.
- **Website:** the Next.js app in `src/`. Landing page, legal pages, the
  public account deletion page, and the full app in a browser (installable
  PWA).

The API must work for any client: cookies for the website, a Bearer token for
the mobile app.

Tagline: "Curiosity killed the cat. Trybe brought it back."

## Team and ownership

- Lhenna: design and frontend
- Tristan: backend

| Path                                 | Owner                                   |
| ------------------------------------ | --------------------------------------- |
| `src/app/` (pages, layouts)          | Lhenna                                  |
| `src/app/api/`                       | Tristan                                 |
| `src/components/`                    | Lhenna                                  |
| `src/styles/`, `src/app/globals.css` | Lhenna                                  |
| `src/server/`                        | Tristan                                 |
| `tests/`                             | Tristan                                 |
| `mobile/` (Expo app)                 | Lhenna                                  |
| `src/shared/`                        | Both. Changes need agreement from both. |

Do not edit files outside the area of the person you are working for unless
they ask.

## Tech stack

- Next.js (App Router, `src/` directory), React, TypeScript (strict)
- Tailwind CSS, tokens defined with `@theme` in `src/app/globals.css`
- PostgreSQL on Supabase
- Drizzle ORM and Drizzle migrations
- Zod for validation, schemas in `src/shared/`
- Supabase Auth with email verification, custom SMTP in production
- Supabase Storage for photos, resized on upload
- Supabase Realtime for chat
- Leaflet + OpenStreetMap for maps
- Cloudflare Turnstile for bot protection
- Sentry for errors
- Hosted on Vercel

Mobile app (`mobile/`):

- Expo (React Native) with Expo Router, TypeScript (strict)
- NativeWind for styling, with the same tokens as `DESIGN.md`
- `phosphor-react-native` icons, `@expo-google-fonts` for Lilita One and Nunito
- TanStack Query for API data, Zod contracts and `apiRequest` from `src/shared/`
- `expo-secure-store` for the session token, sent as `Authorization: Bearer`
- `@supabase/supabase-js` for Realtime chat only (read only, RLS)
- `expo-image`, `expo-image-picker`, `expo-image-manipulator` for photos
- `react-native-maps` for the meetup map (works in Expo Go)
- `expo-notifications` for push, `@sentry/react-native` for errors
- EAS Build and EAS Submit for store releases, EAS Update for small fixes
- Jest and React Native Testing Library; Maestro for end-to-end

Do not add a new framework, database, auth provider, or paid service without
asking first.

## Commands

pnpm only. Never use npm or yarn, never commit `package-lock.json`.

- `pnpm dev` start the dev server
- `pnpm build` production build
- `pnpm lint` lint
- `pnpm add <pkg>` add a dependency
- `pnpm --filter mobile start` start the Expo app (scan the QR code with
  Expo Go)

## Architecture rules

1. Business logic lives in `src/server/`, never inside route files or
   components. API routes in `src/app/api/` only parse input, call a server
   function, and return the result.
2. All database writes go through our API or server code. The browser and
   the mobile app never write to Supabase directly.
3. The browser and the mobile app may read chat messages through Supabase
   Realtime. Those tables must have Row Level Security so only the two people
   in a trade can read its messages.
4. Validate every input with a Zod schema from `src/shared/`. The same schema
   is used on the website, the mobile app, and the server.
5. Schema changes only through Drizzle migrations. Never edit tables by hand
   in the Supabase dashboard.
6. Use the Supabase connection pooler from serverless functions.
7. Only add `"use client"` to components that need it (state, events,
   browser APIs). Default to server components.
8. Code in `src/shared/` is plain TypeScript: no React, no Next.js, no
   browser or Node-only APIs, so the website, the mobile app, and the server
   can all import it. The one exception is `src/shared/images/resizeForUpload.ts`
   (browser canvas, web only); the app shrinks photos with
   `expo-image-manipulator` to the same sizes instead.
9. Screens are written once per client: web screens in `src/app/` and
   `src/components/`, app screens in `mobile/`. Share logic, not JSX.

## Data model (draft, confirm before changing)

- users: id, email, display_name, handle, photo, bio, city, birthdate or
  age confirmation, email_verified, message_permission, created_at.
  `is_new_trader` is derived from account age, not stored.
- hobbies, user_hobbies (with level: "has" or "trying")
- categories: belongs to a hobby (e.g. "Wheels & kilns" belongs to Pottery)
- items (a user's gear): owner_id, name, category_id, condition
  (like_new, good, fair, worn), photos, up_for_trade, looking_for (text),
  status (available, reserved, traded)
- posts: user_id, title, caption, photos. "For trade" vs "inspiration" is
  derived: a post is for trade if any linked item is up for trade.
- post_items, post_hobbies (many to many)
- trades: initiator_id, recipient_id, status, current_offer_id, meetup spot,
  meetup time, meetup confirmed by each side, completed confirmed by each
  side, created_at, updated_at
- trade_offers: trade_id, made_by, items given by each side, cash_amount,
  cash_from (initiator or recipient), created_at. Every offer and counter is
  a new row. The trade points to the latest one.
- messages: trade_id, sender_id, type (text or offer), body, offer_id,
  created_at
- ratings: trade_id, rater_id, ratee_id, score, tags, note. One per rater per
  trade.
- reports (with reason and target: user, post, trade, review, message),
  blocks, mutes

## Trade rules

Statuses: `pending`, `accepted`, `completed`, `declined`, `cancelled`.

- A counter offer is a new `trade_offers` row. The trade stays `pending` and
  points to the new offer. There is no separate "countered" status.
- Only the person who did NOT make the current offer can accept, decline, or
  counter it. The other person sees a waiting state.
- Every action that changes a trade runs in a transaction and locks the trade
  row first (`SELECT ... FOR UPDATE`), then re-checks the status.
- When a trade is accepted, its items become `reserved`. Any other pending
  trade using those items is cancelled automatically.
- A trade is `completed` only when BOTH people confirm the handoff.
- Either side can cancel before completion, including "they didn't show up",
  which also creates a report. Reserved items go back to `available`.
- Ratings are hidden until both people rate or 7 days pass.
- Write tests for the trade state machine before building trade endpoints.

## Safety and Play Store requirements

These are required, not optional:

- Users accept the Terms and Community Guidelines before they can post.
- Report and block are available for users, posts, trades, reviews, and
  messages, clearly labeled, inside the app.
- Account deletion is available in the app and on a public web page, and it
  really deletes the user's data (not just deactivation).
- Email verification is required before proposing a trade.
- Never show a user's report count publicly.
- Safety copy says ratings reduce risk, they do not guarantee it.
- Collect only the data we need. Show city, never exact location.

## Design and UI

- Mobile first. Build the phone layout first, then tablet and desktop.
- Tap targets at least 44px, even when the icon is smaller.
- No hover-only interactions.
- Bottom navigation on mobile, sidebar on desktop.
- Use the named tokens in `src/styles/DESIGN.md` (`brand-plum`, `ink-600`,
  `line`, and so on), never raw hex in components. They match the Figma
  variables.
- Fonts: Lilita One for headings and the wordmark, Nunito for body and UI.
- Tone: playful and witty, not corporate.
- Check text contrast, especially light gray on cream.
- The mobile app uses native patterns, not web ones: a native tab bar, stack
  screens with swipe back, native bottom sheets, pull to refresh, haptics on
  key actions, and the keyboard pushing content up. It follows the phone's
  light or dark setting and safe areas.

## Code conventions

- Components: PascalCase, one component per file
- Hooks and utilities: camelCase
- Group backend code by feature: `src/server/trades`, `src/server/items`
- Secrets only in `.env.local` and Vercel env vars. Never commit them.
- The Supabase service role key is server-only. It must never appear in
  client code or in any file under `src/components/` or a client component.

## Git workflow

- One working branch per person, not a new branch per feature. Lhenna works
  on `frontend`. Tristan works on his own backend branch.
- Do not create new branches unless the owner of the work asks for one.
- Open a pull request from that branch into `main`. After it merges, update
  the branch from `main` and keep working on it.
- Do not push directly to `main`.

## Not in v1

- In-app payments, shipping, rentals, automatic pricing
- Formal dispute resolution beyond reports and ratings

## Open decisions (ask before building)

- App Store at launch or after (Apple Developer account is USD 99 a year)
- Followers
- Saved boards (vs a simple save)
- "Wanted near you" posts
- "Replies in ~1 hr", dark mode, weekly email digest
- Minimum user age

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Changes test
