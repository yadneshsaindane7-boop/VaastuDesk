# VaastuDesk — Development Handoff Document
# Updated: 2026-11-17

---

## ✅ Completed Files & Features

### Infrastructure / Config
- [x] `D:\Projects\VaastuDesk\` — Monorepo root created
- [x] `supabase/schema.sql` — Full PostgreSQL schema with enums, FK, indexes, triggers, view
- [x] `backend/.env.example` — All required env vars documented
- [x] `frontend/.env.example` — All required frontend env vars documented
- [x] `README.md` — Project overview and quick-start guide
- [x] `HANDOFF.md` — This file

### Brand Assets
- [x] `frontend/public/logo.svg` — Copied from Downloads (gemini-svg.svg)
- [x] `frontend/public/icon.svg` — Copied from Downloads (gemini-svg (1).svg)

### Backend (FastAPI + Pydantic v2)
- [x] `backend/main.py` — FastAPI app with CORS, router mounts
- [x] `backend/requirements.txt` — All Python dependencies pinned
- [x] `backend/app/core/config.py` — Pydantic Settings v2 (reads .env)
- [x] `backend/app/models/schemas.py` — All Pydantic v2 models (Lead, Property, WhatsApp payload, etc.)
- [x] `backend/app/services/intent_parser.py` — LLM parser (Gemini → Groq → Regex)
- [x] `backend/app/services/supabase_service.py` — CRUD for leads, properties, messages
- [x] `backend/app/services/firebase_service.py` — Firestore live alert push
- [x] `backend/app/services/redis_service.py` — Upstash Redis dedup (15-min TTL)
- [x] `backend/app/services/whatsapp_service.py` — Buffer reply builder + Meta API sender
- [x] `backend/app/api/routes/webhook.py` — GET + POST /webhook/whatsapp
- [x] `backend/app/api/routes/leads.py` — GET /api/leads, GET/PATCH /api/leads/{id}
- [x] `backend/app/api/routes/properties.py` — POST/GET /api/properties
- [x] All `__init__.py` files

### Frontend (Next.js 14 + TypeScript strict)
- [x] `frontend/package.json` — All dependencies (Next.js, Firebase, Radix, Tailwind, etc.)
- [x] `frontend/tsconfig.json` — TypeScript strict mode
- [x] `frontend/tailwind.config.js` — Brand green palette configured
- [x] `frontend/next.config.js` — Standalone output
- [x] `frontend/src/app/layout.tsx` — Root layout with `/icon.svg` favicon
- [x] `frontend/src/app/globals.css` — Tailwind base + brand CSS vars
- [x] `frontend/src/app/page.tsx` — Main dashboard (responsive, mobile + desktop)
- [x] `frontend/src/lib/firebase.ts` — Firebase client SDK init
- [x] `frontend/src/lib/types.ts` — Shared TypeScript types (mirrors backend models)
- [x] `frontend/src/lib/api.ts` — API client (fetchLeads, updateLead, etc.)
- [x] `frontend/src/lib/utils.ts` — cn() utility
- [x] `frontend/src/hooks/useFirestoreAlerts.ts` — Firestore real-time listener hook
- [x] `frontend/src/components/Sidebar.tsx` — Branded sidebar with category tabs
- [x] `frontend/src/components/LeadsPanel.tsx` — Lead cards list with filters, pagination
- [x] `frontend/src/components/LeadDrawer.tsx` — Full lead detail drawer (status, notes, messages, copy action)
- [x] `frontend/src/components/LiveAlertBanner.tsx` — Real-time new lead banner

---

## 📁 Exact Folder Tree

```
D:\Projects\VaastuDesk\
├── README.md
├── HANDOFF.md
├── supabase/
│   └── schema.sql
├── backend/
│   ├── .env.example
│   ├── main.py
│   ├── requirements.txt
│   └── app/
│       ├── __init__.py
│       ├── core/
│       │   ├── __init__.py
│       │   └── config.py
│       ├── models/
│       │   ├── __init__.py
│       │   └── schemas.py
│       ├── services/
│       │   ├── __init__.py
│       │   ├── intent_parser.py
│       │   ├── supabase_service.py
│       │   ├── firebase_service.py
│       │   ├── redis_service.py
│       │   └── whatsapp_service.py
│       └── api/
│           ├── __init__.py
│           └── routes/
│               ├── __init__.py
│               ├── webhook.py
│               ├── leads.py
│               └── properties.py
└── frontend/
    ├── .env.example
    ├── package.json
    ├── tsconfig.json
    ├── tailwind.config.js
    ├── next.config.js
    ├── postcss.config.js
    ├── public/
    │   ├── logo.svg          ← Full horizontal brand logo
    │   └── icon.svg          ← Square app icon / favicon
    └── src/
        ├── app/
        │   ├── layout.tsx    ← Root layout + favicon wired
        │   ├── globals.css
        │   └── page.tsx      ← Main dashboard
        ├── components/
        │   ├── Sidebar.tsx
        │   ├── LeadsPanel.tsx
        │   ├── LeadDrawer.tsx
        │   └── LiveAlertBanner.tsx
        ├── hooks/
        │   └── useFirestoreAlerts.ts
        └── lib/
            ├── firebase.ts
            ├── types.ts
            ├── api.ts
            └── utils.ts
