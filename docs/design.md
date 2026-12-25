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
- ~~One-click guest trial for portfolio visitors.~~ Dropped (2026-12-09): the
  timer and duo mode need no account, and stats take a 30-second sign-up.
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

### Guest trial (dropped 2026-12-09)

Everything works without an account: the solo timer keeps its history on the
device, and duo mode is joined by code (2026-12-07). The guest trial was left
with one use, trying stats on demo data, which a 30-second sign-up also gives.
The time went to duo mode instead. The `is_guest` and `expires_at` columns
stay in the `users` table, unused, rather than spend a migration on removing
them.

| ID | Requirement |
|---|---|
| FR-19 | ~~A visitor can try the app with one click, without signing up.~~ Dropped: the app already works without signing up. |
| FR-20 | ~~A guest account comes with demo data.~~ Dropped. |
| FR-21 | ~~Guest accounts and their data are deleted automatically after 3 days.~~ Dropped. |
| FR-22 | ~~Guests see a hint: open a second tab to try duo mode.~~ Anyone can: duo mode needs no account. |
| FR-23 | ~~Guests cannot invite or join real accounts.~~ Dropped: rooms are joined by code, not by account. |

### Duo mode (phase 5)

| ID | Requirement |
|---|---|
| FR-24 | Anyone can create a room and get an invite link and code, without logging in. |
| FR-25 | Another person can join the room with the link or code, also without logging in. A room holds at most two people. |
| FR-26 | Both members see the same countdown, in sync. |
| FR-27 | Either member can start, pause, reset, or skip the shared timer. |
| FR-28 | Each member sees whether the other is here or away. (Built as online or away: the timer is shared, so "focusing" or "on a break" is always the same for both and needs no status of its own.) |
| FR-29 | The scene shows two pandas, one for each member. |
| FR-30 | The real-time connection opens only while in a room and closes when the user leaves. |
| FR-36 | Each member's finished sessions are recorded by their own app, the same way as solo: to their account if logged in, otherwise on their device. The room holds no one's history. |

### AI weekly review (2026-12)

| ID | Requirement |
|---|---|
| FR-37 | A logged-in user can ask for a short AI review of their last 7 days: a headline, one to three highlights, and one suggestion. |
| FR-38 | Each user gets at most one new review every 7 days; asking again shows the saved one. |
| FR-39 | A week with no focus gets a message instead of a review, and no AI call. |
| FR-40 | The review says it was written by AI. Only aggregated totals and task names are sent to the AI, never an email address, a name, or an id. |
| FR-41 | If the AI is unavailable, the user sees "try again later", and the rest of the app is unaffected. |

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
| Security | Public endpoints are rate limited, with stricter limits on login, sign-up, and joining a room. |
| Privacy | Only the data the app needs is stored. Without an account, nothing leaves the device except a room's shared timer. |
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
| Portfolio visitors | Up to about 50 a day at peak, most of them without an account |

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
| Storage after one year | Well under 10 MB |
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
| 5 | ~~React Router~~ **not needed** | Invite links are `/?room=482916`: the app reads the code with `URLSearchParams`, opens the room dialog, and clears the address bar with `history.replaceState`. One screen still needs no router |
| 4 | Docker | Package the backend as a container image |
| 4 | AWS Lambda + Lambda Web Adapter | Run the Express container per request, with no server to manage |
| 4 | Lambda function URL | The backend's HTTPS endpoint, with no API gateway in front |
| 4 | Amazon ECR | Store backend container images |
| 4 | AWS Systems Manager Parameter Store | Store the database URL, read by the API at start-up |
| 4 | Amazon CloudWatch | Logs and metrics |
| 4 | AWS Budgets | Billing alerts |
| 4 | AWS CLI with `aws login` | Set up AWS and deploy by hand, with short-lived credentials |
| 4 | AWS SDK for JavaScript (`@aws-sdk/client-ssm`) | Read the secret from Parameter Store |
| 4 | GitHub Actions | CI (lint, test, build) and CD (deploy), signed in to AWS with OIDC |
| 3 | Helmet | Secure HTTP headers |
| 4 | Rate limiting in PostgreSQL | Our own fixed-window counter, shared by every Lambda copy (express-rate-limit keeps counts in memory by default) |
| 6 | pino **(proposed)** | Structured JSON logs |
| 5 | API Gateway WebSocket API | Hold duo mode connections and call Lambda for each message |
| 5 | `ws` | A local WebSocket server for development only |
| 5 | esbuild | Bundles the room Lambda into one ESM file for AWS's Node.js 24 runtime |
| 6 | Playwright | End-to-end tests, including two-tab duo mode |
| 6 | Terraform | Infrastructure as code |
| 6 | Sentry | Error tracking for frontend and backend |

