# Taskora

**Plan Smarter. Work Better. Achieve More.**

Taskora is a full-stack project management app: workspaces, projects, tasks, assignments, a Kanban board, a calendar and a live dashboard — backed by a real Express API and MongoDB, with cookie-based authentication.

| Dashboard | Board |
|---|---|
| ![Dashboard](docs/screenshots/dashboard.png) | ![Board](docs/screenshots/board.png) |
| **Projects** | **Calendar** |
| ![Projects](docs/screenshots/projects.png) | ![Calendar](docs/screenshots/calendar.png) |
| **Live bug tracker** | **Bug detail and hand-over** |
| ![Bugs](docs/screenshots/bugs.png) | ![Bug detail](docs/screenshots/bug-detail.png) |
| **Team messaging** | **Messaging on mobile** |
| ![Messages](docs/screenshots/messages.png) | <img src="docs/screenshots/messages-mobile.png" width="240" /> |
| **Dark theme** | **Mobile** |
| ![Dark](docs/screenshots/dashboard-dark.png) | <img src="docs/screenshots/mobile.png" width="240" /> |


---

## Features

- **Accounts** – register, sign in, sign out, password reset by email, persistent sessions, profile, change password (signs out other devices).
- **Workspaces** – every account gets a personal workspace; create more, add registered users by email, switch workspaces from the sidebar.
- **Projects** – create / view / edit / delete, status, priority, start date and deadline, search, filter, sort, pagination. Progress is **calculated from tasks** (completed ÷ total), never typed in.
- **Tasks** – full CRUD, assignee, due date, priority, status, labels, subtasks; search, filter by project / status / priority / assignee, sort by deadline or creation date, "overdue only", clear-all-filters, overdue indicators.
- **Kanban board** – four columns, drag and drop (desktop) plus a move menu on every card (touch / keyboard). Changes are saved immediately; project progress and dashboard numbers follow.
- **Calendar** – month grid, tasks on due dates, previous / next / today, select a day, create and edit tasks from the calendar, upcoming and overdue lists.
- **Real-time bug tracker** – anyone on the team can report a bug (severity, steps to reproduce, optional assignee). Bugs get readable ids (`BUG-1`, `BUG-2`…). **Any teammate can assign a bug or hand it over to someone else**, with an optional note, straight from the list or the detail panel. Everything is pushed live to every member of the workspace: new bugs appear without reloading, the person you assign gets a notification and a badge on the sidebar, and changed rows briefly highlight. Each bug has a timeline (reported, assigned, status changes, comments) and a status flow of Open → In Progress → Resolved → Closed.
- **Real-time team messaging** – a **General** channel for the whole workspace plus **one-to-one direct messages** with every teammate. Messages arrive instantly, with typing indicators ("Maya is typing"), green online dots, unread counts per conversation, a sidebar badge, a `(3)` count in the browser tab title, and a toast when a direct message arrives while you're elsewhere in the app. Messages appear the moment you send them (and show "Not sent · Retry" if the network fails), links are clickable, history loads in pages, and you can delete your own messages (workspace owners and admins can also remove channel messages). Direct messages are visible only to the two people in them.
- **Dashboard** – totals, active / completed projects, due-soon and overdue counts, completion ring, task-status chart, project-progress chart, recent projects, my tasks, upcoming deadlines, recent activity, and an empty state for new accounts. Every number comes from the database.
- **Settings** – profile, theme (light / dark / system), notification preferences, password, sign out.
- **Design** – collapsible sidebar, light and dark themes, responsive from phone to desktop.

### How real-time works
The browser opens one **Server-Sent Events** connection (`GET /api/events`, authenticated by the same session cookie). The API keeps an in-memory list of connected members per workspace and pushes events to them: `bug.*` (bugs), `chat.message`, `chat.deleted`, `chat.typing`, `chat.read` (messaging) and `presence` (who is online). Only members of a workspace ever receive its events, and direct-message events go only to the two participants. A removed member stops receiving events immediately. Sending and typing use ordinary `POST` requests; the stream is only for receiving.

Presence has a 5-second grace period, so reloading a page doesn't flash someone offline, and a person with several tabs open stays online until they close the last one.

- A "Live" badge on the Bugs page shows the connection state. If the stream cannot be held open, the badge changes to "Refreshing every 15s" and the app polls instead, so it never silently goes stale.
- The hub lives in the memory of one API process. That is correct for a single Render instance; if you scale to several instances you need a shared pub/sub (for example Redis) so an event reaches clients connected to another instance.
- Notifications are in-app only (toast, sidebar badges and the tab title). Someone who is offline sees the badge and the "Assigned to me" tab when they next open the app; nothing is emailed.