```

---

## 🔑 Required `.env` Keys

### Backend (`backend/.env`)
| Variable | Source | Required |
|---|---|---|
| `META_VERIFY_TOKEN` | Meta App Dashboard → Webhooks | ✅ |
| `META_ACCESS_TOKEN` | Meta WhatsApp Cloud API | ✅ |
| `META_PHONE_NUMBER_ID` | Meta WhatsApp Business | ✅ |
| `SUPABASE_URL` | Supabase Project Settings → API | ✅ |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase Project Settings → API | ✅ |
| `FIREBASE_PROJECT_ID` | Firebase Console → Project Settings | ✅ |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Firebase → Service Account JSON | ✅ |
| `UPSTASH_REDIS_REST_URL` | Upstash Console | ✅ |
| `UPSTASH_REDIS_REST_TOKEN` | Upstash Console | ✅ |
| `GEMINI_API_KEY` | Google AI Studio | Recommended |
| `GROQ_API_KEY` | console.groq.com | Optional fallback |

### Frontend (`frontend/.env.local`)
| Variable | Source | Required |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | Your backend URL (e.g., `http://localhost:8000`) | ✅ |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Firebase Console → Project Settings → Web App | ✅ |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Firebase Console | ✅ |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Firebase Console | ✅ |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Firebase Console | ✅ |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Firebase Console | ✅ |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Firebase Console | ✅ |

---

## 📋 Supabase Setup Steps
1. Go to Supabase Dashboard → SQL Editor
2. Paste contents of `supabase/schema.sql` and run it
3. Enable Realtime on `leads` table (Table Editor → Realtime toggle)

---

## 🔥 Firebase Setup Steps
1. Create Firestore database (production mode)
2. Add Firestore rule: allow read/write if authenticated (or for dev: open rules)
3. Download service account JSON → paste contents into `FIREBASE_SERVICE_ACCOUNT_JSON`
4. For frontend: register a Web App in Firebase Console and copy the config keys

---

## 📌 Remaining TODO Tasks

### High Priority
- [ ] **Install dependencies**: Run `pip install -r requirements.txt` and `npm install`
- [ ] **Fill .env files**: Both `backend/.env` and `frontend/.env.local` need real credentials
- [ ] **Run Supabase schema**: Execute `supabase/schema.sql` in Supabase SQL Editor
- [ ] **Register Firebase web app**: Get Firebase web config keys for frontend
- [ ] **Test webhook**: Use ngrok to expose localhost for Meta webhook verification

### Medium Priority
- [ ] Add `POST /api/follow_ups` endpoint + UI section for scheduled follow-ups
- [ ] Add properties listing page in frontend (match leads to available properties)
- [ ] Add CSV/Excel lead export endpoint
- [ ] Add broker authentication (Supabase Auth or simple API key middleware)
- [ ] Add WhatsApp template message support (for post-24hr window)

### Low Priority / Enhancements
- [ ] Add lead search bar in frontend
- [ ] Add dashboard analytics widgets (leads by category, weekly trends)
- [ ] Add Supabase Realtime as alternative to Firestore (remove Firebase dependency)
- [ ] Add mobile PWA manifest for installable app
- [ ] CI/CD: GitHub Actions for lint + type-check on push

---

## 🚀 Run Commands (Once .env is Filled)

```powershell
# Backend
cd D:\Projects\VaastuDesk\backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000

# Frontend (new terminal)
cd D:\Projects\VaastuDesk\frontend
npm install
npm run dev
```

**Last updated by**: Antigravity AI Agent
**Date**: 2026-11-17
