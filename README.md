# Instagram Account Management

An internal platform for teams that manage client Instagram accounts. It covers account ownership, tasks, approvals, attendance and audit history.

## The problem

A company whose staff manage many client Instagram accounts needs to know who owns each account, what work is due and who approved it.

## Features

- Registers accounts, blocks duplicates, and assigns accounts to employees.
- Connects accounts through Meta's official OAuth login.
- Manages tasks through start, submit, approve and request-changes steps.
- Covers departments, projects, attendance, leave, documents, chat and notifications.
- Gives administrators approval, security and audit-log pages.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, Tailwind CSS, Axios |
| Backend | Python 3.12, FastAPI, Pydantic 2 |
| Database | PostgreSQL (Supabase), SQLAlchemy 2, Alembic migrations |
| Login | Supabase Auth with JWT |
| Security | Fernet encryption for Meta tokens, HMAC-signed OAuth state |
| Testing | pytest, 29 tests |
| Deployment | Docker Compose, nginx, Vercel configuration |

## How it works

The code has clear layers: API routes, services for business rules, repositories for database queries, then models. An employee's identity comes from the verified session, never from an ID sent by the browser.

## Design decisions

- **OAuth state is signed, expires and works once.** This protects the account-connection step against forged or repeated callbacks.
- **Assignment is separate from registration,** so an account can change hands without losing its history.

## Run locally

You need Python 3.12 and Node.js.

**Backend**

```sh
cd backend
python -m venv venv
venv\Scripts\activate             # macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
cp ../.env.example .env
alembic upgrade head
uvicorn app.main:app --reload
```

Set `DATABASE_URL` in `.env` before running `alembic`. Interactive API documentation is at `http://127.0.0.1:8000/docs`.

**Frontend**, in a second terminal

```sh
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. With `DEV_AUTH_BYPASS` on, the login page offers sample administrator and employee accounts.

**Docker.** `docker compose up --build` starts the database, backend and frontend together.

## Settings

| Setting | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_JWT_SECRET` | Login |
| `TOKEN_ENCRYPTION_KEY` | Encrypts stored Meta tokens |
| `META_APP_ID`, `META_APP_SECRET`, `META_REDIRECT_URI` | Instagram connection |
| `DEV_AUTH_BYPASS` | Sample logins for local work. **Turn this off in production** |

Never commit real keys or passwords.

## Folder structure

| Path | Contents |
|---|---|
| `backend/app/api/v1/` | API routes |
| `backend/app/services/` | Business rules |
| `backend/app/repositories/` | Database queries |
| `backend/app/models/` | Database models |
| `backend/app/integrations/meta/` | Meta OAuth and Graph API client |
| `backend/alembic/` | Database migrations |
| `backend/tests/` | Tests |
| `frontend/src/pages/` | React pages |

## Data model

Main tables: `employees`, `clients`, `campaigns`, `instagram_accounts`, `account_connections`, `account_assignments`, `account_verifications`, `departments`, `projects`, `tasks`, `audit_logs`.

## Tests

```sh
cd backend
pytest -v
```

The 29 tests cover login, accounts, administration, encryption, Meta OAuth and the task workflow.

## Current limits

"Publish now" records a post as published but does not send it to Instagram yet. Scheduled posts have no background worker. Without Meta credentials the connection step is simulated.

## More information

- [PROJECT_REPORT.md](PROJECT_REPORT.md)
- [DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md)
- [DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md)

Some files in `docs/` describe planned features that are not built yet.
