# pomodoro-app — Design

A focus app for two. Each person can run a Pomodoro timer alone, or invite a
partner so both timers count down together. The UI is a single scene: a panda
in a field who loves cheeseburgers. During focus the sun sets, the panda slowly
lies down, and a cheeseburger waits on the grass. During the break the moon
comes out: the panda eats the burger, then falls asleep hugging the wrapper.

> Status: living document, last updated 2026-11-30. Items marked
> **(proposed)** are decided in the phase noted next to them.

## Contents

**Part 1 — What we are building**

1. [Goals and non-goals](#1-goals-and-non-goals)
2. [Constraints](#2-constraints)
3. [Functional requirements](#3-functional-requirements)
4. [Non-functional requirements](#4-non-functional-requirements)
5. [Capacity estimation](#5-capacity-estimation)

**Part 2 — How it works**

6. [Tech stack](#6-tech-stack)
7. [System context](#7-system-context)
8. [Architecture and deployment](#8-architecture-and-deployment)
9. [Component design](#9-component-design)
10. [Data model](#10-data-model)
11. [API](#11-api)
12. [Key flows](#12-key-flows)

**Part 3 — Keeping it safe, running, and cheap**

13. [Security](#13-security)
14. [Reliability and failure modes](#14-reliability-and-failure-modes)
15. [Observability](#15-observability)
16. [Environments and CI/CD](#16-environments-and-cicd)
17. [Cost](#17-cost)

**Part 4 — Decisions and plan**

18. [Key design decisions](#18-key-design-decisions)
19. [Open decisions and risks](#19-open-decisions-and-risks)
20. [Delivery plan](#20-delivery-plan)
21. [References](#21-references)

---

# Part 1 — What we are building

## 1. Goals and non-goals

### Problem

Focusing alone is hard. Focusing next to someone, even remotely, helps. Two
people who want to study or work "together" need a shared timer that shows,
at a glance, whether the other person is focusing or resting.

### Users

| User | What they need |
|---|---|
| The two owners | A daily, reliable timer for solo and shared focus sessions, with stats. |
| Portfolio visitors | To try the app in one click, without signing up, and see duo mode working. |

### Goals

- A delightful solo Pomodoro timer, built around the panda day and night scene.
- Accounts, history, and stats.
- A duo mode where two people share one synced timer.
- One-click guest trial for portfolio visitors.
- Running cost of $0 per month, a few dollars at most.
- A codebase that shows good engineering practice: tests, CI/CD, and documented design decisions.

### Non-goals

- More than two people in a room.
- Native iOS or Android apps. The app is a PWA instead.
- Custom timer lengths in the first release. Focus is 25 minutes and a break is 5.
- Chat, video, or audio between members.
- Payments or any commercial use.

## 2. Constraints

| Type | Constraint |
|---|---|
| Budget | $0 per month target. Only free tiers, with billing alerts on every platform. |
| Time | Phases 1–5 finished by 2026-12-05. |
| Team | One developer, learning TypeScript, React, and the cloud tools along the way. |
| Repository | Public on GitHub. No secrets may ever be committed. |
| Hosting | Vercel Hobby for the frontend, which is for personal, non-commercial use only. AWS Lambda for the backend, in the London region (`eu-west-2`). Neon for PostgreSQL, also in London. |
| Language | One language end to end: TypeScript on Node.js. |
| Content | All UI text, code, and documentation are in English. |

## 3. Functional requirements

### Timer (phase 1)

| ID | Requirement |
|---|---|
| FR-1 | A user can start, pause, resume, reset, and skip a timer. |
| FR-2 | Focus lasts 25 minutes and a break lasts 5 minutes. |
| FR-3 | When time is up, the timer switches to the other mode and waits for the user to press Start. |
| FR-4 | A sound plays when a timer ends. |
| FR-5 | The browser tab title shows the remaining time and mode. |
| FR-6 | A user can enter a task name for the current focus. |
| FR-7 | Completed focus sessions are saved and survive a page reload. |
| FR-33 | The timer and task name survive a reload or a closed app. A running timer keeps counting down; a session that ended while the app was closed shows its card and is recorded at its real end time. (Added in phase 3.) |

### Panda scene (phase 1)

| ID | Requirement |
|---|---|
| FR-8 | During focus, the sky goes from day to dusk and the sun sets as time passes. |
| FR-9 | During focus, the panda goes from standing to sitting to lying down, next to a cheeseburger. |
| FR-10 | During a break, it is night and the moon is out. The panda eats the cheeseburger in the first half, then sleeps hugging the empty wrapper. |
| FR-11 | When paused, the scene freezes and shows a paused indicator. |

### Installable app (phase 2)

| ID | Requirement |
|---|---|
| FR-12 | The app can be installed on desktop and mobile. |
| FR-13 | The solo timer works offline. |
| FR-14 | When a timer ends, a card says what finished and starts the next session in one click. This replaced system notifications, which were dropped (see [Key design decisions](#18-key-design-decisions)). |

### Accounts and stats (phase 3)

| ID | Requirement |
|---|---|
| FR-15 | A user can sign up, log in, and log out. Logging in is optional: without it, sessions stay on this device. |
| FR-16 | Focus sessions are saved to the user's account. |
| FR-17 | A user can see their stats: focus time per day and per week, and completed sessions. |
| FR-18 | A user only sees their own data. |
| FR-34 | Saving works offline: a finished session shows at once and is sent when the connection comes back. |
| FR-35 | After logging in, the app offers to add the sessions this device saved before. It asks, because a shared device may hold someone else's sessions. |

### Guest trial (phase 4, may be cut down)

Duo mode no longer needs an account (2026-12-07), so a visitor can try it with
two tabs and no guest account. The guest trial is now only for trying stats
with demo data, and may be cut down or dropped in phase 4.

| ID | Requirement |
|---|---|
| FR-19 | A visitor can try the app with one click, without signing up. |
| FR-20 | A guest account comes with demo data. |
| FR-21 | Guest accounts and their data are deleted automatically after 3 days. |
| FR-22 | ~~Guests see a hint: open a second tab to try duo mode.~~ Anyone can: duo mode needs no account. |
| FR-23 | ~~Guests cannot invite or join real accounts.~~ Dropped: rooms are joined by code, not by account. |

### Duo mode (phase 5)

| ID | Requirement |
|---|---|
| FR-24 | Anyone can create a room and get an invite link and code, without logging in. |
| FR-25 | Another person can join the room with the link or code, also without logging in. A room holds at most two people. |
| FR-26 | Both members see the same countdown, in sync. |
| FR-27 | Either member can start, pause, reset, or skip the shared timer. |
| FR-28 | Each member sees the other's status: focusing, on a break, or away. |
| FR-29 | The scene shows two pandas, one for each member. |
| FR-30 | The real-time connection opens only while in a room and closes when the user leaves. |
| FR-36 | Each member's finished sessions are recorded by their own app, the same way as solo: to their account if logged in, otherwise on their device. The room holds no one's history. |

### Extras (phase 6)

| ID | Requirement |
|---|---|
| FR-31 | Users can add each other as friends. |
| FR-32 | Friends can set a shared weekly goal, for example 20 focus hours. |

## 4. Non-functional requirements

| Area | Requirement |
|---|---|
| Cost | Cloud cost targets $0 per month, a few dollars at most. Billing alerts are set on every platform. |
| Cost | The backend runs only while it handles a request (AWS Lambda), so there is no server to pay for while idle. |
| Cost | WebSocket connections exist only during duo sessions. |
| Timer accuracy | The countdown stays within 1 second of real time, even in a background tab. It is computed from an end timestamp, not by counting ticks. |
| Sync accuracy | In duo mode, both members' countdowns differ by less than 1 second. |
| Performance | The frontend bundle stays under 150 KB gzipped. The solo timer never waits for the backend. |
| Availability | Backend cold starts are expected. The UI shows a loading state instead of failing. |
| Offline | The solo timer works without a network connection once installed. |
| Security | No secrets in the repository. Configuration comes from environment variables and AWS Systems Manager Parameter Store. An `.env.example` documents them. |
| Security | Passwords are hashed with Argon2id. Auth tokens are not readable by JavaScript. |
| Security | Every query is scoped to the current user. Room state is visible to room members only. |
| Security | Public endpoints are rate limited, with stricter limits on login, sign-up, and guest creation. |
| Privacy | Guest data is deleted after 3 days. Only the data the app needs is stored. |
| Accessibility | All controls work with a keyboard and have labels. Animations respect `prefers-reduced-motion`. Text meets WCAG AA contrast. |
| Responsiveness | The layout works from a 360 px wide phone up to a desktop. |
| Maintainability | Business logic is pure and unit tested. CI runs lint, type checks, and tests on every push. |

## 5. Capacity estimation

The app is small on purpose. These rough numbers explain why the
architecture does not need caches, queues, or a server that runs all the time.

### Users

| Who | Estimate |
|---|---|
| Owners | 2 daily users |
| Portfolio visitors | Up to about 50 a day at peak, most of them as guests |

### Requests

| Item | Estimate |
|---|---|
| REST calls per active user per day | About 50: log in, load stats, save around 10 focus sessions |
| REST calls per month | 100 users × 50 × 30 ≈ **150,000** |
| Peak load | A few requests per second |

### Duo mode

| Item | Estimate |
|---|---|
| Owners' duo time | About 2 hours a day |
| WebSocket connections | 2 per room, each sending a message every few seconds at most |
| Connection minutes | 2 connections × 120 minutes × 30 days ≈ **7,200 a month** |
| WebSocket messages | Keep-alive pings every 5 minutes, plus timer actions and their broadcasts ≈ **3,000 a month** |

API Gateway holds the open connections, not our code. We pay per connection
minute and per message, and Lambda only runs when a message arrives. An open
socket does not keep a server busy (see [Cost](#17-cost)).

### Database

| Item | Estimate |
|---|---|
| Focus sessions per year | 2 users × 12 a day × 365 ≈ 9,000 rows |
| Row size | About 200 bytes |
| Storage after one year | Well under 10 MB, plus small guest data that is deleted after 3 days |
| Active compute | A few hours a day. Neon suspends the database after 5 minutes of inactivity. |

### Frontend traffic

| Item | Estimate |
|---|---|
| First load | About 100 KB gzipped, then cached by the service worker |
| Monthly transfer | 1,000 visits × 100 KB ≈ 100 MB |

**Conclusion:** every number is far below the free tiers. A few requests per
second fit easily in Lambda, and nothing needs to run between requests.

---

# Part 2 — How it works

## 6. Tech stack

| Phase | Tool | Purpose |
|---|---|---|
| 1 | Node.js + npm | Run the toolchain and manage packages |
| 1 | TypeScript | Type-safe JavaScript, on both frontend and backend |
| 1 | React | UI components |
| 1 | Vite | Dev server with hot reload, production bundler |
| 1 | Tailwind CSS v4 | Utility-first styling |
| 1 | SVG + CSS transitions | The panda day and night scene and its animations |
| 1 | Vitest | Unit tests |
| 1 | oxlint | Fast linter for TypeScript and React |
| 1 | localStorage | Save tasks and history in the browser (phase 1 only) |
| 1 | Git + GitHub | Version control and public repository |
| 1 | Vercel (Hobby) | Host the frontend, auto-deploy on every push |
| 2 | vite-plugin-pwa (Workbox) | Generate the web app manifest and service worker |
| 2 | `<dialog>` element | The "time is up" card: the browser handles focus, Escape, and the inert background |
| 3 | npm workspaces | One repository with frontend, backend, and shared code |
| 3 | Express | REST API framework |
| 3 | Zod | Validate requests and responses, shared by frontend and backend |
| 3 | Drizzle ORM + drizzle-kit | Type-safe SQL and generated SQL migrations |
| 3 | PGlite | PostgreSQL in WebAssembly, so API tests run against a real database |
| 3 | PostgreSQL on Neon | Managed database, free tier |
| 3 | Argon2id | Password hashing |
| 3 | Supertest | HTTP tests for the Express API |
| 5 | React Router **(proposed)** | Invite links to a room. Phase 3 used dialogs instead: login and sign-up open over the timer, so a running session is never left |
| 4 | Docker | Package the backend as a container image |
| 4 | AWS Lambda + Lambda Web Adapter | Run the Express container per request, with no server to manage |
| 4 | Lambda function URL | The backend's HTTPS endpoint, with no API gateway in front |
| 4 | Amazon ECR | Store backend container images |
| 4 | AWS Systems Manager Parameter Store | Store the database URL and signing keys |
| 4 | Amazon CloudWatch | Logs and metrics |
| 4 | AWS Budgets | Billing alerts |
| 4 | GitHub Actions | CI (lint, test, build) and CD (deploy), signed in to AWS with OIDC |
| 4 | Helmet | Secure HTTP headers |
| 4 | express-rate-limit | Rate limiting |
| 4 | pino **(proposed)** | Structured JSON logs |
| 5 | API Gateway WebSocket API | Hold duo mode connections and call Lambda for each message |
| 5 | `ws` | A local WebSocket server for development only |
| 6 | Playwright | End-to-end tests, including two-tab duo mode |
| 6 | Terraform | Infrastructure as code |
| 6 | Sentry | Error tracking for frontend and backend |

## 7. System context

The highest-level view: the system as one box, the people who use it, and
the outside services it depends on.

```mermaid
flowchart TB
    Owners(["Owners<br/>daily solo and duo focus"])
    Visitors(["Portfolio visitors<br/>one-click guest trial"])

    System["pomodoro-app<br/>focus timer for two"]

    GitHub["GitHub<br/>code, CI/CD, scheduled jobs"]
    Vercel["Vercel<br/>frontend hosting"]
    AWS["AWS<br/>backend hosting, WebSocket, secrets"]
    Neon["Neon<br/>PostgreSQL"]

    Owners -->|"use"| System
    Visitors -->|"try"| System
    System -->|"served by"| Vercel
    System -->|"runs on"| AWS
    System -->|"stores data in"| Neon
    GitHub -->|"builds and deploys"| System
```

## 8. Architecture and deployment

```mermaid
flowchart LR
    subgraph Client["Browser or installed PWA"]
        UI["React app"]
        SW["Service worker"]
        LS[("localStorage")]
    end

    subgraph Vercel["Vercel"]
        Static["Static files"]
        Rewrite["/api/* rewrite"]
    end

    subgraph AWS["AWS (eu-west-2, London)"]
        API["Express API on Lambda<br/>function URL"]
        WSG["API Gateway<br/>WebSocket API"]
        WSL["Room Lambda<br/>connect, message, disconnect"]
        Params["Parameter Store"]
        Registry["Amazon ECR"]
    end

    DB[("Neon PostgreSQL")]

    subgraph GitHub["GitHub"]
        Repo["Repository"]
        Actions["GitHub Actions"]
    end

    UI --> Static
    UI -->|"REST, same origin"| Rewrite
    Rewrite -->|"proxy"| API
    UI <-->|"WebSocket, duo mode only"| WSG
    WSG -->|"invoke"| WSL
    WSL -->|"send to connections"| WSG
    SW -.->|"cache"| Static
    UI -.-> LS
    API --> DB
    WSL --> DB
    Params -.-> API
    Params -.-> WSL
    Repo -->|"push"| Actions
    Repo -->|"auto deploy"| Vercel
    Actions -->|"image"| Registry
    Registry -->|"deploy"| API
    Registry -->|"deploy"| WSL
    Actions -->|"scheduled guest cleanup"| API
```

How it fits together:

- **Phases 1–2** use only the left side: the React app, the service worker,
  and localStorage, hosted on Vercel.
- **REST calls** go to `/api/*` on the same domain as the frontend. Vercel
  forwards them to the Lambda function URL. Because the browser sees one
  origin, the auth cookie is a first-party cookie and CORS is not needed.
- **The Express app runs on Lambda unchanged.** Lambda Web Adapter, added to
  the Docker image, turns each Lambda invocation into a normal HTTP request to
  Express. The same image runs locally with `docker run`.
- **WebSocket** connects straight to API Gateway. Vercel's docs do not say
  that external rewrites proxy WebSocket upgrades, so we do not rely on it.
  Because the socket goes to a different domain, the auth cookie is not sent.
  Instead, the client first gets a short-lived ticket over REST, then opens the
  socket with it.
- **API Gateway holds the sockets, Lambda holds no state.** For each connect,
  message, and disconnect, API Gateway invokes a small room Lambda. It saves
  the connection id in the database, applies the timer action, and sends the
  new state to every connection in the room through API Gateway.
- **Guest cleanup** runs on a schedule and deletes expired guests.

### Why AWS for the backend

We compared the services that can run an Express backend for $0, or close to
it, for as long as the portfolio is online (checked 2026-11-27, see
[References](#21-references)).

| | AWS Lambda | Google Cloud Run | Azure Container Apps |
|---|---|---|---|
| Runs our Express container | Yes, with Lambda Web Adapter | Yes | Yes |
| Costs nothing while idle | Yes | Yes | Yes |
| Free every month, with no end date | 1 million requests and 400,000 GB-seconds | 2 million requests, 180,000 vCPU-seconds, 360,000 GiB-seconds | Same as Cloud Run |
| WebSocket | API Gateway WebSocket API: about $0.01 a month for our use, after 12 free months | Built in, but an open socket keeps the instance busy and billed | Built in, same as Cloud Run |
| In the UK job postings we looked at | Most common | Less common | Common, especially in large companies and the public sector |

Cloud Run is the simplest of the three. We chose AWS because it is the cloud
we saw most often in UK job postings, and because serverless, event-driven WebSocket
handling is worth learning. The cost is a few cents a month, and a duo mode
that has to keep its state in the database.

AWS's closest match to Cloud Run, App Runner, stopped accepting new customers
on 2026-04-30. Its replacement, ECS Express Mode, adds a load balancer that is
billed every hour, so it does not fit a $0 budget.

## 9. Component design

### 9.1 Repository layout (from phase 3)

In phases 1–2 the frontend lives in `src/` at the repository root. In phase 3
the repository becomes an npm workspaces monorepo:

```mermaid
flowchart LR
    Web["apps/web<br/>React frontend"]
    Shared["packages/shared<br/>timer, types, Zod schemas"]
    Api["apps/api<br/>Express backend"]
    Web -->|"imports"| Shared
    Api -->|"imports"| Shared
```

```text
pomodoro-app/
├── package.json              Workspaces and root scripts
├── tsconfig.base.json        Shared TypeScript settings
├── .oxlintrc.json            Shared lint rules
├── README.md
├── docs/design.md
├── .github/workflows/
│   ├── ci.yml                Lint, type check, test, build on every push
│   ├── deploy-api.yml        Build the image, push it to ECR, update Lambda
│   └── cleanup-guests.yml    Scheduled guest cleanup
├── packages/shared/src/
│   ├── timer.ts (+ test)     Pure timer logic, used by web and api
│   ├── format.ts (+ test)    Milliseconds to "mm:ss"
│   ├── schemas.ts            Zod schemas for API requests and responses
│   ├── types.ts              Shared types, including WebSocket messages
│   └── index.ts
├── apps/web/
│   ├── index.html
│   ├── vite.config.ts        Vite, Tailwind, PWA
│   ├── vercel.json           /api/* rewrite to the Lambda function URL
│   ├── public/               Favicon, and app icons generated from it
│   └── src/
│       ├── main.tsx, App.tsx, index.css
│       ├── pages/            TimerPage, LoginPage, SignupPage, StatsPage, RoomPage
│       ├── components/       TimerControls, TaskInput, FinishCard, SessionList,
│       │                     StatsChart, Navbar, LoadingScreen, GuestBanner
│       ├── pwa/              UpdatePrompt, updateRules.ts (+ test)
│       ├── finish/           finishMessage.ts (+ test): what the card says
│       ├── scene/            PandaScene, Panda, sky.ts (+ test)
│       ├── hooks/            useTimer, useAuth, useSessions, useRoom
│       ├── api/              client.ts and one file per resource
│       └── storage/          localSessions.ts (phase 1 history)
└── apps/api/
    ├── Dockerfile            Node image plus Lambda Web Adapter
    ├── .env.example
    └── src/
        ├── server.ts         Start the HTTP server (locally, and inside Lambda via the adapter)
        ├── app.ts            Build the Express app: middleware and routes
        ├── config/env.ts     Read and validate environment variables
        ├── db/               client.ts, schema.ts, migrations/
        ├── middleware/       requireAuth, validate, rateLimit, errorHandler
        ├── lib/              password.ts, tokens.ts
        ├── modules/          auth, sessions, stats, rooms, guests
        │                     (each: routes, controller, service, test)
        └── realtime/         roomHub.ts (+ test): room logic with no transport
                              lambdaHandler.ts: API Gateway connect, message, disconnect
                              localServer.ts: the same logic over `ws`, for development
                              messages.ts
```

### 9.2 Frontend component tree (phase 1)

Data flows down as props. Only `useTimer` owns the timer state, so the scene
and the numbers can never disagree.

```mermaid
flowchart TB
    App --> TimerPage
    UseTimer["useTimer()<br/>state and ticking"] -.->|"mode, status,<br/>remainingMs, progress,<br/>actions"| TimerPage
    TimerPage --> PandaScene
    TimerPage --> TimerControls
    TimerPage --> TaskInput
    TimerPage --> SessionList
    PandaScene --> Sky
    PandaScene --> SunMoon["Sun / moon"]
    PandaScene --> Panda
```

Frontend layers:

| Layer | Folder | Responsibility |
|---|---|---|
| Pages | `pages/` | One screen each. Compose components. |
| Components | `components/`, `scene/` | Show data and raise events. No data fetching. |
| Hooks | `hooks/` | State, effects, and calling the API layer. |
| API client | `api/` | The only place that calls `fetch`. Handles JSON and errors. |
| Shared logic | `packages/shared` | Pure functions and schemas used by both sides. |

### 9.3 Backend layers

Express does not enforce a structure, so the API uses a common layered
design. Each request passes through the layers in order:

```mermaid
flowchart TB
    Req(["POST /api/sessions"]) --> App["app.ts<br/>JSON, cookies, Helmet, rate limit"]
    App --> Routes["sessions.routes.ts<br/>match method and path"]
    Routes --> MW["requireAuth + validate<br/>logged in? body valid?"]
    MW --> Ctrl["sessions.controller.ts<br/>HTTP in, HTTP out"]
    Ctrl --> Svc["sessions.service.ts<br/>business rules"]
    Svc --> Schema["db/schema.ts<br/>tables"]
    Schema --> PG[("PostgreSQL")]
    Ctrl -.->|"201 + JSON"| Res(["Response"])
    MW -.->|"401 or 400"| Err["errorHandler.ts"]
```

| Layer | Responsibility | Must not |
|---|---|---|
| `app.ts` | Cross-cutting middleware for every request | Know about individual features |
| Routes | Map method and path to a controller | Contain logic |
| Middleware | Authentication and validation | — |
| Controller | Read the request, call a service, write the response | Contain business rules or query the database |
| Service | Business rules, for example "guests cannot join real rooms" | Know about HTTP (`req`, `res`) |
| Schema / ORM | Table definitions and queries | — |
| Error handler | Turn any thrown error into a consistent JSON error | — |

Services have no HTTP code, so they can be unit tested directly and reused by
both the REST API and the WebSocket server.

## 10. Data model

```mermaid
erDiagram
    USER ||--o{ FOCUS_SESSION : records
    USER |o--o{ ROOM_MEMBER : "is, if logged in"
    ROOM ||--|{ ROOM_MEMBER : has
    ROOM ||--o{ ROOM_CONNECTION : "is open in"
    ROOM |o--o{ FOCUS_SESSION : "hosts"
    USER ||--o{ FRIENDSHIP : requests
    USER ||--o{ FRIENDSHIP : receives
    FRIENDSHIP ||--o{ SHARED_GOAL : sets

    USER {
        uuid id PK
        string email UK "null for guests"
        string password_hash "null for guests"
        string display_name
        boolean is_guest
        timestamp expires_at "guests only"
        timestamp created_at
    }

    FOCUS_SESSION {
        uuid id PK
        uuid user_id FK
        uuid room_id FK "null when solo"
        string task_name
        timestamp started_at
        int planned_seconds
        int actual_seconds
        boolean completed
        timestamp created_at
    }

    ROOM {
        uuid id PK
        string invite_code UK
        string status "waiting, active, ended"
        string timer_mode "focus or break"
        string timer_status "idle, running, paused"
        bigint timer_remaining_ms
        timestamp timer_ends_at
        timestamp created_at
        timestamp expires_at
    }

    ROOM_MEMBER {
        uuid id PK
        uuid room_id FK
        uuid user_id FK "null when not logged in"
        string nickname
        string token_hash "proves membership"
        string presence "focusing, break, away"
        timestamp joined_at
        timestamp left_at
    }

    ROOM_CONNECTION {
        string connection_id PK "from API Gateway"
        uuid room_id FK
        uuid member_id FK
        timestamp connected_at
    }

    FRIENDSHIP {
        uuid id PK
        uuid requester_id FK
        uuid addressee_id FK
        string status "pending, accepted"
        timestamp created_at
    }

    SHARED_GOAL {
        uuid id PK
        uuid friendship_id FK
        int target_minutes
        date week_start
        timestamp created_at
    }
```

Notes:

- **Guests are regular users** with `is_guest = true` and an `expires_at`.
  Cleanup deletes expired guests, and their sessions are deleted with them
  (`ON DELETE CASCADE`). A room member who was a guest stays in the room as a
  nickname (`user_id` set to null).
- **A room is joined by code, not by account** (2026-12-07). A member is a
  row of its own: a nickname, and the user id only if they are logged in.
  Joining returns a random member token, stored as a hash like login
  sessions, which proves membership when asking for a WebSocket ticket. The
  room keeps only the shared timer, never anyone's history.
- **The room timer columns mirror `TimerState`** from `timer.ts`. The server
  stores the end timestamp, so a member who reconnects gets the correct
  remaining time. Lambda keeps nothing in memory between messages.
- **`ROOM_CONNECTION` replaces an in-memory list of sockets.** API Gateway
  gives each open socket an id. To broadcast, the room Lambda reads the room's
  connection ids and sends the state to each one. A connection that API
  Gateway reports as gone is deleted.
- **Sessions on this device** stay in localStorage when nobody is logged in.
  The web app converts between its own shape (end time, milliseconds) and the
  API's (start time, seconds) in one place, `history/convert.ts`.
- **Indexes:** `focus_session (user_id, started_at)` for history and stats,
  `user (expires_at)` for cleanup, unique `room (invite_code)`.
- **Times** are stored as `timestamptz` in UTC. The API sends timestamps as
  milliseconds since the Unix epoch, matching JavaScript's `Date.now()`.
- `FRIENDSHIP` and `SHARED_GOAL` are phase 6.

## 11. API

### Conventions

- All REST endpoints are under `/api` and use JSON.
- Request and response bodies are defined once as Zod schemas in
  `packages/shared`, and validated on both sides.
- Timestamps are milliseconds since the Unix epoch.
- Everything except sign-up, login, guest creation, and health requires a
  logged-in user.
- Errors always use the same shape:

```json
{ "error": { "code": "VALIDATION_FAILED", "message": "Task name is too long." } }
```

| Status | When |
|---|---|
| 200 / 201 | Success / created |
| 400 | Invalid request body or query |
| 401 | Not logged in |
| 403 | Logged in, but not allowed (for example, not a room member) |
| 404 | Not found, or not visible to this user |
| 409 | Conflict (for example, email already registered) |
| 429 | Rate limited |
| 500 | Unexpected server error. No internal details are returned. |

### Endpoints

| Method | Path | Purpose | Phase |
|---|---|---|---|
| POST | `/api/auth/signup` | Create an account | 3 |
| POST | `/api/auth/login` | Log in, set the auth cookie | 3 |
| POST | `/api/auth/logout` | Clear the auth cookie | 3 |
| GET | `/api/auth/me` | Current user | 3 |
| POST | `/api/auth/guest` | Create a guest account with demo data | 4 |
| GET | `/api/sessions` | List my focus sessions | 3 |
| POST | `/api/sessions` | Save a focus session | 3 |
| GET | `/api/stats?range=week&tz=Europe/London` | My focus time and completed sessions per day, in my time zone (`range` is `week` or `month`) | 3 |
| POST | `/api/rooms` | Create a room, returns an invite code and a member token. No login needed. | 5 |
| POST | `/api/rooms/{code}/join` | Join a room with a nickname, returns a member token. No login needed. | 5 |
| GET | `/api/rooms/{code}` | Room details and members (members only) | 5 |
| POST | `/api/rooms/{code}/ws-ticket` | Short-lived ticket to open the WebSocket, for a member token | 5 |
| WS | `wss://{api-gateway-domain}/?ticket=…` | Real-time timer sync. The ticket names the room. | 5 |
| POST | `/api/internal/cleanup-guests` | Delete expired guests (scheduler only) | 4 |
| GET | `/api/health` | Health check | 3 |

### Example: save a focus session

Request:

```http
POST /api/sessions
Content-Type: application/json
Cookie: session=…

{
  "id": "3b241101-e2bb-4255-8caf-4136c566a962",
  "taskName": "Write README",
  "startedAt": 1795000000000,
  "plannedSeconds": 1500,
  "actualSeconds": 1500,
  "completed": true
}
```

The web app makes the `id` with `crypto.randomUUID()`. Sending the same
request again is safe: the API keeps one copy and answers `200` with it
(`INSERT … ON CONFLICT DO NOTHING`).

Response `201 Created` (or `200 OK` for a repeat):

```json
{
  "session": {
    "id": "3b241101-e2bb-4255-8caf-4136c566a962",
    "taskName": "Write README",
    "startedAt": 1795000000000,
    "plannedSeconds": 1500,
    "actualSeconds": 1500,
    "completed": true
  }
}
```

### WebSocket messages

| Direction | Type | Payload |
|---|---|---|
| Client → server | `start`, `pause`, `reset`, `skip` | none |
| Client → server | `presence` | `focusing`, `break`, or `away` |
| Client → server | `ping` | none. Sent every 5 minutes, because API Gateway closes a socket after 10 idle minutes. |
| Server → client | `state` | Room timer state, member list, and `serverNow` |
| Server → client | `error` | `code` and `message` |

The server is the source of truth. Clients send intents, the room Lambda
applies them with the same pure timer functions from `packages/shared`, saves
the result, and broadcasts the new state to every member.

API Gateway closes every socket after 2 hours, even an active one. The client
reconnects with a new ticket, and reads the room state back.

## 12. Key flows

### 12.1 Timer state machine

Two modes times three statuses. Every arrow is one pure function from
`timer.ts`. An action that does not apply (for example, pause while idle)
returns the same state.

```mermaid
stateDiagram-v2
    state "Focus · idle" as FI
    state "Focus · running" as FR
    state "Focus · paused" as FP
    state "Break · idle" as BI
    state "Break · running" as BR
    state "Break · paused" as BP

    [*] --> FI
    FI --> FR: start
    FR --> FP: pause
    FP --> FR: start (resume)
    FR --> FI: reset
    FP --> FI: reset
    FR --> BI: time is up
    FI --> BI: skip
    FR --> BI: skip
    FP --> BI: skip

    BI --> BR: start
    BR --> BP: pause
    BP --> BR: start (resume)
    BR --> BI: reset
    BP --> BI: reset
    BR --> FI: time is up
    BI --> FI: skip
    BR --> FI: skip
    BP --> FI: skip
```

| State | Panda scene |
|---|---|
| Focus · idle | Morning, panda standing, cheeseburger on the grass |
| Focus · running | Sun sets as progress goes from 0 to 1; panda stands, sits, then lies down |
| Focus · paused | Scene frozen, paused indicator |
| Break · idle | Night, moon out, panda holding the cheeseburger |
| Break · running | Panda eats the burger, then sleeps hugging the wrapper; sky slowly brightens towards dawn |
| Break · paused | Scene frozen, panda keeps sleeping |

### 12.2 Sign-up and login

```mermaid
sequenceDiagram
    actor U as User
    participant W as React app
    participant A as Express API
    participant DB as PostgreSQL

    U->>W: Fills in email and password
    W->>A: POST /api/auth/signup
    A->>A: Validate body with Zod
    A->>A: Hash password with Argon2id
    A->>DB: Insert user
    A-->>W: 201, Set-Cookie (HttpOnly, Secure, SameSite=Lax)
    Note over W,A: Later requests send the cookie automatically
    W->>A: GET /api/sessions
    A->>A: requireAuth reads the cookie
    A->>DB: Select sessions where user_id = current user
    A-->>W: 200, my sessions only
```

Login is the same, except the API looks up the user by email and verifies the
password hash. A wrong email and a wrong password return the same `401`
message, so the API does not reveal which emails are registered.

### 12.3 Guest trial and cleanup

```mermaid
sequenceDiagram
    actor V as Visitor
    participant W as React app
    participant A as Express API
    participant DB as PostgreSQL
    participant GH as GitHub Actions

    V->>W: Clicks "Try as guest"
    W->>A: POST /api/auth/guest
    A->>DB: Insert guest user, expires in 3 days
    A->>DB: Insert demo focus sessions
    A-->>W: 201, Set-Cookie
    W-->>V: Timer and stats with demo data, plus duo mode hint
    Note over GH: Runs on a schedule
    GH->>A: POST /api/internal/cleanup-guests (secret token)
    A->>DB: Delete users where is_guest and expires_at is past
    Note over DB: Sessions, rooms, and memberships are deleted by cascade
```

### 12.4 Duo mode

```mermaid
sequenceDiagram
    actor A as Host
    participant API as Express API (Lambda)
    participant GW as API Gateway WebSocket
    participant RL as Room Lambda
    participant DB as PostgreSQL
    actor B as Partner

    A->>API: POST /api/rooms (no login needed)
    API->>DB: Insert room and host member
    API-->>A: Invite code, link, and member token
    A-->>B: Shares the code or link
    B->>API: POST /api/rooms/{code}/join with a nickname
    API->>DB: Insert member (at most two)
    API-->>B: Member token
    A->>API: POST /api/rooms/{code}/ws-ticket
    A->>GW: Open socket with the ticket
    GW->>RL: $connect
    RL->>DB: Use up the ticket, save the connection id
    Note over B,GW: The partner connects the same way
    A->>GW: { type: "start" }
    GW->>RL: Message
    RL->>DB: Save timer state with endsAt
    RL->>DB: Read the room's connection ids
    RL->>GW: Send state to each connection
    GW-->>A: { type: "state", serverNow, ... }
    GW-->>B: { type: "state", serverNow, ... }
    Note over A,B: Each client corrects for clock offset using serverNow
    B->>GW: Closes the socket
    GW->>RL: $disconnect
    RL->>DB: Delete the connection, mark the partner away
    RL->>GW: Send state to the host
    Note over RL: Nothing keeps running between messages
```

**Clock offset.** Two devices' clocks can differ by seconds. Each `state`
message includes `serverNow`. The client stores
`offset = serverNow - Date.now()` and uses `Date.now() + offset` as "now"
when computing the remaining time from `endsAt`. Both members then see the
same countdown, whatever their device clocks say.

---

# Part 3 — Keeping it safe, running, and cheap

## 13. Security

### Authentication

- Passwords are hashed with **Argon2id**. Plain passwords are never stored or logged.
- The session lives in a cookie with `HttpOnly` (JavaScript cannot read it),
  `Secure` (HTTPS only), and `SameSite=Lax`.
- Login errors do not reveal whether an email is registered.
- Sessions are rows in a `user_sessions` table. The cookie holds 32 random
  bytes; the table keeps only their SHA-256 hash, so a leaked table cannot be
  used to log in. Logging out deletes the row, so the token stops working at
  once. Sessions last 30 days and are extended while in use.
- Every login issues a new token (no session fixation).

### Authorization

- Every query that reads or writes user data filters by the logged-in user's id.
  Ids in the URL are never trusted on their own.
- A record that exists but belongs to someone else returns `404`, not `403`,
  so other users' ids cannot be discovered.
- Room endpoints and WebSocket messages check room membership, proven by the
  member token, not by a login.
- **The room code is the key**, so it must be hard to guess and short-lived:
  6 characters from an alphabet without look-alikes (no 0/O or 1/I/L), about
  900 million codes; at most two members; a room expires when it is empty or
  after 24 hours; and joining is rate limited.

### Input validation

- Every request body, query string, and WebSocket message is validated with Zod.
- JSON bodies are limited to 10 KB.
- Task names are limited to 80 characters, in the web app and by a database constraint.

### Rate limiting **(proposed values)**

| Endpoint | Limit per IP |
|---|---|
| `POST /api/auth/login` | 5 per minute |
| `POST /api/auth/signup` | 3 per hour |
| `POST /api/auth/guest` | 5 per hour |
| `POST /api/rooms/{code}/join` | 10 per minute (stops guessing codes) |
| Everything else | 100 per minute |

Lambda may run several copies of the API at once, and each copy starts with
empty memory, so counters kept in memory would not add up. The counters are
kept in PostgreSQL instead **(proposed)**. The real client IP must be read from
the forwarding headers set by Vercel; how they reach the function URL is
verified in phase 4.

### WebSocket

- The socket connects only with a **ticket**: random, single use, valid for
  60 seconds, and tied to one room member. The room Lambda checks it on
  `$connect` and rejects the connection otherwise.
- The `$connect` handler checks the `Origin` header against the frontend's domain.
- Every message is checked against `ROOM_CONNECTION`, so a connection can only
  act on its own room.
- Each connection is limited in message size and rate.

### Browser security

- React escapes text by default. `dangerouslySetInnerHTML` is not used.
- Helmet sets secure HTTP headers on the API.
- CSRF: the cookie is `SameSite=Lax`, the API is same-origin through the
  Vercel rewrite, and state-changing requests check the `Origin` header.

### Secrets

- Local development uses an `.env` file that is git-ignored. `.env.example`
  lists every variable without real values.
- In production, secrets live in Parameter Store as encrypted `SecureString`
  parameters. The Lambda functions read them at start-up.
- Each Lambda function has its own IAM role with only the permissions it needs.
  For example, only the room Lambda may send messages to WebSocket connections.
- GitHub Actions signs in to AWS with OpenID Connect (OIDC) **(proposed)**. It
  gets a short-lived role session on each run, so no long-lived AWS access key
  is stored in GitHub.
- The internal cleanup endpoint requires a secret token stored in GitHub
  Actions secrets.

### Dependencies

- Dependabot alerts are on for the public repository.
- CI runs `npm audit` and fails on high-severity issues **(proposed)**.

## 14. Reliability and failure modes

| What can fail | What the user sees | How we handle it |
|---|---|---|
| Lambda cold start | First API call takes a second or more | `LoadingScreen` while waiting. The solo timer never waits for the API. |
| Neon database suspended after 5 minutes idle | First query is slower | Connection timeout and one retry |
| User goes offline | Solo timer keeps working; new sessions are marked "Not synced" | PWA cache. Unsaved sessions wait in a per-user outbox in localStorage and are sent when the app opens, after each session, and on the browser's `online` event. |
| The app is closed mid-session | The countdown carries on when it opens again | The timer is saved as its end time; a session that ended meanwhile is recorded at its real end. |
| WebSocket drops, including API Gateway's 2 hour connection limit and 10 minute idle timeout | Brief "Reconnecting…" | Pings every 5 minutes. Automatic reconnect with backoff and a new ticket. Room state is read back from the database. |
| A stale connection id stays in the database | Nothing | Sending to it fails with "gone", and the room Lambda deletes it |
| Device clocks differ | Nothing | Clock offset correction with `serverNow` |
| A free tier is used up | Vercel pauses the project; Neon suspends compute until next month | Budget alerts and the usage numbers in [Cost](#17-cost) |
| A bad deploy | Errors after a release | Point Lambda back at the previous image in ECR, or roll back the Vercel deployment |
| Data is deleted by mistake | — | Neon's restore window on the free plan (about 6 hours of history) |

The React app has an error boundary, so a bug in one component shows a
friendly message instead of a blank page.

## 15. Observability

| What | How |
|---|---|
| API logs | Structured JSON logs (pino) to stdout, collected by CloudWatch Logs, kept for 14 days **(proposed)**. Each request has a request id. Passwords, cookies, and tokens are never logged. |
| Health | `GET /api/health` returns 200 and checks the database connection. |
| Metrics | Built-in CloudWatch metrics for Lambda (invocations, duration, errors, throttles) and API Gateway (connections, messages). |
| Frontend errors | Error boundary in React. Sentry in phase 6. |
| Costs | AWS Budgets alerts and AWS Cost Explorer. Usage pages on Vercel and Neon. |

## 16. Environments and CI/CD

### Environments

| Environment | Frontend | Backend | Database |
|---|---|---|---|
| Local | `npm run dev` | `npm run dev` in `apps/api` | Neon development branch, or local PostgreSQL |
| Preview | Vercel preview deployment for each pull request | — | — |
| Production | Vercel, from `main` | AWS Lambda, from `main` | Neon main branch |

### Pipeline

```mermaid
flowchart LR
    Push["Push or pull request"] --> CI["CI: install, lint,<br/>type check, test, build"]
    CI -->|"fails"| Stop(["Blocked"])
    CI -->|"passes on main"| Web["Vercel builds<br/>and deploys web"]
    CI -->|"passes on main"| Login["Sign in to AWS<br/>with OIDC"]
    Login --> Image["Build Docker image"]
    Image --> ECR["Push to<br/>Amazon ECR"]
    ECR --> Migrate["Run database<br/>migrations"]
    Migrate --> Deploy["Point the Lambda<br/>functions at the new image"]
    Deploy --> Health["Health check"]
```

Scheduled workflow: `cleanup-guests.yml` calls the internal cleanup endpoint
on a schedule **(proposed: daily)**.

## 17. Cost

Free tier numbers come from the providers' official pages (see
[References](#21-references)). They change over time, so check them again
before deploying.

| Service | Free tier (as of 2026-11) | Our estimate | Risk |
|---|---|---|---|
| Vercel Hobby | About 100 GB fast data transfer per month; personal, non-commercial use only; the project is paused, not billed, if it goes over | About 100 MB | Very low |
| AWS Lambda | 1 million requests and 400,000 GB-seconds per month, always free | About 155,000 requests; about 15,000 GB-seconds at 512 MB | Very low |
| Lambda function URL | No charge of its own; only the Lambda use behind it | — | Very low |
| API Gateway WebSocket API | 1 million messages and 750,000 connection minutes per month, for 12 months only. Then about $1 per million messages and $0.25 per million connection minutes | About 3,000 messages and 7,200 connection minutes | Very low: about **$0.01 a month** after the free year |
| Neon Free | 100 CU-hours of compute and 1 GB storage per project; scales to zero after 5 minutes | About 25 CU-hours; under 10 MB | Low |
| Amazon ECR | 500 MB of private storage per month for new customers' first year, then $0.10 per GB-month | One or two images of about 100–200 MB | Very low: about **$0.02 a month** after the first year |
| Parameter Store | Standard parameters: no charge, at the default throughput | 3–4 parameters | Very low |
| CloudWatch | 5 GB of logs per month, always free | Well under 1 GB | Very low |
| AWS Budgets | Budgets and alerts are free | 1 budget | None |
| GitHub Actions | Free for public repositories on standard runners | — | Very low |

**Expected total:** a few cents a month for API Gateway and ECR, possibly from
the first month (see the account plan below). This is the price of using AWS
instead of Cloud Run (see [Why AWS for the backend](#why-aws-for-the-backend)).

**The AWS account plan.** AWS accounts created after 2025-07-15 choose a Free
plan or a Paid plan. The Free plan never charges, but it is only for customers
new to AWS, and it ends after 6 months or when its credits run out. Our account
is on the **Paid plan with no credits**, because an AWS account already existed
for the same person. Usage is billed from the start, and AWS has no hard spending
cap on this plan: budgets only send alerts. The guard rails below, MFA on the
root user, and no long-lived access keys keep the risk small. Which "12 months
free" offers in the table above apply to this account is checked in phase 4.

**Guard rails:**

- A zero spend budget, which sends an alert on the first cent.
- An AWS budget of $1 with alerts at 50%, 90%, and 100%.
- An ECR lifecycle policy that keeps only the latest two images.
- CloudWatch log retention of 14 days, so old logs do not pile up.
- A Lambda concurrency cap, if the account's quota allows one (checked in phase 4).

---

# Part 4 — Decisions and plan

## 18. Key design decisions

| Decision | Why |
|---|---|
| Timer stores an end timestamp, not a per-second countdown | Browsers throttle timers in background tabs. Computing `endsAt - now` stays accurate. |
| Timer logic is pure functions with `now` passed in | Easy to unit test without waiting or faking clocks. The same logic drives the UI and the server. |
| When time is up, the next mode waits for the user | The user may be away; a break should not run out unseen. A sound tells them time is up. |
| TypeScript on both frontend and backend (Node.js + Express) | One language end to end. The frontend and backend share types, Zod schemas, and `timer.ts`, so both sides compute the timer the same way. Express is the most common Node.js framework in job postings. |
| Monorepo with npm workspaces | Shared code without publishing packages. One pull request can change frontend, backend, and shared code together. |
| Layered backend: routes, controllers, services | Services have no HTTP code, so they are easy to test and reused by REST and WebSocket. |
| Stats count days in the user's time zone, sent by IANA name | A day depends on where you are, and London changes its UTC offset twice a year. PostgreSQL's `AT TIME ZONE` with a zone name applies each day's own offset. Offsets like `+08:00` are refused, because PostgreSQL reads them with the sign flipped. |
| The client makes each focus session's id, and saving is idempotent | A save can be retried after a dropped connection, or sent later from an offline queue, without counting a session twice. A repeated id that belongs to someone else answers 409 and reveals nothing. |
| Sessions in a database table, not signed tokens (JWT) | Logout and "log out everywhere" take effect at once, and there is no signing key to protect. Every request reads the database anyway, so the extra lookup costs almost nothing. |
| Argon2id from `node:crypto` (Node.js 24.7+) | No native add-on to compile for Docker or Lambda. OWASP's settings: 19 MiB, 2 passes, 1 lane. |
| API tests run on PGlite (Postgres in WebAssembly) | Real constraints, joins, and migrations in every test, with no database server or password in CI. |
| Scene is driven by `progress` (0 to 1) and `status` only | The animation has no state of its own, so it can never drift from the timer. |
| Panda poses are discrete (stand, sit, lie, eat, sleep) with smooth transitions | Continuous shape morphing is much harder and often looks odd. The sky and sun change continuously. |
| A new version waits for the user (`registerType: 'prompt'`), and is only offered while the timer is idle | Reloading resets the timer, so an automatic update could end a running session. |
| The page reloads on `controllerchange`, not through the plugin | vite-plugin-pwa only reloads for updates found in the first minute after the page opens. Workbox calls later ones "external", which includes the hourly update check. The browser event covers every case. |
| No system notifications; a card in the app instead | The chime already says "time is up". Notifications add a permission prompt, must go through the service worker on Android, and do not fire when a phone pauses the app in the background. Doing that reliably needs Web Push from a server. The card needs no permission and starts the next session in one click. |
| The card is a native `<dialog>` | `showModal()` gives the top layer, an inert background, Escape to close, and the right semantics for screen readers, with no library. |
| A task name is optional, only shown during focus, and can be typed while the timer runs | Starting stays one click. The name is read when the session ends, not when it starts. |
| Backend on AWS Lambda, not Cloud Run or Azure | The cloud we saw most often in UK job postings, and nothing runs while idle. Costs a few cents a month. See [Why AWS for the backend](#why-aws-for-the-backend). |
| AWS account on the Paid plan, without credits | The Free plan was not available (an account already existed). The Paid plan has no 6-month end date, which a portfolio needs anyway. Budgets, MFA, and OIDC keep the risk small. |
| Express runs on Lambda through Lambda Web Adapter | The same Express app and Docker image run locally and on Lambda, with no Lambda-specific code in the API. |
| Duo mode uses API Gateway WebSocket, with state in the database | Lambda cannot hold a socket open. API Gateway holds it, and the room Lambda stays stateless. |
| Room logic has no transport | `roomHub.ts` takes a message and returns what to save and send. The same logic runs behind API Gateway and behind a local `ws` server for development, and is unit tested without either. |
| WebSocket only in duo mode | Fewer connection minutes and messages, and nothing to pay for when nobody is in a room. |
| REST goes through a Vercel rewrite | Same-origin requests keep the auth cookie first-party, which avoids third-party cookie blocking in Safari and removes the need for CORS. |
| WebSocket uses short-lived tickets | The socket goes straight to API Gateway, a different domain, so the cookie is not sent. A ticket proves who the user is without exposing the session. |
| Room timer state lives in the database | Lambda keeps nothing between messages, and a reconnecting member gets the right time. |
| Server sends `serverNow` with every state | Corrects for different device clocks, so both members see the same countdown. |
| Guests are normal users with an expiry | One code path for both, and cleanup is a single delete. |
| Logging in is optional; without it, history stays on the device | The timer is useful at once, with nothing to sign up for. An account adds history on every device and stats. |
| Unsaved sessions wait in a per-user outbox in localStorage | Optimistic UI: a finished session shows at once, even offline. Idempotent saves make every retry safe. One outbox per user, so after a logout nothing is sent to the next person's account. |
| A session the server refuses (400, 403, 409) is dropped from the outbox | Retrying can never succeed, and keeping it would block everything behind it (a poison message). Offline, 401, 408, 429, and 5xx are retried. |
| After login, the app asks before adding this device's sessions to the account | A shared phone or laptop may hold someone else's sessions. The import moves them into the outbox first and off the device only after, so an interrupted import can run again without saving anything twice. |
| The timer is saved on every change and restored when the app opens | Saved as `endsAt`, a running timer needs no catch-up. Only changes are saved, not every tick. |
| A session that ended while the app was closed counts | Closing and reopening should end the same way as keeping the tab open. It is recorded at its real end time, once the app knows whose history it goes into. |
| Duo rooms are joined by code, with no login (2026-12-07) | Login (where history is kept) and real-time sync are separate concerns. Two people can start at once, visitors can try it with two tabs, and the room holds no one's data. The code is the key, so it is long, short-lived, and rate limited. |

## 19. Open decisions and risks

### Open decisions

| Topic | Options | Leaning | Decide in |
|---|---|---|---|
| Page routing | React Router or a simpler hand-written router | React Router, for invite links | Phase 5 (phase 3 used dialogs instead) |
| Running Express on Lambda | Lambda Web Adapter with a container image, or Lambda Web Functions (new in 2026-10, no adapter) | **Web Adapter**: keeps Docker in the project, and Web Functions did not launch in London | Phase 4 |
| Lambda memory | 256 MB to 1 GB | 512 MB, then tune using cold start times | Phase 4 |
| Rate limit counters | PostgreSQL, or a cap on Lambda concurrency only | PostgreSQL | Phase 4 |
| Guest cleanup trigger | GitHub Actions schedule or Amazon EventBridge Scheduler | GitHub Actions (no extra AWS setup) | Phase 4 |
| Infrastructure setup | AWS console, AWS CLI scripts, or Terraform | Console and CLI in phase 4, Terraform in phase 6 | Phase 4 |
| Guest trial | Keep, cut down to demo stats, or drop | Decide after phase 4's deploy, since duo mode no longer needs it | Phase 4 |

### Risks

| Risk | Impact | Mitigation |
|---|---|---|
| AWS is new to us, and has more moving parts than Cloud Run | Phases 4–5 take longer | Set up one piece at a time and test each; cut scope as below |
| Every WebSocket message opens a database connection from a fresh Lambda | Slow messages, or too many connections | Use Neon's connection pooler, and reuse the connection while a Lambda stays warm |
| Cold starts make the first visit feel slow | Visitors may leave | Loading screen; the solo timer works without the API |
| Real client IP is hidden behind Vercel's proxy | Rate limiting applies to the proxy instead of the user | Verify forwarding headers in phase 4 before enabling rate limits |
| Free tier terms change | Unexpected limits or costs | Re-check official pages before each deploy phase; budget alerts |
| Schedule slips | Phases 4–5 late | Cut guest-trial polish or duo presence animations first |

## 20. Delivery plan

| Phase | Scope | Target |
|---|---|---|
| 1 | Solo timer, panda scene, sound, task names, localStorage, deploy to Vercel | 2026-11-27 |
| 2 | PWA: install, offline, update prompt, "time is up" card | 2026-11-28 (done 2026-11-30) |
| 3 | Monorepo, Express API, PostgreSQL, accounts, stats, offline sync, timer restore | 2026-12-01 (done 2026-12-07) |
| 4 | Docker, AWS Lambda, ECR, CI/CD, rate limiting, guest trial (may be cut down) | Next |
| 5 | Duo mode with API Gateway WebSocket, joined by room code | After phase 4 |
| 6 | Friends, shared goals, Playwright, Terraform, Sentry | After phase 5 |

## 21. References

- [AWS Lambda pricing](https://aws.amazon.com/lambda/pricing/)
- [Lambda: invoking a function over HTTP](https://docs.aws.amazon.com/lambda/latest/dg/apig-http-invoke-decision.html)
- [AWS Lambda Web Adapter](https://github.com/aws/aws-lambda-web-adapter)
- [AWS Lambda Web Functions](https://aws.amazon.com/about-aws/whats-new/2026/10/aws-lambda-web-functions/)
- [API Gateway pricing](https://aws.amazon.com/api-gateway/pricing/)
- [API Gateway WebSocket quotas](https://docs.aws.amazon.com/apigateway/latest/developerguide/apigateway-execution-service-websocket-limits-table.html)
- [Amazon ECR pricing](https://aws.amazon.com/ecr/pricing/)
- [Systems Manager pricing (Parameter Store)](https://aws.amazon.com/systems-manager/pricing/)
- [CloudWatch pricing](https://aws.amazon.com/cloudwatch/pricing/)
- [AWS Budgets pricing](https://aws.amazon.com/aws-cost-management/aws-budgets/pricing/)
- [AWS Free Tier update (2025-07)](https://aws.amazon.com/about-aws/whats-new/2025/07/aws-free-tier-credits-month-free-plan/)
- [App Runner availability change](https://docs.aws.amazon.com/apprunner/latest/dg/apprunner-availability-change.html)
- [Cloud Run pricing](https://cloud.google.com/run/pricing) (compared)
- [Azure Container Apps pricing](https://azure.microsoft.com/en-us/pricing/details/container-apps/) (compared)
- [Neon regions](https://neon.com/docs/introduction/regions)
- [Neon plans](https://neon.com/docs/introduction/plans)
- [Neon Free plan limits](https://neon.com/faqs/free-plan-limits-and-quotas)
- [Vercel Hobby plan](https://vercel.com/docs/plans/hobby)
- [Vercel fair use guidelines](https://vercel.com/docs/limits/fair-use-guidelines)
- [Vercel rewrites](https://vercel.com/docs/rewrites)
