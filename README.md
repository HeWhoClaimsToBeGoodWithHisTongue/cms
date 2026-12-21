# Rolodex

A private little black book: a single-user dating CRM that runs entirely on Cloudflare Workers.

- **Today**: the next date as a matchbook cover, whoever has gone quiet, dates waiting for a rating, recent dates, and who's on deck.
- **People**: a searchable, sortable table (a list on phones) with stage filters and an archive.
- **Person**: photo, stage, notes, details, reminders, every date with them, and a history of stage moves and chats.
- **Places**: every venue you've been to, who you took there and how it went. Duplicates are caught before they're saved, and a Tidy up screen links older dates to the places their titles name.
- **Planning a date**: pick a place (saved, from Google Maps, or plain text), set an end time if you like, and get quiet notes about clashes, tight gaps between dates (with travel time), who else you've been there with, and how far it is from home.
- **Board**: a drag-and-drop pipeline from Matched to Exclusive, with Ghosted and Ended as exits. Ghosted records who went quiet (they ghosted you, or you ghosted them), and Stats counts each side separately.
- **Calendar**: a month of dates and reminders, with an agenda for the selected day.
- **Stats**: dates per month, ratings, the funnel, where matches come from, and the best company.
- **Reminders**: fire before planned dates and after N quiet days, arriving live in any open tab.

## Stack

