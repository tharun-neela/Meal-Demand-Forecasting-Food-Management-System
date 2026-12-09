# LPU Mess — Meal Demand Forecasting & Food-Waste Reduction Platform

A full-stack university hostel mess operations, demand forecasting, and food-waste analytics platform built with **Next.js 16**, **React 19**, **TypeScript**, **Node.js / Express**, **MongoDB Atlas**, and **NVIDIA NIM LLMs**.

---

## Live Deployment Links

| Layer | Platform | Live URL |
|---|---|---|
| **Frontend Application** | Vercel (Next.js App Router) | [https://meal-demand-forecasting-food-waste-reduction.vercel.app](https://meal-demand-forecasting-food-waste-reduction.vercel.app) |
| **Backend API & SSE Server** | Render (Node.js / Express) | `https://<your-render-service>.onrender.com` *(replace with your `.onrender.com` URL)* |
| **Database** | MongoDB Atlas | Cloud cluster (`lpu_mess_db`) |
| **Source Code** | GitHub | [tharun-neela/Meal-Demand-Forecasting-Food-Management-System](https://github.com/tharun-neela/Meal-Demand-Forecasting-Food-Management-System) |

---

## Key Features

### 1. Three Role-Based Portals
- **Mess Administrator (`/mess-admin`)**
  - **Dashboard & Analytics**: Campus-wide dining hall overview across 5 hostel halls (`BH-01`–`BH-05`), capacities, and live meal status.
  - **Waste Management (`/mess-admin/waste-management`)**: Interactive daily food-wastage trend chart (`Day vs Food Wastage in kg`) per selectable mess hall plus **Daily, Monthly (30D / MTD), and Yearly** breakdowns across all dining halls.
  - **Menu & Schedule Management**: Weekly menu rotation editor synced in real time across Manager and Student portals.
  - **Campus Calendar**: Manages Holidays, Exams, Festivals, and Events that automatically inform daily demand forecasting.
  - **Operations**: Dining halls directory, staff/student rosters, feedback monitoring, dish suggestions review, and announcements.

- **Mess Manager (`/mess-manager`)**
  - **Cooking Demand & Food Wastage Predictor (`/mess-manager/forecast`)**: Background LLM prediction engine combining **3-option student polls** (`Coming` / `Not Sure` / `Not Coming`), **Calendar Day Type**, **Menu Dishes**, and **Previous Wastage & Student Arrivals** to compute expected diners, **per-dish preparation quantities (`kg`)**, and LLM dish popularity (`Popular` / `Regular` / `Less Popular`), plus one-click post-meal food wastage logging.
  - **Food Wastage & Repurposing Advisor (`/mess-manager/waste`)**: Logs meal wastage and uses NVIDIA NIM LLM to recommend safe surplus repurposing recipes and portion feedback.
  - **QR Entrance Verification (`/mess-manager/qr-code`)**: Live camera QR scanner (`@zxing/browser`, `jsQR`) to track actual dining hall arrivals.
  - **Staff & Student Feedback**: Manage hall kitchen staff and respond directly to student meal reviews.

- **Student Portal (`/student`)**
  - **Live 3-Option Meal Attendance Poll**: Students vote **Coming**, **Not Sure**, or **Not Coming** for upcoming meals (`Today` / `Tomorrow`).
  - **Weekly & Live Menus**: Real-time synced menus across meal sessions.
  - **QR Meal Pass & History**: Digital meal access pass, attendance history, AI meal-plan recommendations (`/api/meal-plan-ai`), feedback ratings, and dish suggestions.

### 2. Real-Time & Security Architecture
- **Real-Time Cross-Portal Sync**: Server-Sent Events (`/api/events/stream`) push instant updates across portals for polls, wastage logs, menus, schedules, dining halls, notifications, feedback, and calendar changes.
- **Authentication & Protection**: JWT (`jsonwebtoken`), password hashing (`bcryptjs`), role-based route protection (`requireRole`), Helmet security headers, CORS allowlisting, and optional **Cloudflare Turnstile** bot verification on login.
- **Multi-Model LLM Failover**: Uses **NVIDIA NIM** (`nvidia/nemotron-3.5-lightning-30b-a3b`, `minimaxai/minimax-m3.1-flash`, `nvidia/nemotron-3.5-bolt-e4b`) with deterministic fallback calculation so predictions never stall.

---

## Project Structure

```text
├── client/                         # Next.js 16 + React 19 + TypeScript Frontend
│   ├── src/
│   │   ├── app/
│   │   │   ├── page.tsx            # Role-based Login + Cloudflare Turnstile + Food Carousel
│   │   │   ├── api/                # Next.js API routes (/api/waste-ai, /api/meal-plan-ai)
│   │   │   ├── mess-admin/         # Mess Administrator Portal pages
│   │   │   ├── mess-manager/       # Mess Manager Portal pages
│   │   │   └── student/            # Student Portal pages
│   │   ├── components/             # Shared UI & Turnstile components
│   │   └── lib/                    # NVIDIA LLM client, SSE hook, AI meal-plan advisor
│   ├── .env.example                # Frontend environment variable template
│   └── package.json
│
├── server/                         # Express + TypeScript Backend API
│   ├── src/
│   │   ├── config/                 # MongoDB connection + auto-reconnect
│   │   ├── controllers/            # Auth, forecast/polls, menus, schedules, notifications
│   │   ├── middleware/             # JWT authentication & role guards
│   │   ├── models/                 # Mongoose schemas across 15 collections
│   │   ├── routes/                 # REST & SSE endpoints mounted at /api
│   │   ├── services/               # LLM demand predictor, waste/menu/poll/calendar stores
│   │   └── index.ts                # Express + Helmet + CORS entrypoint
│   ├── .env.example                # Backend environment variable template
│   └── package.json
│
└── package.json                    # Root scripts for concurrent local dev & builds
```

---

## Demo Credentials

On first database connection, [dbBootstrap.ts](server/src/services/dbBootstrap.ts) automatically seeds default accounts, dining halls, menus, schedules, and calendar events:

| Role | User ID | Password | Portal Route |
|---|---|---|---|
| **Mess Administrator** | `MA-201` | `Admin@123` | `/mess-admin/dashboard` |
| **Mess Manager (BH-01)** | `MM-101` | `Manager@123` | `/mess-manager/dashboard` |
| **Student** | `12204918` | `Student@123` | `/student/dashboard` |

---

## Running Locally

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Configure Environment Variables
Copy the example files and fill in your values:
- `server/.env` (from `server/.env.example`):
  ```env
  PORT=5000
  NODE_ENV=development
  CLIENT_URL=http://localhost:3000
  JWT_SECRET=your_jwt_secret_key
  JWT_EXPIRES_IN=24h
  MONGODB_URI=mongodb://127.0.0.1:27017/lpu_mess_db
  NVIDIA_API_KEY=your_nvidia_nim_api_key
  TURNSTILE_SECRET_KEY=optional_turnstile_secret_key
  ```
- `client/.env` (from `client/.env.example`):
  ```env
  NEXT_PUBLIC_API_URL=http://localhost:5000/api
  NVIDIA_API_KEY=your_nvidia_nim_api_key
  NEXT_PUBLIC_TURNSTILE_SITE_KEY=optional_turnstile_site_key
  ```

### 3. Start Backend & Frontend
```bash
npm run dev
```
- **Frontend:** [http://localhost:3000](http://localhost:3000)
- **Backend API:** [http://localhost:5000](http://localhost:5000)

---

## Available Root Scripts

| Command | Description |
|---|---|
| `npm run dev` | Starts both Express backend (`5000`) and Next.js frontend (`3000`) concurrently |
| `npm run dev:server` | Starts only the Express TypeScript backend (`tsx watch`) |
| `npm run dev:client` | Starts only the Next.js frontend |
| `npm run build` | Builds both backend (`server/dist/`) and frontend (`client/.next/`) |
| `npm run install:all` | Installs dependencies for root, `server`, and `client` |

---

## Cloud Deployment Overview

1. **Database (MongoDB Atlas)**: Create a free `M0` cluster with `0.0.0.0/0` Network Access and copy your `mongodb+srv://...` connection string targeting `/lpu_mess_db`.
2. **Backend (Render Web Service)**:
   - **Root Directory:** `server/`
   - **Build Command:** `npm install --include=dev && npm run build`
   - **Start Command:** `npm start`
   - **Env Vars:** `NODE_ENV=production`, `DISABLE_AUTO_MONGO=true`, `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN=24h`, `NVIDIA_API_KEY`, `CLIENT_URL`, and optional `TURNSTILE_SECRET_KEY`.
3. **Frontend (Vercel Next.js Project)**:
   - **Root Directory:** `client`
   - **Env Vars:** `NEXT_PUBLIC_API_URL=https://<your-render-service>.onrender.com/api`, `NVIDIA_API_KEY`, and optional `NEXT_PUBLIC_TURNSTILE_SITE_KEY`.
