# Shaikh Family Portal — Product Requirements Document

## Original Problem Statement
Build a "Home Management Tracker" / "Shaikh Family Portal" — a private family financial portal with role-based admin/staff access, dashboard tracking (income/expenses, bank/PhonePe/cash balances), 14 specific expense categories, daily/weekly/monthly/yearly reports with PDF/Excel export, dark mode, PWA support (offline), notifications, PIN lock, settlement calculator, and a "Legacy of Love" AI Guardian that provides natural-language expense tracking and compassionate, empathetic motivation tailored to family members (e.g., "Zaheer Bhai"). Dedicated in loving memory of **Khurshid Banu**.

## User Personas
1. **Azhar (Admin)** — Primary admin, manages the portal, sees all members & settlements.
2. **Zaheer Bhai** — Family elder, gets extra-warm AI Guardian persona (flag `is_zaheer_bhai`).
3. **Family Members** — Regular users, track their own income/expenses, view their own ledger.

## Language & Tone
- Hinglish (Hindi+Urdu+English mix) — natural desi family conversation style.
- AI Guardian addresses users by name with warmth (e.g., "Azhar bhai, samajh sakta hoon…").
- Respectful, never preachy or finance-app dry.

## Tech Stack
- **Frontend**: React (CRA), shadcn/ui, lucide-react, react-router-dom, axios, sonner, Web Speech API for voice
- **Backend**: FastAPI, Motor (async MongoDB), passlib/bcrypt + JWT auth, pandas/fpdf2/openpyxl for reports
- **AI**: Emergent LLM Key → GPT-4o via emergentintegrations (streaming SSE)
- **DB**: MongoDB Atlas (`users`, `transactions` collections)

## Core Features (Implemented)

### Auth & RBAC
- Phone + password signup/login (no OTP, no Twilio dependency for now).
- First signup auto-becomes admin. Subsequent users are members.
- JWT in localStorage, 30-day expiry.
- Optional 4-digit PIN lock per user.
- Admin can flip member roles via Members page.

### Dashboard (`/dashboard`)
- Memorial card honoring Khurshid Banu.
- Stats: Total Income, Total Expense, Net Balance, Payment Balances (Cash/PhonePe/Bank).
- AI Quick Chat input — "Just Tell Me!" parses natural Hinglish like "200 ki sabzi li".
- 🎙️ **Voice mic button** (FREE Web Speech API, hi-IN) — no LLM credit cost.
- Recent transactions feed.

### Spreadsheet/Ledger (`/spreadsheet`) — **NEW in this session**
- Excel-style grid: Date | Type | Category | Amount | Payment | Description | Member | Actions
- Sortable columns, live search, filter by type/category/payment/date-range
- Inline edit dialog, delete with confirmation
- CSV + Excel export
- Admin sees all members; members see only own rows (with `user_name` $lookup join)
- Summary cards: Income / Expense / Balance / Entries

### AI Guardian (`/ai-guardian`) — **Enhanced in this session**
- Streaming chat (SSE) with GPT-4o via Emergent LLM Key
- "Real human feel" system prompt:
  - Addresses user by name (e.g., "Azhar bhai")
  - Warm Hinglish tone, short sentences, varied openings
  - Special extra-warmth flow for Zaheer Bhai (`is_zaheer_bhai=true`)
  - No AI-bullet-points, no "As an AI…", no markdown headers
  - Context-aware (passes current financial snapshot)
- 🎙️ **Voice mic button** (FREE Web Speech API) — same as dashboard
- Subtitle now personalized per user

### Reports (`/reports`)
- Daily/Weekly/Monthly/Yearly summary
- PDF + Excel export (regression-fixed in this session)

### Settlements (`/settlements`) — Admin only
- Family-wide who-owes-whom calculator (single MongoDB aggregation, no N+1)

### Members (`/members`) — Admin only
- List all users; flip Admin↔Member role

### Misc
- Dark mode (ThemeContext)
- PWA: manifest.json + service-worker.js

## 14 Expense Categories
light_bill, mobile_bill, rent, maintenance, tax, school_fees, tuition_fees, arbi_fees, salary (income), loan_emi, internet, water_bill, food, other

## 3 Payment Methods
cash, phonepe, bank

## Key DB Schema
- `users`: `{id, name, phone, password_hash, pin_hash?, role: 'admin'|'member', family_group, is_zaheer_bhai, created_at}`
- `transactions`: `{id, user_id, type: 'income'|'expense', category, amount, description, date (ISO str), payment_method, created_at}`