## 7. System context

The highest-level view: the system as one box, the people who use it, and
the outside services it depends on.

```mermaid
flowchart TB
    Owners(["Owners<br/>daily solo and duo focus"])
    Visitors(["Portfolio visitors<br/>try it without an account"])

    System["pomodoro-app<br/>focus timer for two"]

    GitHub["GitHub<br/>code, CI/CD, scheduled jobs"]
    Vercel["Vercel<br/>frontend hosting"]
    AWS["AWS<br/>backend hosting, WebSocket, secrets"]
    Neon["Neon<br/>PostgreSQL"]
    Anthropic["Anthropic<br/>Claude API"]

    Owners -->|"use"| System
    Visitors -->|"try"| System
    System -->|"served by"| Vercel
    System -->|"runs on"| AWS
    System -->|"stores data in"| Neon
    System -->|"asks for the weekly review"| Anthropic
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
    Actions -->|"zip (esbuild)"| WSL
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
- **Two Lambdas, two packages.** The API is a container image from ECR. The
  room Lambda is a plain Node.js handler bundled by esbuild and uploaded as a
  zip, because Lambda Web Adapter does not handle API Gateway's WebSocket
  events. Both are built from the same TypeScript.
- **API Gateway holds the sockets, Lambda holds no state.** For each connect,
  message, and disconnect, API Gateway invokes a small room Lambda. It saves
  the connection id in the database, applies the timer action, and sends the
  new state to every connection in the room through API Gateway.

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
│   └── deploy-api.yml        Test, build the image, push it to ECR, update Lambda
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
│       │                     StatsChart, Navbar, LoadingScreen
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
        ├── modules/          auth, sessions, stats, rooms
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
| Service | Business rules, for example "a room holds at most two members" | Know about HTTP (`req`, `res`) |
| Schema / ORM | Table definitions and queries | — |
| Error handler | Turn any thrown error into a consistent JSON error | — |

Services have no HTTP code, so they can be unit tested directly and reused by
both the REST API and the WebSocket server.

## 10. Data model

```mermaid
erDiagram
    USER ||--o{ FOCUS_SESSION : records
    USER ||--o{ AI_SUMMARY : gets
    ROOM ||--|{ ROOM_MEMBER : has
    ROOM ||--o{ ROOM_CONNECTION : "is open in"
    ROOM_MEMBER ||--o{ ROOM_CONNECTION : "has open"
    ROOM_MEMBER ||--o{ WS_TICKET : "asks for"
    USER ||--o{ FRIENDSHIP : requests
    USER ||--o{ FRIENDSHIP : receives
    FRIENDSHIP ||--o{ SHARED_GOAL : sets

    USER {
        uuid id PK
        string email UK
        string password_hash
        string display_name
        boolean is_guest "unused: guest trial dropped"
        timestamp expires_at "unused: guest trial dropped"
        timestamp created_at
    }

    FOCUS_SESSION {
        uuid id PK
        uuid user_id FK
        string task_name
        timestamp started_at
        int planned_seconds
        int actual_seconds
        boolean completed
        timestamp created_at
    }

    AI_SUMMARY {
        uuid id PK
        uuid user_id FK
        date week_start "first of the 7 days"
        jsonb content "headline, highlights, suggestion"
        string model "which model wrote it"
        timestamp created_at
    }

    ROOM {
        uuid id PK
        string code UK "6 digits, among open rooms"
        string timer_mode "focus or break"
        string timer_status "idle, running, paused"
        int timer_remaining_ms
        timestamp timer_ends_at
        timestamp join_before "created + 30 minutes"
        timestamp expires_at "created + 24 hours"
        timestamp created_at
    }

    ROOM_MEMBER {
        uuid id PK
        uuid room_id FK
        string nickname
        string token_hash UK "proves membership"
        timestamp joined_at
    }

    WS_TICKET {
        string id PK "hash of the ticket"
        uuid member_id FK
        timestamp expires_at "a minute"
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

- **`is_guest` and `expires_at` are unused.** They were for the guest trial,
  which was dropped (2026-12-09). Deleting a user still deletes their sessions
  (`ON DELETE CASCADE`).
- **A room is joined by code, not by account** (2026-12-07). A member is a
  row of its own with a nickname. Joining returns a random member token,
  stored as a hash like login sessions, which proves membership when asking
  for a WebSocket ticket. The room keeps only the shared timer, never anyone's
  history.
- **Planned, not built (phase 5):** `room_members.user_id`,
  `focus_sessions.room_id`, a room `status`, and `left_at`. Each member's own
  app saves their sessions, so the room never needed to know who is logged in;
  a room ends by expiring, so it needs no status. They can come back with
  friends in phase 6.
- **Presence is not stored.** A member is online while they have a row in
  `room_connections`, so there is nothing to keep in step.
- **Expired rooms are deleted when a new room is made**, with no scheduler.
  Members, tickets, and connections go with them (`ON DELETE CASCADE`).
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
  unique `room (code)`, `room_connections (room_id)` for broadcasts.
- **Times** are stored as `timestamptz` in UTC. The API sends timestamps as
  milliseconds since the Unix epoch, matching JavaScript's `Date.now()`.
- **`AI_SUMMARY` is a cache of the weekly review** (2026-12). A unique index
  on `(user_id, week_start)` keeps one copy even if two requests race, and the
  insert uses `ON CONFLICT DO NOTHING`. A saved review younger than 7 days is
  returned without asking Claude. `content` is checked by the Zod schema before
  it is saved; `model` records which model wrote it, for when the model changes.
- `FRIENDSHIP` and `SHARED_GOAL` are phase 6.

## 11. API

### Conventions

- All REST endpoints are under `/api` and use JSON.
- Request and response bodies are defined once as Zod schemas in
  `packages/shared`, and validated on both sides.
- Timestamps are milliseconds since the Unix epoch.
- Everything except sign-up, login, rooms, and health requires a logged-in
  user. Room endpoints need a member token instead.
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
| GET | `/api/sessions` | List my focus sessions | 3 |
| POST | `/api/sessions` | Save a focus session | 3 |
| GET | `/api/stats?range=week&tz=Europe/London` | My focus time and completed sessions per day, in my time zone (`range` is `week` or `month`) | 3 |
| GET | `/api/ai/weekly-summary?tz=Europe/London` | My AI review of the last 7 days, from the cache or written now. `summary` is `null` for a week with no focus. 503 when Claude is unavailable | 2026-12 |
| POST | `/api/rooms` | Create a room, returns an invite code and a member token. No login needed. | 5 |
| POST | `/api/rooms/{code}/join` | Join a room with a nickname, returns a member token. No login needed. | 5 |
| GET | `/api/rooms/{code}` | Room details and members (members only) | 5 |
| POST | `/api/rooms/{code}/ws-ticket` | Short-lived ticket to open the WebSocket, for a member token | 5 |
| WS | `wss://{api-id}.execute-api.eu-west-2.amazonaws.com/production?ticket=…` | Real-time timer sync. The ticket names the room. | 5 |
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
| Client → server | `start`, `pause`, `reset`, `skip` | none. Goes to everyone in the room. |
| Client → server | `sync` | none. Asks for the room state, for the sender only. Sent once the socket opens. |
| Client → server | `ping` | none. Sent every 5 minutes, because API Gateway closes a socket after 10 idle minutes. |
| Server → client | `state` | Room timer state, members (each with `online`), and `serverNow` |
| Server → client | `error` | `code` and `message`, for the sender only |

Messages over 1 KB are refused. Presence needs no message: the server sends a
new `state` when a socket connects, closes, or turns out to be gone.

The server is the source of truth. Clients send intents, the room Lambda
applies them with the same pure timer functions from `packages/shared`, saves
the result, and broadcasts the new state to every member.

API Gateway closes every socket after 2 hours, even an active one, and phones
drop sockets when they sleep. The client reconnects after 1, 2, 4… up to 30
seconds (at once when the page comes back into view or online), with a new
ticket each time, and reads the room state back with `sync`. A ticket request
answered with 404 means the room has closed, and the app goes back to solo.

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

### 12.3 Duo mode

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
    Note over A,GW: API Gateway cannot send before $connect completes
    A->>GW: { type: "sync" }
    GW->>RL: Message
    RL->>GW: State, for the host's socket only
    GW-->>A: { type: "state", serverNow, ... }
    Note over B,GW: The partner connects the same way, and the host hears they are online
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
    RL->>DB: Delete the connection (the partner is now away)
    RL->>GW: Send state to the host
    Note over RL: Nothing keeps running between messages
```

**Time is up, with no message.** Both clients know `endsAt`, so each one
chimes and saves its own session on time, even while reconnecting. The server
settles a finished timer the next time it reads or changes the room
(`advanceIfFinished`), so nothing has to run when the time is up.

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
- **The room code is the key.** It is 6 digits (2026-12-09), easy to type on
  a phone's number pad and to read out loud. That is only a million codes, so
  the rest of the design keeps guessing useless:
  - The code comes from `crypto.randomInt`, unique among open rooms.
  - A room holds at most two members. Once the second person is in, the room
    is closed to everyone else, so a code is only worth guessing in the
    minutes between creating a room and the partner joining.
  - Nobody can join after the first 30 minutes; any room expires after 24
    hours (and, from 5-3, when it is empty).
  - Joins are rate limited per IP address and **across the whole site**
    (see [Rate limiting](#rate-limiting)). The IP can be faked, but the
    site-wide limit cannot: at 300 joins an hour, one open room has
    about a 0.03% chance an hour of being found.

### Input validation

- Every request body, query string, and WebSocket message is validated with Zod.
- JSON bodies are limited to 10 KB.
- Task names are limited to 80 characters, in the web app and by a database constraint.

### Rate limiting

| Endpoint | Counted by | Limit |
|---|---|---|
| `POST /api/auth/login` | Email address | 10 per 15 minutes |
| `POST /api/auth/signup` | IP address | 5 per hour |
| `POST /api/auth/signup` | Whole site | 100 per hour |
| `POST /api/rooms/{code}/join` | IP address | 10 per minute |
| `POST /api/rooms/{code}/join` | Whole site | 300 per hour |
| `POST /api/rooms` | IP address | 10 per hour |
| `POST /api/rooms` | Whole site | 300 per hour |
| `GET /api/ai/weekly-summary` | User | 20 per hour |
| `GET /api/ai/weekly-summary` | Whole site, only requests that call Claude | 20 per day |

A refused request gets `429 Too Many Requests` with a `Retry-After` header.

- **The counters are in PostgreSQL** (`rate_limits`), not in memory. Lambda
  runs several copies of the API at once (up to 10 on this account) and starts
  fresh ones at any time, so counters in memory would be split between copies
  and reset by every cold start. One `INSERT … ON CONFLICT DO UPDATE` counts
  the attempt, starts a new window when the old one is over, and returns the
  count, atomically.
- **The IP address cannot be trusted.** Through the live site, Vercel sets
  `X-Forwarded-For` and does not let the visitor choose it. But the Lambda
  function URL is public (it is in `vercel.json`), and a request sent to it
  directly can carry any `X-Forwarded-For`. So every limit by IP is paired
  with one that does not depend on it.
- **Logins are counted by email**, so changing IP address does not help
  someone guessing one account's password. Every attempt counts, right or
  wrong, so a correct login cannot reset the count. The cost: anyone can pause
  logins to an account for 15 minutes by failing on purpose. A short pause,
  not a lock, keeps that harmless.
- The limits are checked before the password is hashed, the slow part.
- **The AI limit counts Claude calls, not requests.** Reading a saved review
  costs nothing, so the site-wide count goes up only just before Claude is
  called. It stops someone who signs up many accounts from running up the
  Anthropic bill; two people need about two calls a week.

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
  parameters. The Lambda function is given only each parameter's name
  (`DATABASE_URL_PARAMETER`, `ANTHROPIC_API_KEY_PARAMETER`) and reads the
  value itself at start-up, with its own role. So the secret never appears in
  the Lambda settings or in GitHub. The role may read `/pomodoro/prod/*`, so a
  new secret under that path needs no IAM change.
- The Anthropic API key is optional. Without it the API starts as usual and
  only the weekly review answers 503, so CI and local development need no key.
- Each Lambda function has its own IAM role with only the permissions it needs.
  For example, only the room Lambda may send messages to WebSocket connections.
- GitHub Actions signs in to AWS with OpenID Connect (OIDC). It gets a
  short-lived role session on each run, so no AWS access key is stored in
  GitHub. The role trusts only this repository's `main` branch, by the
  immutable subject that includes the owner and repository ids, so a new
  repository with the same name could not use it. It may only push the API
  image and update the API function; it cannot read Parameter Store.
- People use an IAM user with MFA, not the root user, and the AWS CLI signs in
  with `aws login`, which keeps short-lived credentials (up to 12 hours)
  instead of an access key.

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
| Claude is slow, overloaded, rate limited, out of credit, or refuses | "The review isn't available right now. Try again later." | 30-second timeout and one retry, then a 503 with `Retry-After`. Nothing is saved, so the next try asks again. A wrong API key is a 500 instead, so the mistake shows in the logs. |
| Claude's reply doesn't fit the schema, or is cut off | The same "try again later" | The reply is thrown away and never shown or saved |
| A free tier is used up | Vercel pauses the project; Neon suspends compute until next month | Budget alerts and the usage numbers in [Cost](#17-cost) |
| A bad deploy | Errors after a release | Point Lambda back at the previous image in ECR, or roll back the Vercel deployment |
| Data is deleted by mistake | — | Neon's restore window on the free plan (about 6 hours of history) |

The React app has an error boundary, so a bug in one component shows a
friendly message instead of a blank page.

## 15. Observability

| What | How |
|---|---|
| API logs | Logs go to stdout, and Lambda sends them to CloudWatch Logs, in the log group `/aws/lambda/pomodoro-api`, kept for 14 days. Passwords, cookies, tokens, and connection strings are never logged. Structured JSON logs (pino) with a request id **(proposed)**. |
| Deploys | Each deploy ends by calling `/api/health` on the new version, so a version that cannot start or reach the database fails the workflow. |
| Health | `GET /api/health` returns 200 and checks the database connection. |
| Metrics | Built-in CloudWatch metrics for Lambda (invocations, duration, errors, throttles) and API Gateway (connections, messages). |
| Frontend errors | Error boundary in React. Sentry in phase 6. |
| AI review | Each 503 logs `AI weekly review unavailable: <reason>` (for example `timeout`, `rate_limited`, `spend_limit`, `refusal`), with the original error. The reason is never sent to the browser. |
| Costs | AWS Budgets alerts and AWS Cost Explorer. Usage pages on Vercel and Neon. Usage and spend limits in the Claude Console. |

## 16. Environments and CI/CD

### Environments

| Environment | Frontend | Backend | Database |
|---|---|---|---|
| Local | `npm run dev` | `npm run dev:api` | Neon `dev` branch |
| Preview | Vercel preview deployment for each pull request | — | — |
| Production | Vercel, from `main` | AWS Lambda (`pomodoro-api`), from `main` | Neon `production` branch |

The `dev` branch is a copy-on-write child of `production`, so it costs almost
no storage. The API reads `DATABASE_URL` from `.env` locally, and from
Parameter Store on Lambda.

### Pipeline

```mermaid
flowchart LR
    Push["Push or pull request"] --> CI["ci.yml: lint, type check,<br/>test, build"]
    Push -->|"main"| Web["Vercel builds<br/>and deploys web"]
    Push -->|"main, API changed"| Test["deploy-api.yml:<br/>test the API"]
    Test -->|"fails"| Stop(["Nothing deployed"])
    Test -->|"passes"| Login["Sign in to AWS<br/>with OIDC"]
    Login --> Image["Build the arm64 image<br/>on an arm64 runner"]
    Image --> ECR["Push to Amazon ECR,<br/>tagged with the commit"]
    ECR --> Deploy["Point Lambda at<br/>the new image"]
    Deploy --> Health["Call /api/health"]
```

- **Only API changes deploy the API.** The workflow runs when `apps/api`,
  `packages/shared`, the lockfile, or the workflow itself changes. It has its
  own test job, because one workflow cannot wait for another's result on a
  push.
- **Image tags are the commit** (`git rev-parse --short HEAD`), and the ECR
  repository refuses to overwrite a tag. A tag always means the same code, and
  rolling back is pointing Lambda at an older tag. A re-run of the same commit
  reuses the image it already pushed.
- **Images are single-architecture.** Lambda does not run multi-architecture
  images, and Docker adds attestation manifests by default, which make one, so
  the build uses `--provenance=false --sbom=false`.
- **Migrations are run by hand, before the deploy**, with the direct (not
  pooled) connection string typed into `read -s`, so it stays out of the shell
  history. Every migration so far only adds things, so the running version
  never notices, and the new version finds its tables ready (expand, then
  deploy). Running them from the workflow would mean giving GitHub the
  database password, which the current design avoids.

## 17. Cost

Free tier numbers come from the providers' official pages (see
[References](#21-references)). They change over time, so check them again
before deploying.

| Service | Free tier (as of 2026-11) | Our estimate | Risk |
|---|---|---|---|
| Vercel Hobby | About 100 GB fast data transfer per month; personal, non-commercial use only; the project is paused, not billed, if it goes over | About 100 MB | Very low |
| AWS Lambda | 1 million requests and 400,000 GB-seconds per month, always free | About 155,000 requests; about 15,000 GB-seconds at 512 MB | Very low |
| Lambda function URL | No charge of its own; only the Lambda use behind it | — | Very low |
| API Gateway WebSocket API | 1 million messages and 750,000 connection minutes per month for new customers' first 12 months, which this account may not get (see below). Otherwise about $1 per million messages and $0.25 per million connection minutes | About 3,000 messages and 7,200 connection minutes | Very low: about **$0.01 a month**, counted from the start |
| Neon Free | 100 CU-hours of compute and 1 GB storage per project; scales to zero after 5 minutes | About 25 CU-hours; under 10 MB | Low |
| Amazon ECR | 500 MB of private storage per month for new customers' first year, which this account may not get. Otherwise $0.10 per GB-month. Transfer to Lambda in the same Region is free | Up to three images of about 100 MB compressed (measured), sharing most layers | Very low: about **$0.01–0.03 a month**, counted from the start |
| Parameter Store | Standard parameters: no charge, at the default throughput | 2 parameters (`DATABASE_URL`, `ANTHROPIC_API_KEY` under `/pomodoro/prod/`), read once per cold start | Very low |
| Claude API (Opus 5.6) | No free tier: $4 per million input tokens and $20 per million output tokens, billed from prepaid credits | Two people, one review each a week, about $0.01–0.02 each: about **$0.10 a month** | Low: capped by the prepaid balance |
| CloudWatch | 5 GB of logs per month, always free | Well under 1 GB | Very low |
| AWS Budgets | Budgets and alerts are free | 2 budgets | None |
| GitHub Actions | Standard runners, including the arm64 Linux ones, are free and unlimited for public repositories | — | Very low |

**Expected total:** a few cents a month for API Gateway and ECR, counted from
the first month (see the account plan below). This is the price of using AWS
instead of Cloud Run (see [Why AWS for the backend](#why-aws-for-the-backend)).

**The AWS account plan.** AWS accounts created after 2025-07-15 choose a Free
plan or a Paid plan. The Free plan never charges, but it is only for customers
new to AWS, and it ends after 6 months or when its credits run out. Our account
is on the **Paid plan with no credits**, because an AWS account already existed
for the same person. Usage is billed from the start, and AWS has no hard spending
cap on this plan: budgets only send alerts. The guard rails below, MFA on the
root user, and no long-lived access keys keep the risk small. The "12 months
free" offers in the table above are for new customers, and the AWS pages do not
say whether this account gets them, so the estimates assume it does not.

**Guard rails:**

- A zero spend budget, which sends an alert on the first cent, and a $1 monthly
  budget with alerts on actual and forecast spend. The alert email address is
  verified: since 2026-09-30, AWS sends budget alerts only to verified
  addresses.
- An ECR lifecycle policy that keeps only the latest three images (enough to
  roll back).
- CloudWatch log retention of 14 days, so old logs do not pile up.
- No separate Lambda concurrency cap: this account's whole limit is 10
  concurrent executions, which is too low to reserve from, and already bounds
  how fast the API can run up a bill.
- Rate limits on login and sign-up (see [Rate limiting](#rate-limiting)), since
  the function URL can be called directly.
- **Anthropic has a hard stop, unlike AWS.** The account is prepaid ($5) with
  auto-reload off, and has a monthly spend limit, so Claude can never cost more
  than that. In the app: one review per person every 7 days, no call for an
  empty week, a site-wide cap of 20 Claude calls a day, effort `low`, and
  `max_tokens` 8,000 as a ceiling per call.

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
| Logging in is optional; without it, history stays on the device | The timer is useful at once, with nothing to sign up for. An account adds history on every device and stats. |
| Unsaved sessions wait in a per-user outbox in localStorage | Optimistic UI: a finished session shows at once, even offline. Idempotent saves make every retry safe. One outbox per user, so after a logout nothing is sent to the next person's account. |
| A session the server refuses (400, 403, 409) is dropped from the outbox | Retrying can never succeed, and keeping it would block everything behind it (a poison message). Offline, 401, 408, 429, and 5xx are retried. |
| After login, the app asks before adding this device's sessions to the account | A shared phone or laptop may hold someone else's sessions. The import moves them into the outbox first and off the device only after, so an interrupted import can run again without saving anything twice. |
| The timer is saved on every change and restored when the app opens | Saved as `endsAt`, a running timer needs no catch-up. Only changes are saved, not every tick. |
| A session that ended while the app was closed counts | Closing and reopening should end the same way as keeping the tab open. It is recorded at its real end time, once the app knows whose history it goes into. |
| Duo rooms are joined by code, with no login (2026-12-07) | Login (where history is kept) and real-time sync are separate concerns. Two people can start at once, visitors can try it with two tabs, and the room holds no one's data. The code is the key, so it is short-lived, closed once two people are in, and rate limited. |
| Room codes are 6 digits (2026-12-09) | Easy to type on a phone's number pad and to read out loud. A million codes is few, so the room closes once two people are in, an unjoined room expires soon, and failed joins are limited across the whole site, not only per IP. |
| No guest trial (2026-12-09) | The timer and duo mode already work without an account, and stats take a 30-second sign-up. The time went to duo mode. |
| People use an IAM user with MFA and `aws login`, not IAM Identity Center | Identity Center would have created an AWS Organization, and AWS says that ends free tier credits. `aws login` still keeps only short-lived credentials (up to 12 hours), with no access key on disk. |
| Lambda Web Adapter, not Lambda Web Functions | Web Functions (2026-10) runs Express with no adapter, but it was not in London, takes only .zip files, and bills memory while idle. The Express code would move over unchanged. |
| The API reads its secret from Parameter Store at start-up | The function only gets the parameter's name. The secret is not in the Lambda settings, and the deploy (a person or GitHub Actions) never sees it. Costs one call per cold start. |
| One container image for local and Lambda, arm64, run as a non-root user | Multi-stage build with production dependencies only, and a `.dockerignore` that lists what may go in, so a new file (like `.env`) never does by accident. |
| Image tags are the commit, and ECR refuses to overwrite them | A tag always means the same code. Rolling back is pointing Lambda at an older tag. |
| GitHub Actions deploys with OIDC, as a role that trusts only this repository's `main` | No AWS key in GitHub. The trust uses GitHub's immutable subject (owner and repository ids), so a new repository with the same name could not use the role. The role cannot read the database secret. |
| Vercel's rewrite caching is off for `/api` | Projects created after 2026-04-06 cache rewrite responses by `Cache-Control`. API answers differ per user, so none may be cached. |
| Rate limit counters in PostgreSQL; logins counted by email | Lambda's copies share no memory and restart at any time. The IP address can be faked by calling the function URL directly, but the email being guessed cannot. |
| Migrations run by hand before the deploy, adding only (expand, then deploy) | The running version ignores new tables, and GitHub never needs the database password. |
| A finished room session is settled when the room is next read or changed (2026-12-10) | Lambda runs only per event, so nothing could wait 25 minutes. Storing `endsAt` makes the answer the same whenever it is asked. No EventBridge schedule to create, cancel, and pay for. |
| The room Lambda is a zip on the Node.js runtime, bundled by esbuild (2026-12-10) | Lambda Web Adapter does not handle WebSocket events. The zip is the documented way, starts fast, and gets its own IAM role: only it may send to sockets. |
| Room logic returns what to send, and sends nothing itself | `roomHub` (pure) and `roomEvents` (database) run behind API Gateway and the local `ws` server alike, and are tested with PGlite, no AWS mocks. |
| Clients send intents and wait for the server's state | Showing a guess first could leave two screens disagreeing. The answer takes about a tenth of a second. |
| Two clicks at once are applied one after the other (`SELECT … FOR UPDATE`) | Both start the same countdown instead of two different ones. |
| Presence comes from open sockets, not a column | Nothing to keep in step. A socket found gone when sending also counts, because `$disconnect` can come late after a phone sleeps. |
| Invite links use `?room=`, with no router (2026-12-10) | One screen with dialogs still needs no routing library (YAGNI). |
| The weekly review uses Claude Opus 5.6 at effort `low` (2026-12) | Best writing quality, and server-side fallbacks if a request is refused. At two people a week the cost is cents either way. The model name is one constant, so moving to Haiku is a one-line change. |
| A rolling 7 days, not a calendar week (2026-12) | Any day you press the button you get a full week, and it matches the stats chart's `week` range. A calendar week would give Monday a one-day review. |
| Structured outputs plus a Zod schema shared with the web app | The API limits Claude to the schema's shape, and Zod checks the lengths the API can't. The same type describes the response on both sides. |
| Totals are worked out in SQL; Claude only writes words | Models can miscount. Sending totals keeps the prompt small and leaves nothing to add up. |
| Task names go to Claude as JSON inside `<focus_data>`, with `<` escaped | They are typed by users. Escaping stops a name from closing the tag, and the system prompt says the block is data. Claude has no tools, so the worst case is an odd sentence. |
| No prompt caching for the review | The system prompt is shorter than the minimum cacheable length, and each user asks at most once a week, far longer than the cache lasts. |
| The Claude client is passed into `createApp` | Tests use a fake client, so CI needs no key and never spends money. |
| Room membership is kept in localStorage, not sessionStorage | On a phone, a closed tab loses sessionStorage, and a full room cannot be joined again. Trying it on one computer needs a private window. |

## 19. Open decisions and risks

### Open decisions

| Topic | Options | Leaning | Decide in |
|---|---|---|---|
| Infrastructure as code | Keep the documented CLI commands, or Terraform | Terraform | Phase 6 |

Decided in phase 4 (see [Key design decisions](#18-key-design-decisions)):
Lambda Web Adapter over Web Functions, 512 MB of memory (cold start about 3
seconds, including Parameter Store and the database), rate limit counters in
PostgreSQL, infrastructure set up with the AWS CLI, and no guest trial.
Decided in phase 5: no router (invite links use `?room=`), a zip room Lambda,
and lazy settling instead of a scheduler.

### Risks

| Risk | Impact | Mitigation |
|---|---|---|
| AWS is new to us, and has more moving parts than Cloud Run | Phases 4–5 take longer | Set up one piece at a time and test each; cut scope as below |
| Every WebSocket message opens a database connection from a fresh Lambda | Slow messages, or too many connections | Use Neon's connection pooler, and reuse the connection while a Lambda stays warm. Measured: 30–65 ms per message once warm |
| `$disconnect` can arrive minutes late after a phone sleeps | The partner shows as online for a while | A socket found gone when sending is removed at once; acceptable for two people |
| Cold starts make the first visit feel slow | Visitors may leave | Loading screen; the solo timer works without the API |
| The client IP can be faked by calling the function URL directly | Limits by IP can be dodged | Logins are limited by email, and every limit by IP has a site-wide one beside it |
| A crafted task name tries to steer Claude (prompt injection) | A strange review for that user only | Data and instructions kept apart, `<` escaped, a fixed output schema, and no tools |
| An AI review states something wrong | A misleading note | Claude gets only correct totals; the card and the user guide say it was written by AI |
| Free tier terms change | Unexpected limits or costs | Re-check official pages before each deploy phase; budget alerts |
| Schedule slips | Phase 5 late | The guest trial is already cut; cut duo presence animations next |

## 20. Delivery plan

| Phase | Scope | Target |
|---|---|---|
| 1 | Solo timer, panda scene, sound, task names, localStorage, deploy to Vercel | 2026-11-27 |
| 2 | PWA: install, offline, update prompt, "time is up" card | 2026-11-28 (done 2026-11-30) |
| 3 | Monorepo, Express API, PostgreSQL, accounts, stats, offline sync, timer restore | 2026-12-01 (done 2026-12-07) |
| 4 | Docker, AWS Lambda, ECR, Parameter Store, deploy with OIDC, rate limiting (guest trial dropped) | 2026-12-03 (done 2026-12-09) |
| 5 | Duo mode with API Gateway WebSocket, joined by a 6-digit room code; two pandas and presence | 2026-12-11 (done 2026-12-10) |
| AI | Weekly review written by Claude: structured outputs, a 7-day cache, rate and spend limits; header, help dialog and user guide | Done 2026-12 |
| 6 | Friends, shared goals, Playwright, Terraform, Sentry | Next |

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
- [Claude API pricing](https://platform.claude.com/docs/en/about-claude/pricing)
- [Claude API rate limits and spend limits](https://platform.claude.com/docs/en/api/rate-limits)
- [Claude structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)