### Definitions used by the dashboard
- *Active projects* = projects with status **In Progress**.
- *Due soon* = open tasks due today through the next 7 days.
- *Overdue* = open tasks whose due date is before today.
- Due dates are **calendar dates**. They are stored as UTC midnight and the browser always reads the `YYYY-MM-DD` part, so a task due "Oct 20" is Oct 20 for everyone, in every timezone. The browser sends its own "today" so overdue is judged in the viewer's local day.

## Technology

| Layer | Stack |
|---|---|
| Frontend | React 18, Vite, React Router, Axios, Context API, Lucide icons, Recharts, plain CSS (no UI framework) |
| Backend | Node.js (ESM), Express 4, Mongoose 8, JWT, bcryptjs, Zod, Helmet, CORS, express-rate-limit |
| Database | MongoDB (Atlas free tier recommended) |
| Hosting | Netlify (frontend), Render (API), MongoDB Atlas |

## Folder structure

```
taskora/
├─ client/
│  ├─ public/               favicon, _redirects (SPA fallback)
│  ├─ src/
│  │  ├─ components/        shell, task editor, kanban, tables, charts, UI primitives
│  │  ├─ pages/             Dashboard, Projects, ProjectDetail, Tasks, Board, Calendar, Team, Settings, auth
│  │  ├─ context/           Auth, Workspace, Theme, Toast
│  │  ├─ hooks/             useFetch, useDebounce, useMoveTask
│  │  ├─ services/          axios instance + one service per API area
│  │  ├─ utils/             dates, formatting, constants
│  │  ├─ styles/            base.css (tokens + components), layout.css, pages.css
│  │  ├─ App.jsx
│  │  └─ main.jsx
│  ├─ netlify.toml, .env.example, package.json
├─ server/
│  ├─ config/               env + database connection
│  ├─ controllers/          auth, workspace, project, task, dashboard
│  ├─ middleware/           auth (+CSRF), validate, sanitize, rate limits, error handler
│  ├─ models/               User, Workspace, Project, Task, Activity
│  ├─ routes/
│  ├─ services/             access control, activity log, progress, session tokens
│  ├─ validators/           Zod schemas
│  ├─ scripts/seed.js       local demo data
│  ├─ tests/                API integration tests
│  ├─ app.js, server.js, .env.example, package.json
├─ docs/screenshots/
├─ .gitignore
└─ README.md
```

---

## Run it locally (Windows)

