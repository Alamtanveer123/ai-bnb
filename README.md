# AI BNB

AI BNB is a full-stack hotel booking platform with an Express backend, a Vite/React frontend, AI-assisted recommendations, authentication, and a local-store fallback for offline or secret-free development.

This project can now be deployed as a single production app: the backend serves the built frontend when `frontend/dist` is present.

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

### Single deploy

1. Install all dependencies:

```bash
npm run install:all
```

2. Set production environment variables from [`backend/.env.example`](backend/.env.example)
3. Use `DATA_MODE=mongo` with a valid `MONGO_URI` for persistent production data
4. Build the frontend bundle:

```bash
npm run build
```

5. Start the backend:

```bash
npm start
```

The Express server will serve both `/api/*` routes and the built frontend from `frontend/dist`.

### Split deploy

If you want separate frontend hosting, set `VITE_API_BASE_URL` and deploy `frontend/dist` independently.

## Security Notes

- Do not commit `.env` files.
- Rotate any previously exposed secrets before publishing the repository.
- Keep `JWT_SECRET`, `MONGO_URI`, SMTP credentials, Google OAuth credentials, and Gemini keys in environment variables only.
