# Ghoomlo web app

The multi-user Ghoomlo product: accounts, a household profile, trips with blocked and flexible dates, and an AI-drafted day-by-day plan with every unverified detail labelled.

Built with Next.js (App Router), Postgres, and Drizzle. Plans are drafted through the Anthropic API.

## Run it locally

You need Node 22+ and Postgres 16+.

```bash
docker compose up -d        # from the repo root: starts Postgres with dev and test databases
cd web
cp .env.example .env.local  # then add ANTHROPIC_API_KEY to draft real plans
npm install
npm run db:migrate
npm run dev
```

Open http://localhost:3000. Without `ANTHROPIC_API_KEY` everything works except drafting a plan; the trip page says so.

To work on the plan screen without a key, attach placeholder content to a trip:

```bash
node --env-file=.env.local scripts/dev-sample-plan.mjs <trip-id>
```

## Deploy

`render.yaml` at the repo root describes the Render web service. The database is a Supabase project (free plan, a US West region near Render's Oregon servers): set `DATABASE_URL` in Render to its **Session pooler** connection string. The direct connection is IPv6-only, which Render cannot reach. `npm run start:prod` applies migrations and then starts the server, so any Node host with a `DATABASE_URL` works the same way.

Supabase connections are always encrypted and checked against Supabase's root certificate (see `lib/db/pg-config.mjs`). For other hosts, `DATABASE_SSL=require` turns on a verified encrypted connection, and `DATABASE_SSL=no-verify` encrypts without checking the certificate (a last resort if verification fails).

## Checks

```bash
npm test          # unit and database tests; uses TEST_DATABASE_URL and wipes it
npm run typecheck
npm run lint
npm run build
```

## Layout

| Path | What lives there |
|---|---|
| `app/` | Pages, server actions (`app/actions/`), and the data-export route |
| `components/` | Forms and shared UI |
| `lib/db/` | Schema and connection; migrations are generated into `drizzle/` |
| `lib/data/` | All database access. Every function takes the owner's user id and filters on it |
| `lib/auth/` | Password hashing (scrypt) and cookie sessions stored hashed in Postgres |
| `lib/itinerary/` | Prompt, output schema, the plan-drafting call, and the free-text reader |
| `lib/ideas.ts` | The sample plans shown on the home page |
| `images/` | Destination photos and their sources (`images/README.md`); `lib/photos.ts` maps them to destinations |
| `lib/geo.ts`, `lib/geocode.ts` | Place search for map pins (OpenStreetMap Nominatim), cached in Postgres |
| `lib/dates.ts` | Blocked-date clash detection and nearby feasible windows |
| `tests/` | Vitest suites, including cross-account isolation |

After changing `lib/db/schema.ts`, run `npm run db:generate` and commit the new file in `drizzle/`.

## Fare watch

A public one-screen sign-up at `/fare-watch` (no account needed): pick a city, pick a school from that city's list (or type one), tap up to five destination cards, and enter an email. Every sign-up is watched for all school breaks. People can stop and delete their details from the link shown at sign-up.

- City and school lists are in `lib/schools.ts`: a starter list of well-known schools, not a ranking. School holiday dates are not stored; add them only from each school's own published calendar.
- Destination cards and their photos are in `lib/fare-watch.ts` (`DESTINATIONS`) and `lib/photos.ts`.
- Step 3 shows a twelve-month calendar of travel windows (`lib/windows.ts`, `components/YearCalendar.tsx`). Windows come from, in order of preference: the school's own published breaks (`data/school-holidays.json`, gathered by `tools/school-calendars`); state school breaks as reported in the news (`data/state-school-calendars.json`, shown only when the school's own dates are unknown); and long weekends built from the central government holiday list (`data/public-holidays.json`). Parents tick windows or add their own dates (on a card or by tapping two days in the calendar pop-up); alerts carry travel dates and only reach people whose windows fit. Cards are themed by holiday (`lib/theme.ts`) and carry weather tips (`lib/suggest.ts`) built from `data/climate.json`, which `tools/climate/build_climate.py` makes from NASA POWER monthly averages. Mountain places read far too cold in that data and are excluded from tips.

- `/admin/fare-watch` lists sign-ups, lets an admin record a fare they have seen, shows who matches it, and gives ready-to-send email text and a recipient list. It is visible only to signed-in accounts whose email is in `ADMIN_EMAILS`; create the account before listing its email.
- `/go/<code>` is the tracked link in each alert: it records the open and redirects to the booking link. Adding `?s=<token>` (as the recipient download does) records which subscriber opened it.
- Nothing is sent automatically. Sending email needs a provider and a domain; SMS and WhatsApp need registration. Phone numbers are not collected until they can be used.

## Maps

Each plan day shows a real map (Leaflet on OpenStreetMap tiles, restyled to look hand-drawn) with a numbered pin for every place the search could find near the destination. Places it cannot find, or finds implausibly far away, get no pin.

- AI-drafted plans are looked up when drafted, about one second per place, and results are cached in the `geocodes` table.
- Sample plans use coordinates committed in `lib/idea-locations.json`. After editing `lib/ideas.ts`, run `npx tsx scripts/geocode-ideas.ts` and check the printed matches.
- Set `GEOCODING=off` to skip lookups.
- The public OpenStreetMap search and tile servers are for light use only. Move both to a paid provider before launch traffic; the search is isolated in `searchNominatim` and the tile URL in `components/DayMap.tsx`.

## Product rules the code enforces

- Sample plans show no prices and are labelled as samples, not as AI drafts or verified plans.
- A plan never claims to be verified. Places carry a "not verified" badge, costs and durations an "estimate" badge, and each plan lists what to confirm.
- The app never invents links. The only outbound link is a Google Maps search for a place name.
- Map pins come only from a place search, never from the model, and the map says they may be off.
- A plan cannot be drafted for dates that include a day the traveller marked unavailable.
- Travellers are stored as age groups only. Users can download or delete everything from the Account page.
