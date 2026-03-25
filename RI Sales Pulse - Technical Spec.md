# RI Sales Pulse — Technical Specification

**For:** Hayk
**Last Updated:** March 24, 2026

---

## Overview

RI Sales Pulse is a desktop application that syncs sales data from GoHighLevel (GHL), stores it locally in SQLite, and provides a real-time admin dashboard for monitoring pipeline health, contact engagement, and opportunity temperature. It also runs an automated Pulse Pipeline sync that sorts opportunities across five source pipelines into a temperature-based view (Cold / Warm / Hot / Opted Out / Sold).

The app runs on Windows as an Electron desktop application with an embedded Express API server and a React frontend.

---

## Architecture

The app is split into three layers:

**Main Process (Electron + Express):** Node.js backend that boots an Express server on localhost:3001, initializes the SQLite database, and starts the sync engine. Electron manages the desktop window and lifecycle. The Express server exposes a REST API at `/api/*` that the frontend consumes.

**Renderer (React):** Single-page app built with React 19, React Router (hash-based routing), and Tailwind CSS v4. Communicates with the Express backend via fetch calls to localhost:3001. Pages include Dashboard, Pipelines, Stages, Opportunities, Contacts, Messages, Users, Pulse Log, and Logs.

**Database (SQLite via better-sqlite3):** Local file-based database at `data/restoration-inbound.db`. WAL mode enabled for concurrent reads during sync. Currently ~65MB with all synced data. Migrations are sequential (001 through 008) and run automatically on startup.

---

## Tech Stack

| Component | Technology | Version |
|---|---|---|
| Runtime | Electron | 41.x |
| Build | electron-vite (Vite-based) | 5.x |
| Backend Framework | Express | 5.x |
| Database | better-sqlite3 (SQLite) | 12.x |
| Frontend Framework | React | 19.x |
| Routing | react-router-dom | 7.x |
| CSS | Tailwind CSS | 4.x |
| Language | TypeScript | 6.x |
| Icons | lucide-react | 1.x |
| Package Manager | npm | 10.x |
| Node.js | 22.x (LTS) | — |

---

## Database Schema

11 tables across 8 migrations:

**engine_config** — Key-value store for app configuration, sync state, schema version, custom field name maps, and persisted runtime settings (like Pulse dry-run toggle). Primary config store.

**pipelines** — All GHL pipelines (12 currently synced). Fields: id, name, synced_at.

**pipeline_stages** — Stages within each pipeline, ordered by position. Foreign key to pipelines. Used by the Pulse mapper to resolve stage names.

**opportunities** — Core entity. Synced from GHL with 30+ fields including contact info, monetary value, custom fields (JSON), engagement score, lost reason, tags, notes, and closing percent. Indexed on pipeline_id, contact_id, and assigned_to.

**contacts** — Full contact records with name, email, phone, company, address, tags (JSON), custom fields (JSON), temperature scoring, qualification status, and last-contacted timestamps. Clients (tagged "client") are excluded during sync.

**users** — GHL team members (id, name, email, role). Used for assignment lookups and display names.

**messages** — Conversation messages (SMS, email, etc.) synced per-contact. Fields: conversation_id, contact_id, type, direction, body, date_added. Used for DND detection and engagement analysis.

**activity_log** — Contact activity tracking with type, direction, timestamp, and summary.

**reassignment_log** — Tracks when contacts/opportunities change owners, including previous and new stage/temperature.

**write_back_log** — Audit log for any data written back to GHL (entity type, field, old value, new value, success/error).

**pulse_sync_log** — Tracks every opportunity mapped to the Pulse pipeline. Stores source opp ID, Pulse opp ID, assigned stage, mapping reason, sync status, and error details. Unique index on source_opp_id for dedup.

---

## Sync Engine

The sync engine is the core background process. It runs on a configurable interval (default 15 minutes, minimum 1 minute) and executes up to 7 steps in sequence:

