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

Each place can say what it's like: **busy and public** or **small and intimate** (set it on the place). When you haven't said, two things stand in, marked as estimates: Google's place type (a park, museum or cinema is public), and the **public rating and review count you report** on the place (look it up on Google Maps and copy the stars and number of reviews). 1,000 reviews or more reads as popular; a bar or restaurant with fewer than 150 as likely small. With nothing to go on it stays unknown, and the data checks list the places with repeat visits that need a rating reported. A reported rating is your own note, so it's kept until you change it; the place page shows it with the date you noted it.

### Time zones

Every date stores the zone its times were entered in: the place's zone when Google knows it, otherwise the browser's. The date form reads and writes times in that zone and says so when it isn't yours ("Times are local to the place: Paris (GMT+1)"). Clashes and gaps compare absolute instants, so zones can never fake or hide one; only calendar questions (the same day? how many days between visits?) are answered in the date's own zone. Dates saved before zones were kept fall back to their place's zone, then the viewer's.

### Rules engine

`src/lib/rules` is a deterministic rules engine: no clock, network, randomness or language model, so the same facts always give the same findings in the same order. The server (`src/server/services/insights.ts`) reads dates, places and people from D1, measures the trips worth measuring (Google Routes, at most 12 per run, otherwise a straight-line estimate), and hands plain facts to the engine.

Every finding has the same shape:

| Field | Meaning |
| --- | --- |
| `type`, `rule` | Which rule fired, and its version (`schedule.overlap`, v1) |
| `subjects` | The date, place and person ids involved |
| `data` | The facts behind it: both dates with local times and zones, gaps, travel, previous and upcoming visits, how the place was classified |
| `severity` | `critical` needs fixing before it happens; `warning` is likely to cause a problem; `info` is worth knowing |
| `certainty` | `confirmed` follows from your own records; `estimated` relies on a model (the usual date length, a Google route, Google's description of a place); `uncertain` relies on a rough guess or missing data |
| `explanation` | The rule that fired and the numbers it used, in plain words |

| Rule | Fires when |
| --- | --- |
| `schedule.overlap` | Two dates that aren't cancelled overlap. Critical when explicit times prove it; a warning when it relies on the usual date length, or both dates are with the same person (probably entered twice) |
| `schedule.insufficient_travel` | The gap between consecutive dates is shorter than the trip between their places |
| `schedule.tight_transition` | The gap covers the trip but not the trip plus 15 minutes to get ready |
| `schedule.travel_unknown` | Dates under 90 minutes apart, but a place has no pin |
| `venue.repeat` | Other dates at the same saved place, before or after, with the days between them. A warning when someone else is there the same day, or within 30 days at a place known to be small and intimate |
| `venue.possible_repeat` | Dates at a place saved twice, or naming it only in free text |
| `data.*` | What stops the rules being sure: missing end times, pins or zones, unlinked places, duplicates, end times before start times, and places with repeat visits but no rating reported |

The date form's notes read from the engine, and two actions expose it directly: `insights.scan` (every finding for dates in a range) and `insights.health` (data readiness). `npm run rules:demo` prints what the engine finds in each test scenario.

#### Turning on Google Maps

1. In Google Cloud, enable **Places API (New)** and **Routes API**, and create an API key restricted to those two APIs.
2. Add `MAPS_API_KEY=...` to `.dev.vars` locally and to `.secrets` for deploys.

What goes to Google: the text you type into a place search, a rough location to bias results (your home base), and the pins of the two ends of a trip. People's names, notes and dates are never sent. Google's terms allow keeping a place ID forever but other content for at most 30 days, so the cron refreshes Google places (pin and types) after 25 days and drops what it can't refresh by day 30; the rules ignore anything older. Calls are capped at 600 an hour as a guard against runaway costs.

Cost: Place Details asks for the place's type and time zone, which bills each details call at Google's Pro rate (5,000 free a month). Ratings and review counts are never requested, since they would move every call to the Enterprise rate; you report those yourself.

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
| `npm test` | Unit tests for the rules engine, time zones, place matching, distances and the Google client |
| `npm run rules:demo` | Runs the rules scenarios and prints every finding |
| `npm run build` | Production build |
| `npm run preview` | Run the production build locally. It uses production bindings, so it gets its own empty local D1 database; use `npm run dev` day to day |
| `npm run db:generate` | Generate a migration after editing `src/server/db/schema.ts` |
| `npm run generate-types` | Regenerate binding types into `.cloudflare/types` |

## Deploy

The live Worker is `cms`, deployed by Cloudflare Workers Builds from `main` (`npx cf deploy --prebuilt`). Its D1 database and KV namespaces already exist, so `cloudflare.config.ts` binds them by ID (`PRODUCTION`): a deploy attaches to the live data instead of provisioning new, empty resources, and Workers Builds aborts any deploy whose bindings differ from the live Worker's. If those resources are ever replaced, update the IDs there (and in `db:migrate:remote` in `package.json`).

Deploys don't run database migrations. When a change adds a migration, apply it to the live database before (or right after) the deploy that needs it, with a Time Travel bookmark to roll back to:

```sh
npx cf auth login
npx cf d1 time-travel get-bookmark 92d36904-a289-4d2e-bb37-0737acf7047a
npm run db:migrate:remote
```

To deploy from your own machine instead: `npx cf deploy --secrets-file .secrets` (`.secrets` holds `APP_PASSWORD=...` and optionally `MAPS_API_KEY=...`).

Locally, D1 uses a fixed placeholder ID (see `LOCAL_D1_ID` in `cloudflare.config.ts`) and KV is simulated, so nothing local touches production.

### Migrations without losing data

Before applying migrations to a database with real data in it, take a Time Travel bookmark so you can roll back:

```sh
npx cf d1 time-travel get-bookmark <database-id>
npx cf d1 migrations apply <database-id>
# if anything looks wrong: npx cf d1 time-travel restore <database-id> --bookmark <bookmark>
```

The production database ID is in `PRODUCTION.d1` in `cloudflare.config.ts`.

Keep migrations additive: new tables, new nullable columns and new indexes. D1 always enforces foreign keys and `PRAGMA defer_foreign_keys` does not stop `ON DELETE CASCADE`, so a migration that rebuilds `people` or `outings` (which drizzle-kit generates for some changes) would silently delete every date and reminder hanging off them. Read each generated SQL file before applying it.

## Layout

```
src/
  worker.ts                 Worker entry: Astro handler, /live socket, cron, exports ReminderHub
  middleware.ts             Passphrase gate for every page, action and photo
  actions/index.ts          The API (Astro Actions), validated with shared Zod schemas
  server/
    db/schema.ts            Drizzle schema
    services/               People, dates, places, rules retrieval (insights), history, settings, reminders and stats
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
  lib/                      Domain vocabulary, schemas, query keys, formatting and time zones
    rules/                  The deterministic rules engine: findings for schedules, places and data
migrations/                 SQL migrations generated by drizzle-kit (reviewed by hand)
scripts/seed.mjs            Fictional seed data for local development
tests/                      Vitest unit tests for the pure modules
```

Product context lives in [PRODUCT.md](PRODUCT.md).
