# Taskora

**Plan smarter. Work better. Achieve more.**  

Taskora is a full-stack project management application for planning projects, coordinating tasks, reporting bugs, and communicating with teammates.

![Taskora Dashboard](docs/screenshots/dashboard.png)

## Features

### Accounts and access
- Email/password registration and login
- HttpOnly JWT sessions with CSRF protection
- Logout and password change with session invalidation
- Password reset by Brevo email
- Profile details, theme preferences, and notification preferences
- Automatic personal workspace creation

### Workspaces
- Create, view, rename, and switch workspaces
- Add or remove existing registered users
- Workspace roles: `owner`, `admin`, and `member`
- Workspace member and role visibility
- Membership notifications by email

### Projects
- Create, view, edit, and delete projects
- Status, priority, start date, deadline, and description
- Search, filter, sort, and paginate projects
- Project progress calculated from linked tasks
- Project-level team and progress overview
- Project invitation links with seven-day expiry
- Existing and not-yet-registered invited users

### Tasks
- Create, view, edit, and delete tasks
- Assignee, status, priority, labels, subtasks, description, and due date
- Search and filter by project, status, priority, assignee, and deadline
- Overdue task filters and due-date sorting
- Task table and drag-and-drop Kanban board
- Assignment and reassignment email notifications
- Task changes update project progress and dashboard activity

### Calendar and dashboard
- Month calendar with task due dates
- Previous, next, and today navigation
- Upcoming and overdue task lists
- Project and task totals
- Active and completed project counts
- Due-soon and overdue task counts
- Completion ring and status charts
- Assigned tasks and recent activity

### Bug tracking
- Create bugs with title, description, reproduction steps, severity, project, and optional assignee
- Readable bug IDs such as `BUG-1`
- Open, In Progress, Resolved, and Closed status flow
- Assign or hand off bugs to workspace members
- Timeline for reports, assignments, status changes, severity changes, and comments
- New bug and assignment email notifications
- Live bug updates and sidebar badges

### Team chat
- General workspace channel
- Private direct messages
- Message history paging
- Delivery retry for network failures
- Read states and unread counts
- Typing indicators
- Presence indicators
- Browser tab and sidebar unread notifications
- Channel and direct-message deletion permissions

### Live updates and design
- Server-Sent Events for bugs, chat, presence, and read updates
- Automatic polling fallback where streaming is unavailable
- Responsive desktop and mobile layouts
- Light, dark, and system themes
- Accessible dialogs, forms, navigation, and status feedback

## Screenshots

| Dashboard | Project board |
|---|---|
| ![Dashboard](docs/screenshots/dashboard.png) | ![Board](docs/screenshots/board.png) |

| Projects | Calendar |
|---|---|
| ![Projects](docs/screenshots/projects.png) | ![Calendar](docs/screenshots/calendar.png) |

| Bugs | Bug details |
|---|---|
| ![Bugs](docs/screenshots/bugs.png) | ![Bug details](docs/screenshots/bug-detail.png) |

| Team chat | Mobile layout |
|---|---|
| ![Messages](docs/screenshots/messages.png) | <img src="docs/screenshots/messages-mobile.png" width="240" alt="Taskora mobile layout"> |

## Technology

| Area | Technology |
|---|---|
| Frontend | React 18, Vite, React Router, Axios, Context API |
| UI | Plain CSS, Lucide React, Recharts |
| Backend | Node.js, Express, Mongoose |
| Database | MongoDB |
| Authentication | JWT session cookie, CSRF token, bcrypt |
| Validation | Zod |
| Email | Brevo Transactional Email HTTPS API |
| Live updates | Server-Sent Events |
| Frontend hosting | Vercel |
| Backend hosting | Render |

## Architecture

For a complete visual system and request-lifecycle diagram, see
[Taskora System Architecture](Diagram/taskora-system-architecture.md).

```text
client/
  public/                 Static assets and hosting rewrite rules
  src/
    components/           Shared UI, editors, tables, charts, and dialogs
    context/              Authentication, workspace, theme, toast, and realtime state
    hooks/                Fetching, debounce, and task-movement hooks
    pages/                Dashboard and application routes
    services/             Axios client and API service modules
    styles/               Global, layout, and page styles
    utils/                Date and formatting helpers

server/
  config/                 Environment and MongoDB configuration
  controllers/            HTTP workflow implementations
  middleware/             Authentication, validation, sanitization, and errors
  models/                 Mongoose schemas
  routes/                 Express route definitions
  services/               Access control, email, activity, progress, and realtime
  scripts/                Database seed utility
  tests/                  API and email tests
```

