# 🐼 Panda Pomodoro

[![CI](https://github.com/Sunnylin0320/pomodoro-app/actions/workflows/ci.yml/badge.svg)](https://github.com/Sunnylin0320/pomodoro-app/actions/workflows/ci.yml)

A Pomodoro timer with a panda who loves cheeseburgers. Built for two people to
focus together, one phase at a time.

**Live demo: [pomodoro-app-bay-nine.vercel.app](https://pomodoro-app-bay-nine.vercel.app/)**

📖 **[User guide](docs/user-guide.md)**: how to use the timer, stats, the AI weekly review and Focus together.

<p align="center">
  <img src="docs/screenshots/app.png" alt="The app: a panda waving next to a cheeseburger above a 25:00 timer and today's focus history" width="320">
</p>

## The story

The whole timer is one scene, driven by how much time is left.

<p align="center">
  <img src="docs/screenshots/story.png" alt="Three scenes: at sunset the panda sits next to a cheeseburger; at night it eats the burger; then it sleeps hugging the empty wrapper">
</p>

1. **Focus:** the sun sets while you work. The panda gets tired, and the cheeseburger waits on the grass.
2. **Break, first half:** you earned it. The panda eats the burger.
3. **Break, second half:** the panda falls asleep, hugging the empty wrapper.

## Features

New to the app? Start with the [user guide](docs/user-guide.md).

- 25 minute focus and 5 minute break, with start, pause, reset, and skip
- When time is up, the next mode waits for you, so a break never runs out unseen.
  A card shows what you just finished and starts the next session with one click
  (or Enter)
- A soft chime when a timer ends: down for "relax", up for "back to work"
- The browser tab shows the time left, so you can check it from another tab
- Name what you are working on, if you like, even after the timer has started;
  finished focus sessions are listed under "Today". Breaks don't ask for a name
- History and the running timer are saved in the browser. Reload or close the
  app and the countdown carries on; a session that ended while it was closed
  still counts
- Respects "reduce motion": the scene still changes, but nothing bounces or drifts
- Installable on a phone or desktop, and works offline after the first visit
- When a new version is out, it asks before reloading, and never during a session

### With an account (optional)

Logging in is optional. Without it, everything above works and history stays
on this device. With it:

- Focus sessions are saved to your account, so they follow you to other devices
- It still works offline: a finished session shows at once, marked "Not synced",
  and is sent when the connection comes back
- Stats: focus time per day for the last 7 or 30 days, counted in your own time zone
- After you log in, it offers to add the sessions this device saved before

On the live demo, Vercel passes `/api` on to the API on AWS Lambda, so the app
and the API share one origin and the login cookie is a first-party cookie.

### Focus together (duo mode)

No account needed, for either person.

- Press "Focus together", create a room, and share its 6-digit code or invite
  link (`/?room=482916`). A room takes two people and then nobody else
- One shared timer: either person can start, pause, reset, or skip, and both
  screens change at once
- Two pandas on the grass, in the same pose. If your partner's app goes away
  (closed, or a phone asleep), their panda fades and their name says "away"
- When a session ends, each person's own app chimes and saves it, to their
  account or their device, as when focusing alone. The room keeps no one's history
- Drops are expected: the app reconnects by itself and catches up

### Weekly review (AI)

With an account, press **Weekly review** under your stats. Claude reads the
totals of your last 7 days and writes a headline, two or three highlights, and
one suggestion for next week.

- One review per person every 7 days: pressing again shows the saved one
- A week with no focus gets a friendly message and no call to Claude
- Claude sees per-day totals and task names, never an email address or a name
- The card says the text was written by Claude (AI)

## Tech stack

| Tool | Why |
|---|---|
| React 19 + TypeScript | Components for the UI; types catch mistakes before the browser does |
| Vite | Fast dev server with instant reload, and a small production build |
| Tailwind CSS v4 | Styles next to the markup; custom animations are defined in one `@theme` block |
| Vitest | Same config as Vite, so tests run in milliseconds |
| oxlint | A fast linter. It caught a real bug (see below) |
| Express 5 + Drizzle ORM | The API, and type-safe SQL against PostgreSQL on Neon |
| Zod | One set of validation rules: the API checks requests and the web app checks forms with the same schemas |
| Anthropic SDK (Claude Opus 5.6) | Writes the weekly review, with structured outputs checked against a Zod schema |
| PGlite | PostgreSQL compiled to WebAssembly, so API tests run against a real database with no server |
| Docker + Lambda Web Adapter | One container image for the API; the adapter lets the plain Express server run on AWS Lambda |
| AWS: Lambda, ECR, Parameter Store, Budgets | The API in London, scaling to zero; a few cents a month |
| AWS API Gateway WebSocket API | Holds the duo mode sockets, so no server has to stay running |
| esbuild | Bundles the room Lambda into one file for AWS's Node.js runtime |
| GitHub Actions + OIDC | Tests, builds, and deploys the API with no AWS key stored in GitHub |
| vite-plugin-pwa (Workbox) | Generates the web app manifest and a service worker that caches the app for offline use |
| Vercel | Free hosting; every push to `main` deploys |

The scene and the chime use no image or sound files: the scene is hand-written
SVG, and the chime is synthesized with the Web Audio API. The only images are
the app icons, generated from the SVG favicon.

## Architecture

```mermaid
flowchart LR
    subgraph Browser["Browser or installed app"]
        App["React app"]
    end

    subgraph Vercel
        Static["Static files"]
        Rewrite["/api rewrite"]
    end

    subgraph AWS["AWS, London (eu-west-2)"]
        API["API Lambda<br/>Express in a container"]
        WS["API Gateway<br/>WebSocket API"]
        Room["Room Lambda<br/>Node.js, zip"]
        Params["Parameter Store"]
    end

    DB[("Neon PostgreSQL")]
    Claude["Claude API<br/>(Anthropic)"]

    App --> Static
    App -->|"REST, same origin"| Rewrite --> API
    App <-->|"WebSocket, in a room"| WS
    WS -->|"connect, message, disconnect"| Room
    Room -->|"send to sockets"| WS
    API --> DB
    Room --> DB
    Params -.->|"database URL"| API
    Params -.->|"database URL"| Room
    Params -.->|"Anthropic API key"| API
    API -->|"weekly review"| Claude
```

What happens when one person presses Start in a room:

1. The app sends `{"type":"start"}` over the room's WebSocket to API Gateway.
2. API Gateway calls the room Lambda with that message.
3. The room Lambda locks the room's row, applies "start" with the same pure
   timer functions the app uses, and saves the new end time.
4. It reads the room's open sockets and sends the new state to each, through
   API Gateway.
5. Both apps count down to the same end time, corrected for their own clocks.

Before that, each app asked the API for a one-time ticket and opened the
socket with it (see below).

## Design decisions

**The timer is pure functions.** `timer.ts` holds no clock of its own. Each
function takes the state and `now` and returns a new state, so tests pass in a
fixed time instead of waiting 25 minutes. A React hook (`useTimer`) is the only
place that reads the real clock.

**Two clocks, two jobs.** An interval refreshes the screen every few hundred
milliseconds. A separate one-off timeout fires exactly when the time is up and
plays the chime. The countdown is always computed from the end time, so a slow
or sleeping tab never makes the timer drift.

**The scene has no state of its own.** `PandaScene` only gets `mode`, `status`,
and `progress` (0 to 1). The sky color, the sun's position, and the panda's pose
are all pure functions of those, so the picture can never disagree with the
timer.

**Saved data is treated as untrusted.** History is stored in `localStorage`
under a versioned key (`panda-pomodoro:sessions:v1`). On load, every entry is
checked with a type guard, and broken data is ignored instead of crashing the
app. Storage is passed in as a parameter, so tests use a fake one.

**One set of rules for both sides.** Request shapes live in `packages/shared`
as Zod schemas. The API validates requests with them, and the sign-up form
checks its fields with the same ones, so the form and the server never disagree
about what is valid.

**Saving is idempotent, so retrying is always safe.** The web app gives every
focus session a UUID before sending it, and the API stores it with
`INSERT … ON CONFLICT DO NOTHING`, so a session sent twice is saved once. That
makes offline use simple: a finished session goes into an outbox in
`localStorage` (one per user) and shows at once; the outbox is sent when the app
opens, after each session, and when the connection comes back. Adding this
device's earlier sessions after login just moves them into the same outbox.

**Logins are rows in a table, not JWTs.** The cookie holds 32 random bytes and
the database keeps only their SHA-256 hash, so a leaked table cannot be used to
log in, and logging out takes effect at once. Passwords are hashed with Argon2id
from `node:crypto`, so there is no native add-on to build.

**Days are counted in your time zone.** Stats group sessions by day with
PostgreSQL's `AT TIME ZONE` and the browser's IANA zone name, such as
`Europe/London`, which also handles daylight saving time. Offsets like `+08:00`
are refused on purpose: PostgreSQL reads them with the sign flipped.

**The timer survives a closed app.** A running timer is saved as the moment it
ends, so restoring it needs no catch-up: the countdown is `endsAt - now` as
always. A session that ended while the app was closed shows its card and is
recorded at its real end time.

**Testing found a race.** When the app opened, an outbox send already in flight
could hide a session added a moment later. A send asked for during another now
runs once more afterwards, and the list is read again from storage before it is
shown.

**The linter found a bug.** oxlint flagged `Date.now()` being called while
rendering. Fixing it properly (reading the time from the timer hook) showed
that a session that had just finished was missing from "Today": the list was
filtered with an out-of-date time. Both are fixed.

**Updates never interrupt a session.** The service worker downloads a new
version in the background, but it only takes over when the user presses
"Reload", and that prompt waits until the timer is idle. An automatic reload
would reset a running timer. Testing this turned up a subtle bug: the plugin
only reloads the page for updates it finds in the first minute, so the hourly
update check never reloaded anything. The app now reloads on the browser's
standard `controllerchange` event instead.

**No AWS keys anywhere.** People sign in with an IAM user and MFA, and the AWS
CLI uses `aws login`, which keeps short-lived credentials. GitHub Actions trades
its OIDC token for a role that trusts only this repository's `main` branch and
may only push the API image and update the API function. The database password
and the Anthropic API key live in Parameter Store; Lambda gets only each
parameter's name and reads the value itself at start-up, so neither appears in
the Lambda settings or in CI.

**Rate limits that work on Lambda.** Lambda runs several copies of the API and
restarts them at any time, so counters in memory would be split and reset. The
counters are in PostgreSQL instead: one `INSERT … ON CONFLICT DO UPDATE` counts
an attempt atomically. Logins are counted per email, not per IP, because the
Lambda URL is public and a request sent to it directly can fake its IP address.

**Lambda needs a single-architecture image.** Docker adds attestation manifests
by default, which turn the image into a multi-architecture index, which Lambda
does not support, so the build turns them off. Images are tagged with the commit, and
ECR refuses to overwrite a tag, so rolling back is pointing Lambda at an older
tag.

**A session ends with no scheduler.** Lambda only runs while it handles an
event, so nothing on the server waits 25 minutes to end a session. The room
stores when the session ends, and every read or action first settles a timer
whose end has passed (`advanceIfFinished`). Both apps know the end time too, so
each one chimes on time by itself, even while reconnecting.

**WebSocket tickets.** A browser cannot put an `Authorization` header on a
WebSocket, so the token would have to go in the URL, where logs keep it.
Instead the app trades its room token for a ticket over REST, and opens the
socket with that. A ticket works once (it is deleted with `DELETE … RETURNING`
as it is used) and only for a minute.

**One codebase, two ways to ship it.** The HTTP API is a container image with
Lambda Web Adapter. That adapter does not handle API Gateway's WebSocket
events, so the room Lambda is a plain Node.js handler, bundled by esbuild into
one file. Both use the same TypeScript: the timer logic, the database schema,
and the room code. Each has its own IAM role, and only the room Lambda may send
to sockets.

**The room logic knows nothing about sockets.** `roomHub` decides what an
action does to the timer; `roomEvents` reads and writes the database and returns
"send this to these sockets". Only the outer layer sends. So the same code runs
behind API Gateway and behind a small local `ws` server for development, and the
tests need neither AWS nor a network.

**Two phones, one countdown.** Phone clocks can be seconds apart. Every room
state carries the server's clock, so each app keeps the difference and counts
down in server time. The buttons only send; the screen changes when the
server's answer arrives, so the two screens never show different guesses.

**Presence needs no table.** A member is online if they have a socket open, and
open sockets are already in `room_connections`. When a socket closes, or turns
out to be gone when the server sends to it, the partner is told.

**A 6-digit code, made safe enough.** A short number is easy to type and say
out loud, but there are only a million. So a room closes to new members once two
are in or after 30 minutes, codes come from `crypto.randomInt`, and failed joins
are rate limited per IP and for the whole site.

**The AI review is treated as an unreliable dependency.** Claude writes the
weekly review, but nothing else depends on it:

- **Its output has a fixed shape.** Structured outputs limit Claude to JSON
  that fits a Zod schema in `packages/shared`, and the SDK checks lengths the
  API can't enforce. A refusal, a cut-off answer, or a reply that fails the
  schema is thrown away, never shown.
- **The numbers come from code.** SQL adds up the week in the user's time zone,
  and the prompt gets totals already worked out. Claude only turns them into
  words, so it has nothing to miscount.
- **Task names are data, not instructions.** They are typed by users, so they
  go inside `<focus_data>` as JSON, with `<` escaped so a name can't close the
  tag, and the system prompt says to treat that block as data. Claude has no
  tools, so the worst a crafted task name can do is an odd sentence.
- **The cost has a ceiling.** One review per person every 7 days, saved in
  `ai_summaries` (a unique index keeps one copy even if two requests race); no
  call for an empty week; and a site-wide cap of 20 Claude calls a day, because
  per-person limits alone could be dodged by signing up many accounts. The
  Anthropic account is prepaid with auto-reload off, a hard stop AWS doesn't offer.
- **Failures are sorted.** Timeouts, rate limits, overload, spend limits and
  refusals become a 503 with `Retry-After` ("try again later"); the reason is
  only logged. A wrong API key stays a 500, so a setup mistake isn't hidden.
- **Tests never call the API.** The Claude client is passed into the app, so
  every test uses a fake one, and CI needs no key and spends nothing.

**No system notifications, on purpose.** I built system notifications, then
removed them. The chime already covers "time is up", a permission prompt adds
friction, and phones pause web apps in the background, so a reliable
notification would need Web Push from a server. A card inside the app does the
job with no permission at all.

The full design, with the requirements, data model, API, and the reasons
behind each choice, is in [docs/design.md](docs/design.md).

## Run it locally

You need Node.js 26 (see `.nvmrc`; with nvm, run `nvm use`). The API runs its
TypeScript directly with Node's built-in type stripping, so there is no build
step for it.

```bash
npm install         # installs every workspace
npm run dev         # http://localhost:5173
npm run dev:api     # http://localhost:3000/api/health
npm run dev:ws      # ws://localhost:8081, a local stand-in for API Gateway (duo mode)
npm test            # Vitest in watch mode, all workspaces
npm run lint        # oxlint
npm run typecheck   # type-check the API and the shared package
npm run build       # type-check and build the web app to apps/web/dist/
```

Run these from the repository root. They are passed on to the right workspace.

The API needs a PostgreSQL database. Copy `apps/api/.env.example` to
`apps/api/.env` and fill in your connection strings, then create the tables. `ANTHROPIC_API_KEY`
is optional: without it, everything works except the weekly review, which
answers "try again later".

```bash
npm run db:migrate -w @pomodoro/api    # apply the SQL migrations in apps/api/drizzle/
npm run db:generate -w @pomodoro/api   # after changing src/db/schema.ts: write a new migration
```

To try accounts, run `npm run dev` and `npm run dev:api` together: the web
app's dev server passes `/api` on to the API, so both share one origin and the
login cookie just works.

To try duo mode, also run `npm run dev:ws`, then open the app in a normal
window and a private one (tabs of one window share `localStorage`, so they
count as one person). Create a room in one and join it from the other.

In development, a "Scene preview" panel lets you move through every scene
without waiting for the timer.

### The API in Docker

The API also builds into a container image, the one AWS Lambda runs. Build it
from the repository root, since it needs `packages/shared` too:

```bash
docker build -f apps/api/Dockerfile -t pomodoro-api .
docker run --rm -p 8080:8080 --env-file apps/api/.env -e PORT=8080 pomodoro-api
```

Then open http://localhost:8080/api/health. The image runs with
`NODE_ENV=production`, so the login cookie is `Secure` and logging in needs
HTTPS; use `npm run dev:api` to try accounts locally.

### Deploying

- **Web app:** Vercel deploys every push to `main`.
- **API:** a push to `main` that changes the API runs
  [`deploy-api.yml`](.github/workflows/deploy-api.yml). It tests the API, builds
  the arm64 image, pushes it to Amazon ECR tagged with the commit, points the
  Lambda function at it, and checks `/api/health`. The same run bundles the
  room WebSocket Lambda with esbuild and uploads it as a zip. GitHub holds no
  AWS keys: the workflow signs in to AWS with GitHub's OIDC token, as a role
  that may only push this image and update these two functions.

## Project structure

A monorepo with npm workspaces, so the web app and the API share the timer
logic and the request schemas.

```
apps/web/src/           The React app
├── api/                API client: JSON, the login cookie, one error type
├── auth/               Who is logged in; form error messages
├── timer/              useTimer hook, tab title, saving and restoring the timer
├── rooms/              Duo mode: room calls, the reconnecting socket, the room timer hook
├── scene/              The SVG scene: sky, panda, cheeseburger, bamboo
├── history/            Focus sessions: localStorage, the outbox, sync with the API
├── stats/              Stats API call and the chart's bar sizes
├── sound/              The Web Audio chime
├── finish/             What the "time is up" card says
├── pwa/                Update prompt: when to offer a new version
└── components/         Timer controls, today's history, stats chart, account and room dialogs, prompts

apps/api/src/           The Express API
├── app.ts              Middleware and routes, without starting a server
├── server.ts           Starts the API on a port
├── config/env.ts       Environment variables, checked with Zod at startup
├── db/                 Drizzle schema (users, sessions, focus sessions, rooms, sockets) and the pool
├── lib/                Passwords, login sessions, cookies, request validation
├── middleware/         Errors in one shape, requireAuth, the Origin check
├── modules/            auth, focus-sessions, stats, rooms: routes and services, with tests
└── realtime/           Duo mode sockets: roomHub (timer actions), roomEvents (database),
                        lambda.ts (API Gateway) and devServer.ts (local)

packages/shared/src/    Code for both the web app and the API
├── timer.ts            Timer logic (pure functions)
├── format.ts           Milliseconds to "mm:ss"
├── roomMessages.ts     What the app and the room server say over the WebSocket
└── auth.ts, focusSessions.ts, stats.ts, rooms.ts    Zod schemas and types for the API
```

`@pomodoro/shared` is used straight from its TypeScript source, with no build
step. Tests sit next to the code they test (`*.test.ts`).

## Roadmap

- [x] **Phase 1:** solo timer, panda scene, sound, task names, history, deploy to Vercel
- [x] **Phase 2:** installable PWA: works offline, update prompt, "time is up" card
- [x] **Phase 3:** Express API, PostgreSQL (Neon), optional accounts, offline sync, stats, timer that survives a reload
- [x] **Phase 4:** Docker, AWS Lambda, secrets in Parameter Store, deploy from GitHub Actions with OIDC, rate limiting
- [x] **Phase 5:** duo mode: join with a 6-digit code or invite link, no account needed; one shared timer over API Gateway WebSocket; two pandas and presence
- [x] **AI weekly review:** Claude writes a short review of the last 7 days, with structured outputs, a 7-day cache, and spend limits
