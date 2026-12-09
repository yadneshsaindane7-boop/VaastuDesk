# VaastuDesk — Real Estate Lead & Inquiry CRM

> Production-grade CRM for Indian real estate brokers to manage WhatsApp and call inquiries across 1BHK, 2BHK, 3BHK, Commercial, Plots, and Rentals.

## Quick Start

### Backend (FastAPI)
```bash
cd D:\Projects\VaastuDesk\backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env   # then fill in your keys
uvicorn main:app --reload --port 8000
```
Docs: http://localhost:8000/docs

### Frontend (Next.js)
```bash
cd D:\Projects\VaastuDesk\frontend
npm install
copy .env.example .env.local   # then fill in your keys
npm run dev
```
UI: http://localhost:3000

## Stack
| Layer | Technology |
|---|---|
| Backend | Python 3.10 + FastAPI + Pydantic v2 |
| Frontend | Next.js 14 (App Router) + TypeScript strict + Tailwind CSS |
| Database | Supabase (PostgreSQL) |
| Realtime | Firebase Firestore |
| Session Dedup | Upstash Redis |
| LLM Parser | Gemini 1.5 Flash → Groq fallback → Regex fallback |
| WhatsApp | Meta WhatsApp Cloud API |

## Architecture
```
WhatsApp Message
      │
      ▼
POST /webhook/whatsapp
      │
      ├── Redis dedup check (15-min TTL per phone)
      │
      ├── LLM intent parse → { category, budget, locality, urgency }
      │
      ├── Send buffer reply (if new session)
      │
      ├── Save lead → Supabase PostgreSQL
      │
      └── Push live alert → Firebase Firestore → Frontend real-time update
```

See `HANDOFF.md` for full status and TODO list.