1. **Pipelines** — Fetch all GHL pipelines and stages, upsert into local tables. Also fetches custom field definitions and stores the name map.
2. **Users** — Fetch all GHL users for the location.
3. **Opportunities** — Paginate through the target pipeline's opportunities (100 per page) and upsert locally. If Pulse sync is enabled, also syncs from the 5 source pipelines.
4. **Contacts** — Paginate all contacts via cursor-based pagination. Title-cases names, extracts custom fields, excludes clients. Batched upserts (25 at a time).
5. **Messages** — For each contact with an opportunity, fetch conversation history. Configurable backfill window (default 90 days). Supports incremental sync via last-synced cursor.
6. **Pulse Pipeline Sync** — Reads all opportunities from 5 source pipelines, applies hybrid temperature mapping (stage baseline + recency demotion), and creates/updates opportunities in the Pulse pipeline in GHL. Tracks everything in pulse_sync_log for dedup. Supports dry-run mode.

The engine exposes real-time progress (step/total/percent/label) via the status endpoint.

---

## GHL API Integration

**Client:** Custom HTTP client wrapping the GHL REST API at `https://services.leadconnectorhq.com`. Uses API version `2021-07-28` with Bearer token auth.

**Rate Limiting:** Token-bucket rate limiter (5 burst, 3/sec sustained). Serializes concurrent callers via an async queue. On 429 responses, uses exponential backoff with jitter (up to 5 retries, max 60s delay).

**Endpoints used:**

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /locations/{id} | Connection test |
| GET | /locations/{id}/customFields | Custom field definitions |
| GET | /opportunities/pipelines | List all pipelines + stages |
| GET | /opportunities/search | Paginated opportunity search by pipeline |
| POST | /opportunities/ | Create opportunity (Pulse sync) |
| PUT | /opportunities/{id} | Update opportunity stage/fields (Pulse sync) |
| GET | /contacts/ | Paginated contact list (cursor-based) |
| GET | /contacts/{id} | Single contact lookup |
| GET | /users/ | List users |
| GET | /conversations/search | Find conversations by contact |
| GET | /conversations/{id}/messages | Paginated message history |

**Write-back:** The app can write data back to GHL (create/update opportunities, update custom fields). Write-back is throttled at 500ms between calls (configurable). All writes are logged to write_back_log for audit.

---

## API Endpoints (Internal)

The Express server exposes these routes on localhost:3001:

**Dashboard:** `GET /api/dashboard/status` — Record counts, pipeline value, last sync time, engine status.

**Sync Control:**
- `GET /api/sync/status` — Engine state (running, syncing, progress, last result, next sync time)
- `POST /api/sync/trigger?target=all|contacts|opportunities|messages|pipelines|users|pulse` — Trigger a sync
- `POST /api/sync/start` / `POST /api/sync/stop` — Start/stop the engine
- `POST /api/sync/interval` — Change sync interval (min 60s)
- `GET /api/sync/pulse-config` — Current Pulse sync settings
- `POST /api/sync/pulse-config` — Toggle dry-run and enabled state (persisted to DB)

**Records (all paginated, filterable, sortable):**
- `GET /api/records/stats` — Sidebar badge counts
- `GET /api/records/pipelines` — Pipelines with nested stages
- `GET /api/records/stages` — All stages across pipelines
- `GET /api/records/opportunities` — Opportunities with contact/user joins, search, stage/status/assignee filters
- `GET /api/records/contacts` — Contacts with user joins, search, temperature/assignee filters
- `GET /api/records/contact-fields` — Discovered custom field keys with friendly names
- `GET /api/records/contacts/:id/messages` — Messages for a specific contact
- `GET /api/records/messages` — Global message list with type/direction/search filters
- `GET /api/records/pulse-log` — Pulse sync log with status/stage filters
- `GET /api/records/pulse-log/stats` — Aggregated counts by status and stage

**Import:**
- `POST /api/records/import/contacts` — CSV import with field mapping
- `POST /api/records/import/opportunities` — CSV import with field mapping

**Config:** `GET /api/config/test-connection` — Test GHL API connectivity.

**Logs:** `GET /api/logs` — Real-time log entries from the in-memory circular buffer (1000 entries max). Filterable by level, source, and since-timestamp.

**Health:** `GET /api/health` — Simple health check.

---

## Pulse Pipeline Mapper

The mapper converts funnel-stage-based opportunities into temperature-based Pulse stages using a two-layer hybrid system:

