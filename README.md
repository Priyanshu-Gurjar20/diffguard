# DiffGuard

Automated GitHub Pull Request security and code reviewer powered by Google Gemini AI. DiffGuard listens to GitHub webhook events, analyzes incoming PR diffs for bugs and security vulnerabilities, posts structured review feedback directly on GitHub, and logs review history in a web dashboard.

## Live Demo

- **Frontend:** [https://diffguard-amber.vercel.app](https://diffguard-amber.vercel.app)
- **Backend API:** [https://diffguard-backend.onrender.com](https://diffguard-backend.onrender.com)

## Features

- **Automated PR Reviews:** Receives GitHub `pull_request` webhooks via a GitHub App (`diffguard-bot-priyanshu`) and posts review comments directly on pull requests.
- **AI-Powered Analysis:** Uses the Google Gemini API (`google-genai`) with model fallback handling to inspect code diffs for bugs, edge cases, and security issues.
- **GitHub OAuth Authentication:** Secures dashboard access using GitHub OAuth and JWT session tokens.
- **Review Dashboard & Stats:** Displays historical PR reviews, review summaries, and repository metrics persisted in MySQL.
- **Markdown Rendering:** Renders structured AI review feedback cleanly inside the web interface.

## Screenshots

### Dashboard
![DiffGuard Dashboard](./docs/dashboard.png)

### PR Review Details
![PR Review Details](./docs/review.png)

### GitHub PR Comment
![GitHub PR Comment](./docs/pr-comment.png)

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React, TypeScript, Vite, Tailwind CSS, `react-markdown` (Vercel) |
| **Backend** | Python, FastAPI, Uvicorn, SQLAlchemy, PyMySQL, PyJWT, HTTPX (Render) |
| **Database** | MySQL (Aiven Cloud MySQL in production) |
| **AI & Auth** | Google Gemini API (`google-genai`), GitHub Apps Webhooks, GitHub OAuth |

## Project Structure

```text
diffguard/
├── backend/          # FastAPI server, GitHub OAuth, webhook handler, DB models
├── frontend/         # React + Vite dashboard UI
├── docs/             # README screenshots
└── README.md
```

## Environment Variables

### Backend (`backend/.env`)

```env
DATABASE_URL=mysql+pymysql://user:password@host:port/diffguard
FRONTEND_URL=http://localhost:5173
GEMINI_API_KEY=your_gemini_api_key
GITHUB_APP_ID=your_github_app_id
GITHUB_CLIENT_ID=your_github_oauth_client_id
GITHUB_CLIENT_SECRET=your_github_oauth_client_secret
GITHUB_CALLBACK_URL=[http://127.0.0.1:8000/auth/github/callback](http://127.0.0.1:8000/auth/github/callback)
GITHUB_PRIVATE_KEY_PATH=path_to_private_key.pem
GITHUB_WEBHOOK_SECRET=your_webhook_secret
JWT_SECRET=your_jwt_secret
```

### Frontend (`frontend/.env`)

```env
VITE_API_URL=[http://127.0.0.1:8000](http://127.0.0.1:8000)
```

## Local Setup

### 1. Clone the repository

```bash
git clone [https://github.com/Priyanshu-Gurjar20/diffguard.git](https://github.com/Priyanshu-Gurjar20/diffguard.git)
cd diffguard
```

### 2. Start the backend

```bash
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

### 3. Start the frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

## Deployment Notes

- **Frontend (Vercel):** Set `VITE_API_URL` as a **Config** variable pointing to `https://diffguard-backend.onrender.com` (without a trailing slash).
- **Backend (Render):** Set `FRONTEND_URL` to `https://diffguard-amber.vercel.app` and `GITHUB_CALLBACK_URL` to `https://diffguard-backend.onrender.com/auth/github/callback`.
- **GitHub OAuth App & GitHub App:** Configure the callback/redirect URI to `https://diffguard-backend.onrender.com/auth/github/callback` and the webhook URL to `https://diffguard-backend.onrender.com/webhook`.

## Author

**Priyanshu Gurjar** — [GitHub](https://github.com/Priyanshu-Gurjar20)