## Authentication and realtime

Authentication uses an HttpOnly JWT cookie. Login, registration, and `/auth/me`
also return an in-memory CSRF token that the frontend sends as
`X-CSRF-Token` for state-changing requests.

The browser opens `GET /api/events` after authentication. The server publishes:

- Bug creation, updates, assignments, and deletion
- Chat messages, deletion, typing, and read updates
- Member presence and reconnection updates

If a proxy or browser cannot maintain the event stream, the Bugs and realtime
contexts poll every 15 seconds to avoid stale data. Realtime delivery uses an
in-process hub, so multiple API instances require Redis or another shared
pub/sub service.

## Prerequisites

- Node.js 18.18 or newer
- npm
- MongoDB Atlas or a local MongoDB-compatible database
- Optional: a Brevo account and verified sender for email

## Local setup

### 1. Clone the repository

```powershell
git clone https://github.com/parthabit/Taskora-Project-Management.git
cd Taskora-Project-Management
```

### 2. Configure and start the API

```powershell
cd server
copy .env.example .env
npm install
npm run dev
```

Fill in `server/.env` before starting the API.

| Variable | Required | Purpose |
|---|---:|---|
| `MONGODB_URI` | Yes | MongoDB connection string |
| `JWT_SECRET` | Yes | JWT and session signing secret; use at least 32 characters in production |
| `CLIENT_URL` | Yes | Frontend origin(s), separated by commas |
| `PORT` | No | API port; defaults to `5000` |
| `NODE_ENV` | No | `development`, `test`, or `production` |
| `COOKIE_SAMESITE` | No | `lax`, `strict`, or `none` |
| `TRUST_PROXY` | No | Reverse-proxy count; Render normally uses `1` |
| `BREVO_API_KEY` | For email | Brevo HTTPS API key |
| `SMTP_FROM` | For email | Verified Brevo sender address |

Generate a secure JWT secret:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

The API will be available at `http://localhost:5000`.
Check it at `http://localhost:5000/api/health`.

### 3. Configure and start the frontend

Open a second terminal:

```powershell
cd client
copy .env.example .env
npm install
npm run dev
```

Set `VITE_API_URL` in `client/.env`:

```env
VITE_API_URL=http://localhost:5000/api
```

Open `http://localhost:5173`.

### 4. Create demo data

```powershell
cd server
npm run seed
```

The seed script creates local demo accounts and workspaces. Do not run it in production.

## Email notifications

Taskora uses the existing Brevo transactional email service for:

1. **Welcome email** after account registration
2. **Workspace membership email** after an existing user is added to a workspace
3. **Project invitation email** for a project invitation
4. **Bug notification email** to the project owner and responsible member when a bug is created or assigned
5. **Task assignment email** when a task is newly assigned or reassigned
6. **Password reset email**

Email delivery is best-effort. A Brevo or network failure is logged without failing the successful registration, invitation, bug, or task operation.

The Brevo sender must be verified, and the following environment variables must be configured on the API service:

```env
BREVO_API_KEY=your_brevo_api_key
SMTP_FROM=your_verified_sender@example.com
CLIENT_URL=https://your-vercel-app.example.com
```

Invitation and notification links use `CLIENT_URL`. Project, bug, and task names are loaded from MongoDB rather than hardcoded.

## Testing

### Frontend

```powershell
cd client
npm run build
```

### Backend

```powershell
cd server
npm test
```

The test suite covers API workflows, bugs, chat, authorization, password changes, and email template content.

The integration suite uses:

```text
mongodb://127.0.0.1:27017/taskora_test
```

unless `MONGODB_URI_TEST` is set. Use a disposable test database; integration tests may reset test data.

Email tests mock the Brevo HTTPS request and do not send real emails.

## Deployment

The production deployment is:

- MongoDB Atlas for the database
- Render for the Express API
- Vercel for the React frontend

### MongoDB Atlas