**Layer 1 — Status overrides:** Won → Sold. Lost/Abandoned → Opted Out. DND-flagged contacts (detected from latest message body) → Opted Out. These are absolute and skip Layer 2.

**Layer 2 — Hybrid scoring:** Each source stage name is pattern-matched to a baseline temperature (Cold/Warm/Hot). Then recency adjusts downward only:
- Over 90 days since last activity → forced Cold
- Over 7–30 days → Hot demoted to Warm
- Under 7 days → baseline holds

The mapper also resolves display names for opportunities (falls back to contact name/phone/website if the opp name is empty or just a dash), writes the mapping reason to a GHL custom field ("Reason"), and defaults unassigned opps to a specific team member.

---

## Scheduled Automation

A Windows Task Scheduler job runs daily at 6:00 AM Central. The PowerShell script (`scripts/morning-sync.ps1`):

1. Checks if the Electron app is running (hits the /api/sync/status endpoint)
2. If not running, starts it via `npm run dev` and waits up to 60 seconds for the server to become responsive
3. Triggers a full sync via POST to /api/sync/trigger?target=all
4. Logs results (opp counts, contact counts, Pulse sync stats) to `logs/pulse-sync-YYYY-MM-DD.log`
5. Auto-cleans logs older than 30 days

Install: Run `scripts/install-scheduled-task.bat` as Administrator.

---

## Logging

In-memory circular buffer (1000 entries) with structured log entries: timestamp, level (INFO/WARN/ERROR), source module, and message. Each module creates a logger via `createLogger('module-name')`. Console output includes debug-level; the buffer only stores INFO and above. The buffer emits events for real-time streaming. The logs page in the UI polls this buffer.

---

## Configuration

All configuration lives in `.env` at the project root. Key variables:

| Variable | Default | Purpose |
|---|---|---|
| GHL_API_KEY | — | GHL private integration token |
| GHL_LOCATION_ID | — | GHL location (sub-account) |
| GHL_PIPELINE_ID | — | Primary pipeline to sync |
| GHL_PULSE_PIPELINE_ID | — | Pulse pipeline target |
| GHL_SOURCE_PIPELINE_IDS | — | Comma-separated source pipeline IDs |
| APP_PORT | 3001 | Express server port |
| SYNC_INTERVAL_MS | 900000 | Sync interval (15 min) |
| DB_PATH | ./data/restoration-inbound.db | SQLite file path |
| PULSE_SYNC_ENABLED | false | Enable Pulse pipeline sync |
| PULSE_DRY_RUN | true | Log mappings without writing to GHL |
| TEMP_HOT_MAX | 7 | Days threshold for Hot temperature |
| TEMP_WARM_MAX | 30 | Days threshold for Warm temperature |
| TEMP_COLD_MAX | 90 | Days threshold for Cold temperature |
| MESSAGE_SYNC_SCOPE | opportunity_contacts | Sync messages for opp contacts only vs all |
| MESSAGE_BACKFILL_DAYS | 90 | How far back to sync messages |
| WRITE_BACK_ENABLED | true | Allow writing data back to GHL |
| WRITE_BACK_THROTTLE_MS | 500 | Delay between GHL write calls |

---

## Repository

**GitHub:** https://github.com/seo-byte/ri-sales-pulse/

**Project structure:**
```
ri_sales_pulse/
├── src/
│   ├── main/                    # Electron main process
│   │   ├── index.ts             # Bootstrap (Electron + Express + DB)
│   │   └── server/
│   │       ├── db/              # Database init, migrations, queries
│   │       ├── lib/             # env, logger, rate-limiter
│   │       ├── routes/          # Express route handlers
│   │       └── services/        # Sync engine, GHL client, Pulse mapper
│   ├── preload/                 # Electron preload scripts
│   └── renderer/                # React frontend
│       └── src/
│           ├── components/      # Shared + layout components
│           ├── hooks/           # useDashboard, useLogs, useRecordStats
│           ├── lib/             # API client, utilities
│           └── pages/           # Dashboard, Logs, Records/*
├── scripts/                     # morning-sync.ps1, install-scheduled-task.bat
├── data/                        # SQLite database (gitignored)
├── .env                         # Configuration (gitignored)
└── .env.example                 # Template
```