Prerequisites: [Node.js 18.18+](https://nodejs.org) and a MongoDB connection string (free Atlas cluster – see below – or a local MongoDB).

### 1. Database (MongoDB Atlas)
1. Create an account at <https://www.mongodb.com/cloud/atlas> and create a free **M0** cluster.
2. **Database Access → Add New Database User** (username + password; "Read and write to any database").
3. **Network Access → Add IP Address**. For development use *Add Current IP Address*. For Render's free tier, which has no fixed outbound IP, you will need `0.0.0.0/0` – only do this with a strong database password.
4. **Connect → Drivers** and copy the connection string. Put your database name before the `?`, e.g.
   `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/taskora?retryWrites=true&w=majority`
   (URL-encode special characters in the password.)

### 2. API
```powershell
cd taskora\server
copy .env.example .env
notepad .env
```
Fill in `MONGODB_URI`, and a long random `JWT_SECRET`. To generate one:
```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```
Then:
```powershell
npm install
npm run dev
```
The API runs at <http://localhost:5000> (health check: `/api/health`).

### 3. Frontend
In a second terminal:
```powershell
cd taskora\client
copy .env.example .env
npm install
npm run dev
```
Open <http://localhost:5173> and create an account.

### Optional: demo data
```powershell
cd taskora\server
npm run seed
```
Creates a sample workspace with three accounts (`demo@taskora.app`, `maya@taskora.app`, `dev@taskora.app`, password `Demo1234`). The seed script refuses to run when `NODE_ENV=production`; never create these accounts on a public deployment.

## Environment variables

**server/.env**

| Variable | Purpose |
|---|---|
| `PORT` | API port (default 5000; Render sets it for you) |
| `MONGODB_URI` | MongoDB connection string |
| `JWT_SECRET` | Signs session tokens. 32+ characters in production (the server refuses to start otherwise) |
| `CLIENT_URL` | Allowed frontend origin(s) for CORS, comma-separated |
| `NODE_ENV` | `development` or `production` |
| `COOKIE_SAMESITE` | *(optional)* `lax` / `strict` / `none`. Default: `lax` in development, `none` in production |
| `TRUST_PROXY` | *(optional)* number of proxies in front of the API. Default 1; use 2 with the Netlify proxy |
| `BREVO_API_KEY` | Brevo API key used to send transactional emails over HTTPS |
| `SMTP_FROM` | Verified sender address for password reset emails |

Password recovery requires a Brevo API key and the verified sender address `taskora.workspace@gmail.com` in `SMTP_FROM`. Emails are sent through Brevo's transactional email API over HTTPS. Reset links expire after one hour and can only be used once.

**client/.env** – only one value, and it is public by design:

| Variable | Purpose |
|---|---|
| `VITE_API_URL` | API base URL, e.g. `http://localhost:5000/api` |

Never put secrets in the client environment; everything prefixed `VITE_` is shipped to the browser. `.env` files are git-ignored.

---

## Deployment

### Backend on Render
1. Push the repo to GitHub.
2. Render → **New → Web Service** → pick the repo.
3. **Root Directory:** `server` · **Build Command:** `npm install` · **Start Command:** `npm start`.
4. Environment variables: `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET` (32+ chars), `CLIENT_URL` = your Netlify URL (no trailing slash).
5. Deploy and open `https://YOUR-API.onrender.com/api/health`.

### Frontend on Netlify
1. Netlify → **Add new site → Import from Git**.
2. **Base directory:** `client` · **Build command:** `npm run build` · **Publish directory:** `dist`.
3. Environment variable `VITE_API_URL` (see below).
4. `client/public/_redirects` already contains the SPA fallback so React Router deep links work.

### Frontend on Vercel
Set the project root to `client`, the build command to `npm run build`, and the output directory to `dist`. `client/vercel.json` rewrites direct route requests (including `/reset-password?token=...`) to the SPA entry point so React Router can render them.

On Render, ensure `CLIENT_URL` starts with your Vercel site origin (for example, `https://your-taskora.vercel.app`). The backend uses its first configured URL as the base for password-reset links.

### Choose how the browser reaches the API
Sessions use an **HttpOnly cookie**. Netlify and Render are different sites, so there are two options:

> **Real-time and the Netlify proxy:** Netlify's proxy is not built for long-lived streaming connections, so with option A the bug tracker will normally fall back to refreshing every 15 seconds (the page tells you with a "Refreshing every 15s" badge). Everything still works, but changes are not instant. For truly live updates use option B or, best, a custom domain with the app and API on sibling subdomains.

**A. Netlify proxy (recommended – cookie stays first-party).**
Safari and some other browsers block third-party cookies, which would make a direct cross-site setup fail for those users. Instead, let Netlify forward `/api` to Render:
1. In `client/public/_redirects`, uncomment the proxy line and set your Render host.
2. Set Netlify `VITE_API_URL=/api`.
3. On Render set `TRUST_PROXY=2` so rate limiting sees real client IPs.
4. Note: Netlify proxy requests time out after about 26 seconds, which a Render free instance waking from sleep may exceed. The first request after idle can fail; retrying works.

**B. Direct cross-site.** Set `VITE_API_URL=https://YOUR-API.onrender.com/api` and keep Render's default `COOKIE_SAMESITE=none`. Works in browsers that allow third-party cookies; expect problems in Safari.

For either option, the best long-term fix is a custom domain with the app and API on sibling subdomains (e.g. `app.example.com` and `api.example.com`), then set `COOKIE_SAMESITE=lax`.

### Free-tier realities (verify current limits)
Free plans change. At the time of writing, free Render web services spin down after inactivity (first request is slow), and Atlas M0 clusters have storage and connection limits. Check each provider's pricing page before relying on them.

### Smoke test after deploying
Register → sign out → sign in → create a project → add a task → move it on the board → check the dashboard numbers → sign out.

---

## Security notes

- Passwords are hashed with bcrypt (cost 12). Hashes are never selected by default and are stripped from every JSON response.
- Sessions are JWTs in an **HttpOnly, Secure (in production)** cookie – never in `localStorage`.
- **CSRF:** the JWT carries a random token that the API returns on login / `/auth/me`. The frontend keeps it in memory and sends it as `X-CSRF-Token` on every non-GET request; the API rejects requests where it is missing or wrong. CORS only allows `CLIENT_URL`.
- Changing a password bumps a per-user token version, instantly invalidating every other session.
- **Authorization is enforced on the server for every resource.** Projects and tasks are only reachable by members of their workspace; non-members receive `404` (the resource's existence is not revealed). Ownership, workspace and creator come from the session and the stored records, never the request body, and unknown body fields are rejected. Assignees must be workspace members.
- Input is validated with Zod (types, lengths, enums, dates). Keys beginning with `$` or containing `.` are stripped to prevent NoSQL operator injection; search text is regex-escaped.
- Chat: every request re-checks workspace membership and conversation access on the server; a direct-message id must be the canonical sorted pair of the two participants, and the other person must be in the workspace. Message bodies are plain text, rendered by React (never as HTML), and only `http(s)` links are made clickable. Messages are stored in your database as plain text and are **not** end-to-end encrypted, so anyone with database access can read them.
- Rate limits: 10 failed logins / 15 min / IP, 10 registrations / hour / IP, 600 API requests / 15 min / IP.
- Helmet security headers, 100 KB JSON body limit, generic error messages and no stack traces in production.

### Roles
`owner` and `admin` can rename the workspace, add and remove members, and edit or delete any project. Any member can create projects and tasks and update any task. A task can be deleted by its creator or an owner / admin. A project can be edited or deleted by its creator or an owner / admin.

---

## API reference

Base URL: `/api`. Responses are `{ success: true, data, pagination? }` or `{ success: false, message, errors? }` (`errors` maps field names to messages). All routes except register, login, logout and health require the session cookie; non-GET requests also need `X-CSRF-Token`.

### Auth
| Method | Path | Description |
|---|---|---|
| POST | `/auth/register` | `{ name, email, password }` → creates user + personal workspace, sets cookie, returns `{ user, csrfToken }` |
| POST | `/auth/login` | `{ email, password }` → `{ user, csrfToken }` |
| POST | `/auth/logout` | Clears the cookie |
| GET | `/auth/me` | Current user and a fresh `csrfToken` |
| PATCH | `/auth/profile` | `{ name?, profile?: { jobTitle, bio, location }, preferences?: { theme, notifications } }` |
| PATCH | `/auth/change-password` | `{ currentPassword, newPassword }` |

### Workspaces
| Method | Path | Description |
|---|---|---|
| POST | `/workspaces` | `{ name }` |
| GET | `/workspaces` | Workspaces you belong to (with `myRole`) |
| GET | `/workspaces/:id` | Detail with populated members |
| PATCH | `/workspaces/:id` | Rename (owner/admin) |
| POST | `/workspaces/:id/members` | `{ email, role?: 'member' \| 'admin' }` – adds an existing user (owner/admin) |
| DELETE | `/workspaces/:id/members/:userId` | Remove a member, or leave yourself. Their tasks become unassigned |

### Projects
| Method | Path | Description |
|---|---|---|
| POST | `/projects` | `{ workspace, name, description?, startDate?, deadline?, status?, priority? }` |
| GET | `/projects` | Query: `workspace, status, priority, search, sort (-updatedAt\|name\|-createdAt\|deadline\|-deadline), page, limit` |
| GET | `/projects/:id` | Includes `progress { total, completed, inProgress, pending, percent }` and `canManage` |
| PATCH | `/projects/:id` | Any of the create fields except `workspace` |
| DELETE | `/projects/:id` | Also deletes the project's tasks and activity |

### Tasks
| Method | Path | Description |
|---|---|---|
| POST | `/tasks` | `{ project, title, description?, assignee?, status?, priority?, dueDate?, labels?, subtasks? }` |
| GET | `/tasks` | Query: `workspace, project, status, priority, assignee (id\|me\|unassigned), search, overdue, today, dueFrom, dueTo, sort (dueDate\|-dueDate\|createdAt\|-createdAt), page, limit (max 200)`. `dueDate` sorts undated tasks last |
| GET | `/tasks/:id` | |
| PATCH | `/tasks/:id` | Any create field except `project` |
| DELETE | `/tasks/:id` | Creator or owner/admin |

### Bugs
| Method | Path | Description |
|---|---|---|
| POST | `/bugs` | `{ project, title, description?, steps?, severity?, assignee? }` – reporter is always you |
| GET | `/bugs` | Query: `workspace, project, status, severity, assignee (id\|me\|unassigned), active, search, sort, page, limit` |
| GET | `/bugs/summary` | `?workspace` → `{ open, critical, assignedToMe, unassigned }` (powers the sidebar badge) |
| GET | `/bugs/:id` | Full bug with timeline |
| PATCH | `/bugs/:id` | `{ title?, description?, steps?, severity?, status? }` |
| POST | `/bugs/:id/assign` | `{ assignee: id \| null, note? }` – any workspace member can assign or hand over; assignee must be a member |
| POST | `/bugs/:id/comments` | `{ message }` |
| DELETE | `/bugs/:id` | Reporter or owner/admin |
| GET | `/events` | Server-Sent Events stream: `ready`, `bug.created`, `bug.updated`, `bug.assigned`, `bug.deleted` |

### Chat
Conversation ids (`thread`) are `general` for the workspace channel, or `dm:<idA>:<idB>` (the two user ids, sorted) for a direct message.

| Method | Path | Description |
|---|---|---|
| GET | `/chat/threads` | `?workspace` → General plus a direct conversation with each other member: last message, unread count, and the total unread |
| GET | `/chat/unread` | `?workspace` → `{ unread }` (powers the sidebar badge) |
| GET | `/chat/messages` | `?workspace&thread&limit&before` → messages oldest to newest, `hasMore`. `before` is an ISO date for paging back |
| POST | `/chat/messages` | `{ workspace, thread, body (1–2000 chars), clientId? }`. Sender is always you. 40 per minute per person |
| DELETE | `/chat/messages/:id` | Your own message; owners/admins can also delete channel messages |
| POST | `/chat/read` | `{ workspace, thread }` → marks the conversation read (also clears the badge in your other tabs) |
| POST | `/chat/typing` | `{ workspace, thread }` → tells the others you're typing (throttled server-side) |

### Dashboard
| Method | Path | Description |
|---|---|---|
| GET | `/dashboard/stats` | `?workspace&today` – project and task counts, completion rate, status breakdown, my tasks, recent projects, project progress |
| GET | `/dashboard/recent-activity` | `?workspace` or `?project`, `limit` |
| GET | `/dashboard/upcoming-deadlines` | `?workspace&today&days` → `{ upcoming, overdue }` |

---

## Tests

```powershell
cd server
npm test
```
The suite (`server/tests/api.test.js`, `bugs.test.js` and `chat.test.js`, 28 tests) starts the real Express app against a real MongoDB-compatible database and covers registration and validation, password hashing, login / logout / invalid sessions, CSRF, project and task CRUD, filters and sorting, project progress, dashboard statistics, authorization between two users, workspace membership and assignment, NoSQL operator injection, profile and password changes (including session invalidation), cascade deletes, and the bug tracker: numbering, assigning and handing over, comments, filters, permissions, and live event delivery over a real event stream (members receive events, outsiders and removed members do not). The chat tests cover channel and direct messages and their privacy, validation, unread counts, history paging, typing, deletion rules, presence and removing a member.

By default it connects to `mongodb://127.0.0.1:27017/taskora_test` and **drops that database** on start. Point it elsewhere with `MONGODB_URI_TEST`. Never aim it at real data.

### What has and hasn't been verified

Verified during development:
- All 28 API integration tests pass.
- A scripted headless-Chromium run through the real UI: register (including validation errors) → session survives reload → create project → create tasks → drag a card to another column and use the move menu (both persisted) → project progress and dashboard statistics update → sign out → protected routes redirect to login. No console errors.
- Real-time, with two separate browsers signed in as two teammates: one reported a critical bug and assigned it; it appeared on the other's open page in about 0.3 s with a notification and updated sidebar badge, without a reload. The second teammate then handed it to a third person with a note, and the first teammate's list updated live. With the stream blocked, the page switched to "Refreshing every 15s" and still picked up a new bug (about 15 s).
- Messaging, with two separate browsers as two teammates: the typing indicator appeared, a General message arrived on the other screen in about 0.2 s without a reload, a direct message produced a toast plus sidebar and tab-title unread counts that cleared when the conversation was opened, presence dots showed who was online, a link rendered as a safe external link, a reply came back live, and a deleted message vanished live from the other screen. A third person's direct messages were not visible to the second.
- Layouts checked at 390 px, 820 px and 1440 px with no horizontal overflow, in light and dark themes.
- Production mode sends the session cookie as `HttpOnly; Secure; SameSite=None`, rejects other origins and returns no stack traces.

**Not** verified (needs your accounts, so please test after deploying):
- MongoDB Atlas itself. Tests ran against a MongoDB-compatible engine (FerretDB) because Atlas was not reachable from the build environment. The code uses only standard Mongoose features, but run `npm test` against a scratch Atlas database if you want certainty.
- The Render and Netlify deployments, the Netlify proxy option and cross-site cookies in real browsers.
- Real-time through Netlify's proxy and Render's network in production. Locally the stream works; behind a proxy it may fall back to polling as described above.
- Email invitations – not implemented. Members must already have an account; notification preferences are stored but no emails are sent yet.

## Ideas for later
Email invitations and notifications, file sharing and message editing in chat, group conversations, task comments and attachments, per-project membership, role changes, recurring tasks, a Redis-backed rate limiter if you run more than one API instance.