1. Create an Atlas project and M0 cluster or a suitable production tier.
2. Create a database user with read/write access.
3. Allow the required network addresses. Vercel and Render do not provide fixed
   client database addresses unless their network configuration provides one.
4. Copy the connection string and replace the username, password, and database
   name.
5. Store the result only in the API's `MONGODB_URI` environment variable.

Example format:

```text
mongodb+srv://USERNAME:PASSWORD@CLUSTER.mongodb.net/taskora
```

URL-encode special characters in database passwords. Never commit a real
connection string or database credential.

### Render API

1. Create a Render Web Service from the GitHub repository.
2. Set the root directory to `server`.
3. Use `npm install` as the build command.
4. Use `npm start` as the start command.
5. Configure:
   - `MONGODB_URI`
   - `JWT_SECRET`
   - `CLIENT_URL`
   - `NODE_ENV=production`
   - `COOKIE_SAMESITE=none`
   - `TRUST_PROXY=1`
   - `BREVO_API_KEY`
   - `SMTP_FROM`
6. Verify `/api/health`.

Use a strong JWT secret with at least 32 characters. If the API and frontend
use sibling subdomains, `COOKIE_SAMESITE=lax` may be sufficient; otherwise
cross-site Vercel/Render cookies require `COOKIE_SAMESITE=none` and Secure
cookies.

### Vercel frontend

1. Set the project root to `client`.
2. Use `npm run build` as the build command.
3. Set the output directory to `dist`.
4. Configure `VITE_API_URL`:

```env
VITE_API_URL=https://your-api.onrender.com/api
```

The SPA rewrite is included in `client/vercel.json`.

Set `CLIENT_URL` on Render to the exact Vercel origin, for example:

```env
CLIENT_URL=https://your-taskora.vercel.app
```

For multiple allowed origins, separate them with commas.

After deployment:

1. Open `/api/health` on Render and confirm `{ "status": "ok" }`.
2. Open the Vercel site and register a test account.
3. Sign out and sign in again.
4. Create a workspace project and task.
5. Add an existing registered user to the workspace.
6. Assign a bug or task and verify the expected email.
7. Confirm that direct links and password reset links open the Vercel frontend.

## API overview

The API base path is `/api`.

| Area | Main routes |
|---|---|
| Authentication | `/auth/register`, `/auth/login`, `/auth/me`, `/auth/logout`, `/auth/profile`, password reset |
| Workspaces | `/workspaces`, `/workspaces/:id/members` |
| Projects | `/projects`, `/projects/:id`, `/projects/:id/invite`, `/projects/invitations/:token/accept` |
| Tasks | `/tasks`, `/tasks/:id` |
| Bugs | `/bugs`, `/bugs/:id`, `/bugs/:id/assign`, `/bugs/:id/comments` |
| Chat | `/chat/threads`, `/chat/unread`, `/chat/messages`, `/chat/read`, `/chat/typing` |
| Dashboard | `/dashboard/stats`, `/dashboard/recent-activity`, `/dashboard/upcoming-deadlines` |
| Live updates | `/events` |

Most routes require authentication through the HttpOnly session cookie. State-changing requests require the `X-CSRF-Token` header.

## Security

- Passwords are hashed with bcrypt
- Sessions use signed JWT cookies and server-side account invalidation
- State-changing requests validate CSRF tokens
- Zod validates and rejects malformed or unknown fields
- Request bodies are limited to 100 KB
- Helmet adds security headers
- CORS restricts browser origins
- MongoDB operators and request control characters are sanitized
- Workspace and project access is verified on the server
- Brevo keys and session secrets are never sent to the frontend

## Data definitions

- **Active project:** status is `In Progress`
- **Due soon:** unfinished task due today through the next seven days
- **Overdue:** unfinished task due before today
- **Project progress:** completed tasks divided by total tasks
- **Task assignment:** assignee must be a member of the task workspace
- **Bug assignment:** assignee must be a member of the bug workspace

## Project structure status

Taskora includes:

- account and workspace management
- projects, tasks, Kanban, calendar, bugs, messaging, and dashboard
- real-time workspace updates
- transactional email notifications
- responsive frontend and deployment configuration

Local and MongoDB integration testing require a running database. Real Brevo delivery requires valid production credentials and a verified sender.
