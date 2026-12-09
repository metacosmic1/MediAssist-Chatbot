# MediAssist 🩺

**MediAssist** is a responsive, full-stack hospital navigation and appointment-booking **demonstration** with patient authentication, a department directory, a conversational assistant, chat history and a restricted admin dashboard.

> ⚠️ **Educational demonstration only.** The hospital, doctors, departments, appointment bookings and users are fictional. No appointment is booked with a real healthcare provider. This app is **not** a medical device, diagnosis tool, emergency service, or production clinical system. Do not enter real patient health information. For emergencies in India, call **112**.

## Features

- Responsive React dashboard with desktop sidebar and mobile navigation
- Patient registration/login with hashed passwords (`bcryptjs`, 12 rounds)
- Random 256-bit session tokens stored only as SHA-256 hashes in SQLite, HTTP-only SameSite cookies, seven-day expiration, logout invalidation
- Department directory with fictional floor, wing and visiting hours
- Doctor directory, available dates and appointment time slots
- Book, view and cancel your own demo appointments; database rejects overlapping active bookings
- Chat assistant for navigation and scheduling instructions; optional OpenAI-powered replies if `OPENAI_API_KEY` is configured, with safe fallback if unavailable
- Persistent, account-scoped chat history with clear-history action
- Emergency information / tap-to-call for 112 (India)
- Restricted admin dashboard with patient counts, appointment totals and fictional bookings
- SQLite storage with foreign keys, indexes and structured server validation
- Cross-origin state-changing request checks, rate limits on authentication and chat, JSON body size limit, security headers and clear error messages
- Integration tests for authentication, access control, booking collisions, chat and admin reporting

## Technology stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, React Router, Vite, Lucide icons, CSS |
| API | Node.js 20+, Express |
| Database | SQLite using `better-sqlite3` |
| Authentication | `bcryptjs`, opaque random session tokens hashed at rest, HTTP-only cookies |
| Validation | Zod |
| Optional AI | OpenAI Chat Completions API, called **only from the server** |

## Quick start (Mac, Windows or Linux)

1. Install **Node.js 20 or newer** (and npm) from https://nodejs.org/. SQLite does **not** require a separate database server.
2. Clone this repository and enter its folder:

   ```bash
   git clone https://github.com/metacosmic1/MediAssist-Chatbot.git
   cd MediAssist-Chatbot
   ```

3. Install all packages:

   ```bash
   npm install
   ```

4. Create your local environment file:

   ```bash
   cp .env.example .env
   ```

   On Windows PowerShell, use `Copy-Item .env.example .env` instead. In `.env`, optionally add your API key to enable AI responses. Leave it blank to use local navigation answers. Session tokens are generated securely by the server.

5. Start the frontend **and** backend together:

   ```bash
   npm run dev
   ```

6. Open **http://localhost:5173**. Click **Create an account** to register a fictional demo patient with a made-up email and a unique password (at least 12 characters). Your login remains active through a secure HTTP-only browser cookie.

The backend runs on **http://localhost:3001** and the Vite frontend proxies `/api` requests to it. On first start, the SQLite database is automatically created at `data/mediassist.sqlite` and populated with **fictional doctors and departments**. There are no pre-created patient accounts or default login passwords.

## Optional: enable AI responses

For the optional conversational model, set the `OPENAI_API_KEY` environment variable in your local `.env` file. The application uses `OPENAI_MODEL=gpt-4.1-mini` by default, which you can change to a model your account can access. Without a key, the assistant still works for navigation, emergency guidance and appointment instructions using built-in rule-based replies. API access may incur provider charges.

**Never** put an API key in frontend files or commit `.env` to GitHub. The backend sends the current message and fictional department directory to the optional model; chat history remains in the local database. Avoid submitting personal health information, even when using the demo.

## Admin setup

Create your admin account locally after setting `.env`:

```bash
node server/src/create-admin.js admin@example.com 'YourLongUniqueAdminPassword123!' 'Hospital Admin'
```

Use an email that is not already registered. **Do not use the sample password**: replace it with a unique value of at least 12 characters. Run from the project root. Sign in with the new account to see **Admin dashboard** in the sidebar. The admin sees overview metrics and appointment listing, not passwords or chat transcripts.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Run frontend and backend in development |
| `npm run build` | Compile React frontend into `dist/` |
| `npm start` | Serve the built frontend and API on the configured port |
| `npm test` | Run backend integration tests (temporary in-memory database) |
| `npm run check` | Run all tests and create a frontend build |

For production-like local use, run `npm run build` then `npm start` and open **http://localhost:3001**.

## Folder guide

```text
MediAssist-Chatbot/
├── .env.example                 # Sample configuration (no secrets)
├── .github/workflows/ci.yml    # Automated test and build checks
├── client/src/main.jsx          # Dashboard, login, bookings, chat and admin pages
├── client/src/style.css         # Responsive visual design
├── server/src/app.js            # All API endpoints, input and access control
├── server/src/auth.js           # Password hashing and sessions
├── server/src/chat.js           # Optional AI integration and safe fallback
├── server/src/db.js             # SQLite schema and fictional directory seed
├── server/src/create-admin.js   # One-time local admin creation
├── server/src/index.js          # Server startup and production static files
├── server/test/api.test.js      # Integration tests
├── index.html                   # Vite HTML entry
├── package.json                 # Packages and npm commands
└── vite.config.js               # Development API proxy
```

