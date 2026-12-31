# CESA 2K26 — Civil Engineering Student Association

Project is organized into two completely separate applications:

```
CESA/
├── frontend/   # React + Vite web app (Home, Events, Registration Forms, Admin Dashboard, Excel export)
└── backend/    # Node.js + Express + MongoDB REST API (JWT auth, events, QR images, registrations)
```

## Running Locally

### 1. Start MongoDB
Ensure MongoDB is running locally on `mongodb://127.0.0.1:27017` (or set a MongoDB Atlas URI in `backend/.env`).

### 2. Start Backend
```powershell
cd backend
npm install
npm run start
```
Runs at `http://localhost:5000` (health check: `http://localhost:5000/api/health`).
Default admin credentials seeded on first run: `admin` / `cesa2026`.

### 3. Start Frontend
In a second terminal:
```powershell
cd frontend
npm install
npm run dev
```
Vite proxies `/api` requests automatically to `http://localhost:5000`.

### Convenience Commands (from root `CESA/`)
- `npm run backend` — start Express + MongoDB API
- `npm run backend:dev` — start backend with `--watch`
- `npm run backend:seed` — seed default admin & events
- `npm run frontend` — start Vite dev server
- `npm run frontend:build` — build production bundle in `frontend/dist`

## Separate Deployment
- **Backend**: Deploy `backend/` to Render/Railway/VPS with `MONGO_URI`, `JWT_SECRET`, and `CORS_ORIGIN`.
- **Frontend**: Deploy `frontend/` to Vercel/Netlify with `VITE_API_URL=https://your-backend-url/api`.
