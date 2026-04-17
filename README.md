# AI BNB

AI BNB is a full-stack hotel booking platform with an Express backend, a Vite/React frontend, AI-assisted recommendations, authentication, and a local-store fallback for offline or secret-free development.

This project is now deployment-ready.

## Project Structure

```text
ai stay/
├── backend/
│   ├── scripts/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── data/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── services/
│   │   └── utils/
│   └── storage/
├── frontend/
│   ├── public/
│   └── src/
│       ├── data/
│       ├── features/
│       └── services/
├── scripts/
└── package.json
```

## What Was Fixed

- Removed tracked secrets and deleted the compromised `backend/.env`.
- Replaced the hardcoded JWT fallback with environment-driven config and a development-only in-memory fallback.
- Moved mutable local JSON data out of `backend/src` into `backend/storage`.
- Added service-specific environment examples in [`backend/.env.example`](backend/.env.example) and [`frontend/.env.example`](frontend/.env.example).
- Hardened CORS, startup behavior, API response parsing, and local-vs-database mode selection.
- Cleaned the frontend structure by separating `data`, `services`, and booking feature components.
- Added root build/check/start scripts and a backend syntax verification script.

## Local Development

### 1. Install dependencies

```bash
npm run install:all
```

### 2. Configure environment variables

Backend:

```bash
cp backend/.env.example backend/.env
```

Frontend:

```bash
cp frontend/.env.example frontend/.env
```

For local development, `DATA_MODE=local` works out of the box and does not require MongoDB.

### 3. Start the app

```bash
npm run dev
```

- Frontend: `http://127.0.0.1:5173`
- Backend: `http://127.0.0.1:8000`
- Health check: `http://127.0.0.1:8000/api/health`

## Scripts

- `npm run dev` starts frontend and backend together.
- `npm run build` builds the frontend and syntax-checks the backend.
- `npm run check` runs the backend syntax check and frontend production build.
- `npm run start` starts the backend in production mode.
- `npm run preview:frontend` previews the frontend production build.

## Deployment

### Backend

1. Install backend dependencies: `npm --prefix backend install`
2. Set production environment variables from [`backend/.env.example`](backend/.env.example)
3. Use `DATA_MODE=mongo` with a valid `MONGO_URI` for persistent production data
4. Start with:

```bash
npm --prefix backend run start
```

### Frontend

1. Install frontend dependencies: `npm --prefix frontend install`
2. Set `VITE_API_BASE_URL` if the frontend is deployed separately from the API
3. Build with:

```bash
npm --prefix frontend run build
```

4. Serve `frontend/dist` with any static hosting provider

## Security Notes

- Do not commit `.env` files.
- Rotate any previously exposed secrets before publishing the repository.
- Keep `JWT_SECRET`, `MONGO_URI`, SMTP credentials, Google OAuth credentials, and Gemini keys in environment variables only.