## Important API endpoints

| Route | Access | Description |
| --- | --- | --- |
| `POST /api/auth/register` | Public | Create patient account |
| `POST /api/auth/login` | Public | Authenticate |
| `POST /api/auth/logout` | Signed in | End session |
| `GET /api/auth/me` | Public | Current user (or null) |
| `GET /api/departments` | Public | Fictional hospital directory |
| `GET /api/doctors` | Public | Fictional doctor directory |
| `GET /api/slots?doctorId=1&date=YYYY-MM-DD` | Public | Available appointment slots |
| `GET /api/appointments` | Signed in | My bookings |
| `POST /api/appointments` | Signed in | Create a booking |
| `PATCH /api/appointments/:id/cancel` | Owner | Cancel a booking |
| `GET /api/chats` | Signed in | My chat history |
| `POST /api/chats` | Signed in | Send chat question |
| `DELETE /api/chats` | Signed in | Delete my chat history |
| `GET /api/admin/overview` | Admin only | Aggregate statistics and booking list |
| `GET /api/health` | Public | Health check |

## How the app works (simple explanation)

1. **Your browser** shows the React dashboard and pages.
2. **Register or log in:** your browser sends the email and password to Node.js. The server hashes passwords with bcrypt, creates a random session token, saves only its hash in SQLite, and sends the token as an HTTP-only cookie.
3. **Open appointments:** React requests the doctor list and available time slots from Express. When you submit a booking, the server checks the appointment date, availability and authentication, then inserts it into SQLite. Duplicate active slots are blocked atomically by a database constraint.
4. **Use the chatbot:** your message goes to Node.js. The server first checks urgent symptom keywords. With an API key configured, it can call the AI provider for navigation answers. If the provider fails or has no key, the local navigation assistant takes over. Chat messages are saved for your account only.
5. **Admin access:** the server checks the role stored in SQLite on each admin request. Changing the frontend cannot grant admin access.

## Security and deployment notes

- `.env`, SQLite files, dependencies and compiled assets are gitignored. Use real secrets only in your hosting platform's environment variable settings.
- For public HTTPS hosting, set `COOKIE_SECURE=true` and `CLIENT_ORIGIN=https://YOUR-ACTUAL-DOMAIN`. Behind a reverse proxy, ensure HTTPS is configured correctly. Make sure the proxy and server agree on the allowed origin.
- Session expiry records are retained until cleaned up; configure routine maintenance if operating long-term.
- **Do not deploy as a real patient-facing service as is.** Additional work is required: legal/privacy assessment, explicit consent, security audit, CSRF threat modeling, accessibility testing, secure backups, monitoring, encryption/data retention policies, clinical review, incident response and regulatory compliance. SQLite may need to be replaced by managed PostgreSQL for multi-instance production operation.
- Date/time slots in this demo use UTC-based server validation and fictional office hours. Real hospital scheduling requires a hospital-specific timezone, holidays, doctor availability rules and confirmation workflows.
- The optional model is instructed not to diagnose or provide medical advice, but generative output is not guaranteed accurate. Keep human oversight and emergency escalation for any real-world use.

## Troubleshooting

- **`npm: command not found`**: install Node.js from nodejs.org, then reopen your terminal.
- **Port already in use**: stop another program using port 3001 or 5173, or update the ports and the Vite proxy.
- **`OPENAI_API_KEY`**: optional. Keep it in your local `.env` file and never commit it.
- **Cannot log in**: register a new demo account first; there are no predefined patient passwords.
- **AI is not responding**: check `OPENAI_API_KEY`, model access and internet connection; local navigation fallback should still work.
- **Database reset**: stop the app and delete `data/mediassist.sqlite` only if you deliberately want to erase all demo accounts, chats and bookings. Restart to recreate synthetic directory data.

## License

MIT — see `LICENSE`.

## Indoor hospital navigation

Sign in and open **Hospital Map**, search for a department or use **Show on Map** in the directory or relevant chatbot replies. Select reception or a floor lift, choose wheelchair mode to exclude stair edges, and switch floors to view route segments. Zoom and scroll the SVG; department rooms support keyboard activation.

The React map consumes the existing department API data (ID, name, floor and wing). `client/src/navigation.js` constructs a fictional corridor graph and uses Dijkstra's shortest-path algorithm; `HospitalMap.jsx` renders the SVG. No database migration, mapping API or additional package is needed. Unsupported floors are omitted with a warning. All geometry and accessibility assumptions are fictional and must never be used for actual hospital navigation or emergency guidance.

Run `npm run check` for the existing API suite, navigation unit tests and production build. For manual verification, sign in, open each floor, search a department, follow a cross-floor route with wheelchair mode, zoom, use keyboard selection, and check directory/chat links and existing appointment flows.