## Key API Endpoints
| Method | Path | Notes |
| --- | --- | --- |
| POST | `/api/auth/signup` | First user becomes admin |
| POST | `/api/auth/login` | phone + password |
| GET | `/api/auth/me` | bearer token |
| POST | `/api/auth/set-pin` / `/verify-pin` | 4-digit |
| GET | `/api/members/list` | admin |
| PUT | `/api/members/{id}/role` | admin |
| POST | `/api/transactions` | create |
| GET | `/api/transactions` | list (admin sees all, member sees own) |
| **PUT** | **`/api/transactions/{id}`** | **NEW — owner or admin only** |
| **GET** | **`/api/transactions/ledger`** | **NEW — $lookup join with users; filters: start_date,end_date,category,payment_method,type** |
| DELETE | `/api/transactions/{id}` | |
| GET | `/api/dashboard/stats` | |
| GET | `/api/dashboard/recent` | |
| POST | `/api/ai/parse` | natural language → transaction |
| POST | `/api/ai/guardian` | streaming SSE chat |
| GET | `/api/settlements/calculate` | admin only |
| GET | `/api/reports/summary` | daily/weekly/monthly/yearly |
| GET | `/api/reports/export/pdf` | fpdf2 |
| GET | `/api/reports/export/excel` | openpyxl |
| GET | `/api/search?q=` | description+category search |
| GET | `/api/categories` | static list |

## Session History

### Session 1 (Initial Build — DONE)
- Frontend/backend rebuild from scratch.
- 14 categories + PhonePe/Cash tracking.
- Reports with FPDF2 + OpenPyXL.
- Dark mode + PWA + PIN lock + Settlements.
- AI Guardian via Emergent LLM Key.
- Member Role Management.
- Deployment health check passed.

### Session 2 (Current — Feb 2026 — DONE)
**User choice**: Option A — all three sub-features.
1. **Voice Input (FREE)** — new `VoiceInput.js` component using Web Speech API; integrated into Dashboard and AI Guardian chat inputs. NO LLM credit cost.
2. **AI Guardian "Real Human Feel"** — rewrote system prompt: uses user's name, warm Hinglish, varied openings, no bullet/markdown, special extra-warmth flow for Zaheer Bhai. Subtitle personalized.
3. **Spreadsheet/Ledger Page** — new `/spreadsheet` route + nav button. Sortable grid with filters, inline edit/delete, CSV+Excel export, admin sees all members. Backend: new `GET /api/transactions/ledger` (with `user_name` $lookup) + `PUT /api/transactions/{id}`.
4. **Side fixes**:
   - Login → Dashboard auto-redirect (was a UX gap).
   - `/api/reports/summary` — fixed pandas mixed ISO format bug (`format='ISO8601'`).
   - `/api/reports/export/pdf` — fixed fpdf2 v2 bytearray issue (`bytes(...)` instead of `.encode('latin1')`).
- Testing: 17/19 backend pass + 100% on new features (iteration_2.json). Post-fix: all 19/19 passing.

## Backlog / Roadmap

### P1 (Quality of life)
- Login screen sometimes asks user to manually visit /dashboard if they were already logged in. Now FIXED via useEffect redirect.
- Replace native date inputs on /spreadsheet with shadcn Calendar/Popover.
- Add daily-reminder push notification opt-in (PWA service worker hooks already exist).

### P2 (Architecture)
- Split `server.py` (~975 lines) into routers: `auth.py`, `transactions.py`, `ai.py`, `reports.py`, `settlements.py`.
- Persist AI Guardian chat history per session in Mongo so multi-turn truly remembers prior context.
- Rate-limit `/api/ai/guardian` to protect Emergent LLM credits.

### P3 (Future)
- Firebase Firestore migration (user originally requested; deferred — MongoDB is working well).
- Twilio SMS OTP fallback (currently unused but env keys exist).
- "20 tasks guide" docs for Zaheer Bhai and regular members (Azhar's guide already at `/app/memory/tasks_azhar_admin.md`).

## Test Credentials
See `/app/memory/test_credentials.md`.

## Critical Info for Future Agents
- AI Guardian system prompt is carefully tuned for Hinglish + family warmth. Do NOT rewrite without user approval.
- `EMERGENT_LLM_KEY` already in `/app/backend/.env`. Don't suggest Whisper or other paid voice — user explicitly opposed.
- All voice is FREE browser Web Speech API only.
- App must stay respectful of Khurshid Banu's memory throughout.
- Always respond to user in Hinglish/English mix with "Bhai" when appropriate.
