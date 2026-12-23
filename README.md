# Uzhavar Thunai (உழவர் துணை)
## AI-Powered Smart Agricultural Assistance Platform

A full-stack, mobile-first Progressive Web App (PWA) designed on a **₹0 free-tier budget** to help farmers find buyers, compare government mandi prices, calculate estimated net earnings, rent agricultural machinery, verify actual selling prices, and interact via a Tamil voice assistant backed by five LangGraph AI agents.

---

## Architecture

- **Frontend (`frontend/`)**: React + TypeScript + Vite + Tailwind CSS v4 + PWA (`manifest.webmanifest`, `sw.js`).
- **Backend (`backend/`)**: Python 3.12 + FastAPI + LangGraph (5 agents) + Gemini API + `faster-whisper` (STT) + `edge-tts` (Tamil TTS).
- **Database, Auth & Storage (`supabase/`)**: Supabase PostgreSQL with Row Level Security (RLS), Supabase Auth, and Supabase Storage (`evidence` bucket).
- **Market Data**: Official Data.gov.in Agmarknet API (never fabricates missing prices).

---

## Local Development Setup

### 1. Supabase Setup (Free Tier)
1. Create a free project at [supabase.com](https://supabase.com).
2. Open the **SQL Editor** and run `supabase/schema.sql`.
3. Under **Storage**, create a bucket named `evidence` (for receipt uploads).
4. To create an Admin user, register normally and then set `role = 'admin'` for that user in the `profiles` table via the Supabase Table Editor.

### 2. Backend Setup
```bash
cd backend
cp .env.example .env
# Fill in SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, GEMINI_API_KEY, DATA_GOV_IN_API_KEY
python -m venv venv
venv\Scripts\activate   # Windows
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

> **Security**: Never commit `.env` files or paste API keys in public chats. Keep `SUPABASE_SERVICE_ROLE_KEY` strictly on the backend.

### 3. Frontend Setup
```bash
cd frontend
cp .env.example .env
# Fill in VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, VITE_API_BASE_URL=http://localhost:8000
npm install
npm run dev
```

---

## ₹0 Cloud Deployment Guide

1. **Database**: Supabase Cloud (already hosted, 500 MB DB / 1 GB Storage free).
2. **Backend**:
   - **Recommended for Whisper/TTS**: [Hugging Face Spaces](https://huggingface.co/spaces) (Docker SDK, free CPU tier gives generous RAM).
   - **Alternative**: [Render](https://render.com) using the included `render.yaml` and `backend/Dockerfile`. (Note: Render free tier has 512 MB RAM and sleeps when idle; set `WHISPER_MODEL_SIZE=tiny`.)
   - Set all environment variables from `backend/.env.example` in the host dashboard.
3. **Frontend**:
   - Deploy `frontend/` on [Vercel](https://vercel.com) (free tier, includes `frontend/vercel.json` for SPA routing).
   - Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_API_BASE_URL` (your deployed backend URL).
   - Update `FRONTEND_URL` on the backend to your Vercel URL for CORS.

---

## Key Features & Limitations

- **Installable PWA**: Works on Android smartphones, tablets, and desktop browsers with basic offline fallback for static UI assets. Dynamic data (prices, listings, AI agents, voice) requires an internet connection.
- **Data Integrity**: Missing market prices are clearly shown as unavailable; stale data (>3 days old) is labeled.
- **Human Review**: Automated price verification checks completeness and unusual deviations, but uncertain or flagged records always require human administrator review.
- **Estimates Only**: Profit calculations are explicitly labeled as estimates, not guaranteed earnings.
