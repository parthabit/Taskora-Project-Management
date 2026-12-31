# Taskora System Architecture

This diagram shows how the browser, React frontend, Express API, MongoDB,
Server-Sent Events, email, and hosting services work together.

```mermaid
flowchart LR
  user([User browser])

  subgraph frontend["Frontend - Vercel"]
    react["React 18 + Vite"]
    router["React Router"]
    contexts["Context state"]
    pages["Dashboard / Projects / Tasks / Board / Bugs / Chat / Settings"]
    axios["Axios API client"]
    eventsource["EventSource SSE client"]
    react --> router
    router --> pages
    react --> contexts
    pages --> axios
    contexts --> axios
    contexts --> eventsource
  end

  subgraph backend["Backend - Render"]
    express["Express API"]
    cors["CORS / Helmet / Sanitization / Rate limit"]
    authmw["JWT cookie + CSRF auth middleware"]
    routes["Auth / Workspace / Project / Task / Dashboard / Bug / Chat / Events routes"]
    controllers["Controllers"]
    services["Services"]
    models["Mongoose models"]
    realtime["In-process SSE realtime hub"]
    polling["15-second polling fallback"]
    express --> cors --> routes
    routes --> authmw --> controllers
    controllers --> services
    controllers --> models
    services --> models
    controllers --> realtime
    services --> realtime
  end

  subgraph data["MongoDB"]
    mongo[(MongoDB collections)]
    users["Users / Workspaces / Members"]
    projects["Projects / Tasks / Bugs"]
    chat["Threads / Messages / Read states"]
    activity["Dashboard activity / notifications"]
    mongo --- users
    mongo --- projects
    mongo --- chat
    mongo --- activity
  end

  subgraph external["External services"]
    brevo["Brevo Transactional Email"]
  end

  user -->|"opens URL"| react
  user -->|"clicks / forms / navigation"| pages
  axios -->|"HTTPS JSON + HttpOnly JWT cookie + CSRF token"| express
  eventsource -->|"GET /api/events with credentials"| express
  express -->|"SSE events: bugs / chat / presence / read"| eventsource
  eventsource -->|"stream unavailable"| polling
  polling -->|"refresh API requests"| axios
  models -->|"CRUD / queries"| mongo
  services -->|"password reset / invitations / assignments / notifications"| brevo
  brevo -->|"email delivered"| user
  realtime -->|"workspace/user event delivery"| eventsource
```

## Request lifecycle

```mermaid
sequenceDiagram
  actor User
  participant Browser as React browser app
  participant API as Express API
  participant Auth as Auth middleware
  participant Controller as Controller
  participant Service as Service
  participant Mongo as MongoDB
  participant SSE as SSE realtime hub

  User->>Browser: Open Taskora URL
  Browser->>API: GET /api/auth/me (HttpOnly JWT cookie)
  API->>Auth: Verify JWT and restore CSRF token
  Auth-->>Browser: Current user + CSRF token
  Browser->>Browser: Show login or protected app

  User->>Browser: Create project / task / bug / message
  Browser->>API: JSON request + JWT cookie + X-CSRF-Token
  API->>Auth: Validate cookie, CSRF, role, and workspace access
  Auth->>Controller: Authorized request
  Controller->>Service: Run workflow and business rules
  Service->>Mongo: Read/write Mongoose documents
  Mongo-->>Service: Result
  Service-->>Controller: Workflow result
  Controller-->>Browser: JSON response
  Controller->>SSE: Publish live event when required
  SSE-->>Browser: EventSource SSE event
  Browser->>Browser: Update state, unread badge, activity, or page
```

## What happens for major features

- **Authentication:** React calls `/api/auth/me` on startup. The server verifies the
  HttpOnly JWT cookie, restores the in-memory CSRF token, and returns the current
  user. Login/register also create the session cookie and CSRF token.
- **Workspaces:** A workspace contains users with owner/admin/member roles.
  Workspace access checks are performed before project, task, bug, and chat
  operations.
- **Projects/tasks:** React pages call API services. Express controllers validate
  input and access, services apply workflow rules, Mongoose writes MongoDB, and
  task changes update project progress and dashboard activity.
- **Bug tracking:** Bug actions create timeline entries and may publish live bug
  events. The browser EventSource receives them and refreshes the affected page.
- **Chat:** Message writes are stored in MongoDB. The server publishes chat,
  typing, read, deletion, and presence events to the relevant users/workspaces.
- **Email:** Password reset, invitations, assignments, and notifications call
  the Brevo HTTPS API from the backend. Email secrets stay on the server.
- **Realtime fallback:** Browser tabs maintain an SSE stream. If the stream is
  unavailable, the realtime context polls every 15 seconds and refreshes data.
- **Deployment:** Vercel serves the React build. Render runs the Express API.
  MongoDB Atlas/local MongoDB stores application data. The SSE hub is
  in-process; multiple API instances need Redis/shared pub-sub for live events.