| Piece | What it does here |
| --- | --- |
| [Astro 7](https://astro.build) + `@astrojs/cloudflare` | Pages, middleware, sessions and the typed Actions API |
| React 19 islands + [shadcn/ui](https://ui.shadcn.com) | The interface (radix-nova preset, Tailwind 4) |
| TanStack Query / Table / Form | Data fetching and cache, the people table, every form |
| **D1** + Drizzle | People, dates (`outings`), places (`venues`), reminders, person history (`person_events`) and settings |
| **R2** | Profile photos, served through an authenticated route |
| **KV** | Astro sessions (`SESSION`); stats cache, login rate limit and one-time WebSocket tickets (`CACHE`) |
| **Durable Object** `ReminderHub` | Owns the reminder alarm and fans live updates out to open tabs over hibernatable WebSockets |
| Cron trigger | Every 30 minutes, re-arms the reminder alarm and refreshes ageing Google pins |
| Google Maps Platform (optional) | Place search (Places API (New)) and travel times (Routes API), called only from the server |

Configuration lives in [`cloudflare.config.ts`](cloudflare.config.ts) (the `cf` CLI's typed config) rather than a Wrangler file.

### How reminders work

Every reminder is a row in D1 with a `due_at`. Whenever reminders change, the Worker asks the `ReminderHub` Durable Object to point its single alarm at the earliest pending one. When the alarm fires, the object marks due reminders as fired, pushes them to every connected tab (shown as toasts and in the bell), and re-arms for the next one. Browsers connect to `/live` with a single-use ticket issued to a signed-in session, so the socket never needs the session cookie.

### Places, pins and travel times

A place is recognised as the same place by its Google place ID when it has one, otherwise by its name (case, accents, punctuation and "the" don't matter) and distance: the same name within 250 m is "likely the same", a similar name within 150 m too, and the same name up to 2 km away is flagged as "maybe another branch". Rolodex only ever suggests; merging is always your call, and a merged place keeps the other name as an alias.

Travel times need a pin at both ends. Without Google they are labelled rough estimates (straight-line distance plus a third, at a typical city speed for your travel mode). With Google they come from real routes and are cached for an hour.

#### Turning on Google Maps

1. In Google Cloud, enable **Places API (New)** and **Routes API**, and create an API key restricted to those two APIs.
2. Add `MAPS_API_KEY=...` to `.dev.vars` locally and to `.secrets` for deploys.

What goes to Google: the text you type into a place search, a rough location to bias results (your home base), and the pins of the two ends of a trip. People's names, notes and dates are never sent. Google's terms allow keeping a place ID forever but its coordinates for 30 days, so the cron refreshes Google pins after 25 days and drops any it can't refresh by day 30. Calls are capped at 600 an hour as a guard against runaway costs.

## Run it locally

Needs Node 22.23 or newer.

```sh
npm install
printf 'APP_PASSWORD=choose-a-passphrase\n' > .dev.vars
npm run db:migrate:local   # create or update the local D1 tables (run again after pulling new migrations)
npm run db:seed:local      # optional: fictional people, dates and places (wipes local data except settings, shows a "Sample data" marker)
npm run dev
```

Open the URL it prints and sign in with your passphrase. Money is shown in Indian rupees unless you set `PUBLIC_CURRENCY` (an ISO code such as `USD`, `GBP` or `EUR`) when you run or build: `PUBLIC_CURRENCY=USD npm run build`. Local D1, R2, KV and Durable Object state lives in `.cloudflare/state`.

Useful scripts:

| Script | Does |
| --- | --- |
| `npm run check` | Type-check Astro, TypeScript and React |
| `npm test` | Unit tests for place matching, distances, schedule windows and the Google client |
| `npm run build` | Production build |
| `npm run preview` | Run the production build locally. It uses production bindings, so it gets its own empty local D1 database; use `npm run dev` day to day |
| `npm run db:generate` | Generate a migration after editing `src/server/db/schema.ts` |
| `npm run generate-types` | Regenerate binding types into `.cloudflare/types` |

## Deploy

```sh
npx cf auth login
npx cf deploy --secrets-file .secrets   # .secrets holds APP_PASSWORD=...
```

`cf deploy` provisions the D1 database, R2 bucket and KV namespaces on first deploy. Then apply migrations to the remote database, using the ID from `npx cf d1 list`:

```sh
npx cf d1 migrations apply <database-id>
```

Locally, D1 uses a fixed placeholder ID (see `LOCAL_D1_ID` in `cloudflare.config.ts`); production provisions by name.

### Migrations without losing data

Before applying migrations to a database with real data in it, take a Time Travel bookmark so you can roll back:

```sh
npx cf d1 time-travel get-bookmark <database-id>
npx cf d1 migrations apply <database-id>
# if anything looks wrong: npx cf d1 time-travel restore <database-id> --bookmark <bookmark>
```

Keep migrations additive: new tables, new nullable columns and new indexes. D1 always enforces foreign keys and `PRAGMA defer_foreign_keys` does not stop `ON DELETE CASCADE`, so a migration that rebuilds `people` or `outings` (which drizzle-kit generates for some changes) would silently delete every date and reminder hanging off them. Read each generated SQL file before applying it.

## Layout

```
src/
  worker.ts                 Worker entry: Astro handler, /live socket, cron, exports ReminderHub
  middleware.ts             Passphrase gate for every page, action and photo
  actions/index.ts          The API (Astro Actions), validated with shared Zod schemas
  server/
    db/schema.ts            Drizzle schema
    services/               People, dates, places, schedule checks, history, settings, reminders and stats
    maps/                   Google Places and Routes client, call cap and travel-time cache
    hub.ts                  The ReminderHub Durable Object
    live.ts                 Live tickets, broadcast helpers and the stats cache
    auth.ts                 Passphrase check and login throttle
  pages/                    Astro routes; each renders one client-only React page
  components/
    pages/                  One React component per screen
    app/                    Shell, quick-add menu, reminder inbox and forms
    places/                 Place picker, schedule notes, place and home sheets
    rolodex/                Matchbook, match rating, stage tag, avatar
    ui/                     shadcn/ui components
  lib/                      Domain vocabulary, schemas, query keys and formatting
migrations/                 SQL migrations generated by drizzle-kit (reviewed by hand)
scripts/seed.mjs            Fictional seed data for local development
tests/                      Vitest unit tests for the pure modules
```

Product context lives in [PRODUCT.md](PRODUCT.md).
