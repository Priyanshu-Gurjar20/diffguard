# DiffGuard — AI-Powered GitHub PR Reviewer

DiffGuard is a full-stack AI code review tool that automatically reviews GitHub Pull Requests via webhooks, posts actionable review comments back to GitHub, and tracks all reviews in a secure dashboard protected by GitHub OAuth and JWT.

## Features
- **Automated PR Reviews:** Listens to GitHub Pull Request webhooks, analyzes diffs using the Google Gemini API, and posts structured review comments directly on the PR.
- **Interactive Dashboard:** Browse review history, view verdict badges, inspect detailed Markdown review feedback, and track summary KPIs.
- **GitHub OAuth & JWT Auth:** Secure login flow with GitHub OAuth and JWT-based session management.
- **Owner-Only Access Control:** Restricts review deletion and owner-scoped data access strictly to the repository owner.
- **Persistent Storage:** Stores PR metadata, review verdicts, and Markdown feedback in MySQL 8.4 via SQLAlchemy.

## Tech Stack
- **Backend:** Python, FastAPI, Uvicorn, SQLAlchemy, PyMySQL, PyJWT, HTTPX, Google Gemini API
- **Frontend:** React, TypeScript, Vite, Tailwind CSS, Lucide Icons, `react-markdown`
- **Database:** MySQL 8.4
- **Auth & Integration:** GitHub App (Webhooks), GitHub OAuth, `smee-client`

## Local Setup

### 1. Backend
```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
```
Copy `.env.example` to `.env`, fill in your credentials, and place your GitHub App private key (`.pem`) in `backend/`.

```powershell
python -m uvicorn main:app --reload --port 8000
```

### 2. Frontend
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

### 3. Webhook Forwarding (Local Dev)
```powershell
npx smee-client --url <YOUR_SMEE_URL> --target [http://127.0.0.1:8000/webhook](http://127.0.0.1:8000/webhook)
```

## Security Notes
- `.env`, `*.pem`, `venv/`, and `node_modules/` are excluded via `.gitignore`.
- Never commit real API keys, webhook secrets, or private keys.