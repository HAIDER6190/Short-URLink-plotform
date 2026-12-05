# ShortLink Platform

A privacy-first URL shortener with built-in analytics. Built with **Node.js**, **Express 5**, **PostgreSQL**, and **JWT authentication**.

## Features

- **URL Shortening** — Create short links with optional expiration dates
- **Click Tracking** — Every redirect is recorded with device, browser, OS, and referrer metadata
- **Privacy-First Analytics** — Only broad categories stored; no raw user agents, IPs, fingerprints, or cookies
- **Per-Link Analytics** — Deep-dive into any individual link's performance
- **User Isolation** — Every user can only see their own links and analytics
- **Abuse Reporting** — Public endpoint for reporting malicious links
- **Rate Limiting** — Protects auth, URL creation, analytics, redirects, and abuse reports
- **Security Hardened** — Helmet headers, CORS, parameterized SQL, JWT auth, SSRF protection, deactivated-account enforcement

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        Express App                          │
│                                                             │
│  Middleware Pipeline:                                       │
│  ┌─────────┐  ┌──────┐  ┌─────────────┐                    │
│  │ Helmet   │→│ CORS  │→│ JSON Parser │                    │
│  └─────────┘  └──────┘  └─────────────┘                    │
│                                                             │
│  Routes:                                                    │
│  ┌──────────────────────────────────────────────────────┐   │
│  │ GET  /health                    (public)             │   │
│  │ POST /api/auth/register         (rate-limited)       │   │
│  │ POST /api/auth/login            (rate-limited)       │   │
│  │ /api/urls/*                     (JWT required)       │   │
│  │ /api/users/*                    (JWT required)       │   │
│  │ /api/analytics/*                (JWT required)       │   │
│  │ GET  /:code                     (public redirect)    │   │
│  └──────────────────────────────────────────────────────┘   │
│                                                             │
│  Error Handling:                                            │
│  ┌────────────────────┐  ┌───────────────────┐              │
│  │ 404 Not Found      │→│ Error Middleware   │              │
│  └────────────────────┘  └───────────────────┘              │
└─────────────────────────────────────────────────────────────┘
```

### Project Structure

```
backend/
├── server.js                      # Entry point — starts HTTP server
├── .env                           # Environment variables (not committed)
├── .env.example                   # Environment variable template
├── package.json
├── ABUSE_REVIEW_PROCESS.md        # Manual abuse report review guide
│
├── migrations/
│   ├── 001_add_device_columns.sql # Adds device analytics columns
│   └── 002_abuse_reports_and_indexes.sql  # Abuse reports table + indexes
│
├── tests/
│   ├── deviceAnalytics.test.js    # 63 tests — UA parsing, device endpoint
│   ├── linkAnalytics.test.js      # 64 tests — per-link analytics endpoint
│   └── abuseReport.test.js        # 25 tests — abuse report submission
│
└── src/
    ├── app.js                     # Express app configuration & route mounting
    │
    ├── config/
    │   └── db.js                  # PostgreSQL connection pool
    │
    ├── middleware/
    │   ├── authMiddleware.js       # JWT verification + is_active check → req.user
    │   ├── error_middle.js         # Centralized error handler
    │   └── notfound.js             # 404 catch-all
    │
    ├── routes/
    │   ├── authRoute.js            # /api/auth/*
    │   ├── userRoute.js            # /api/users/*
    │   ├── url_routes.js           # /api/urls/*
    │   ├── analyticsRoute.js       # /api/analytics/*
    │   └── abuseReportRoute.js     # /api/abuse/reports/*
    │
    ├── controllers/
    │   ├── authController.js       # Register & login handlers
    │   ├── userController.js       # Profile CRUD handlers
    │   ├── url_controller.js       # URL CRUD & redirect handlers
    │   ├── analyticsController.js  # All analytics handlers
    │   └── abuseReportController.js # Abuse report handler
    │
    ├── services/
    │   ├── authService.js          # Registration, login, JWT creation
    │   ├── userService.js          # Profile management
    │   ├── url_services.js         # URL CRUD, redirect, click recording
    │   └── abuseReportService.js   # Abuse report validation & creation
    │
    ├── models/
    │   ├── user.js                 # Users table queries
    │   ├── url.js                  # URLs + url_clicks table queries
    │   ├── analytics.js            # Aggregated analytics queries
    │   └── abuseReport.js          # Abuse reports table queries
    │
    └── utils/
        ├── validateUrl.js          # URL validation (HTTP/HTTPS, SSRF protection)
        └── parseUserAgent.js       # Privacy-first UA classifier
```

### Request Flow

```
Client Request
      │
      ▼
┌──────────┐    ┌────────────┐    ┌─────────────┐    ┌───────────┐
│  Route   │ →  │ Middleware  │ →  │ Controller  │ →  │  Service  │
│          │    │ (auth/rate) │    │ (validate & │    │ (business │
│          │    │             │    │  respond)   │    │  logic)   │
└──────────┘    └────────────┘    └─────────────┘    └─────┬─────┘
                                                           │
                                                           ▼
                                                     ┌───────────┐
                                                     │   Model   │
                                                     │ (SQL via  │
                                                     │    pg)    │
                                                     └─────┬─────┘
                                                           │
                                                           ▼
                                                     ┌───────────┐
                                                     │ PostgreSQL│
                                                     └───────────┘
```

### Click Recording Flow (Privacy-First)

```
Visitor clicks short link
      │
      ▼
GET /:code  →  url_controller.redirectUrl()
      │
      ▼
url_sevices.resolveShortUrl()        ← Validates link is active & not expired
      │
      ▼
url_sevices.recordClick()
      │
      ├─→ parseUserAgent(rawUA)      ← Classifies into broad categories
      │     Returns: { deviceType: "Mobile", browser: "Chrome", os: "Android" }
      │
      ├─→ Url.recordClick()          ← Stores ONLY categories + referrer
      │     INSERT device_type, browser, os, referrer
      │     ⛔ Raw user-agent is NEVER stored
      │
      ▼
res.redirect(302, originalUrl)       ← Visitor is redirected
```

---

## Database Schema

### `users`
| Column | Type | Nullable | Default |
|--------|------|----------|---------|
| `id` | BIGINT (PK) | NO | auto |
| `full_name` | VARCHAR | NO | — |
| `email` | VARCHAR (unique) | NO | — |
| `password_hash` | TEXT | YES | — |
| `is_active` | BOOLEAN | NO | `true` |
| `created_at` | TIMESTAMPTZ | NO | `now()` |
| `updated_at` | TIMESTAMPTZ | NO | `now()` |

### `urls`
| Column | Type | Nullable | Default |
|--------|------|----------|---------|
| `id` | BIGINT (PK) | NO | auto |
| `user_id` | BIGINT (FK → users) | NO | — |
| `short_code` | VARCHAR (unique) | NO | — |
| `original_url` | TEXT | NO | — |
| `created_at` | TIMESTAMPTZ | NO | `now()` |
| `expires_at` | TIMESTAMPTZ | YES | — |
| `is_active` | BOOLEAN | NO | `true` |

### `url_clicks`
| Column | Type | Nullable | Default |
|--------|------|----------|---------|
| `id` | BIGINT (PK) | NO | auto |
| `url_id` | BIGINT (FK → urls) | NO | — |
| `clicked_at` | TIMESTAMPTZ | NO | `now()` |
| `referrer` | TEXT | YES | — |
| `device_type` | VARCHAR(20) | NO | `'Unknown'` |
| `browser` | VARCHAR(20) | NO | `'Unknown'` |
| `os` | VARCHAR(20) | NO | `'Unknown'` |

> **Privacy note:** The `user_agent` column was deliberately removed. Only the broad categories above are stored.

---

## API Reference

### Health Check

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `GET` | `/health` | None | Returns API status |

**Response:**
```json
{ "status": "ok", "service": "ShortLink API" }
```

---

### Authentication

| Method | Endpoint | Auth | Rate Limit | Description |
|--------|----------|------|------------|-------------|
| `POST` | `/api/auth/register` | None | 10/15 min | Create a new account |
| `POST` | `/api/auth/login` | None | 10/15 min | Log in and get JWT |

#### POST `/api/auth/register`

**Request:**
```json
{
  "fullName": "John Doe",
  "email": "john@example.com",
  "password": "securepass123"
}
```

**Response (201):**
```json
{
  "success": true,
  "message": "Account created successfully",
  "data": {
    "user": { "id": "1", "full_name": "John Doe", "email": "john@example.com" },
    "token": "eyJhbGciOiJIUzI1NiIs..."
  }
}
```

#### POST `/api/auth/login`

**Request:**
```json
{
  "email": "john@example.com",
  "password": "securepass123"
}
```

**Response (200):**
```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "user": { "id": "1", "full_name": "John Doe", "email": "john@example.com" },
    "token": "eyJhbGciOiJIUzI1NiIs..."
  }
}
```

---

### User Profile

All requests require `Authorization: Bearer <token>` header.

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/users/me` | Get current user profile |
| `PATCH` | `/api/users/me` | Update profile (fullName, email) |

---

### URL Management

All requests require `Authorization: Bearer <token>` header.

| Method | Endpoint | Rate Limit | Description |
|--------|----------|------------|-------------|
| `POST` | `/api/urls` | 30/15 min | Create a short URL |
| `GET` | `/api/urls` | — | List all your URLs |
| `GET` | `/api/urls/:code` | — | Get URL details (owner only) |
| `DELETE` | `/api/urls/:code` | — | Deactivate a URL (owner only) |
| `GET` | `/api/urls/:code/stats` | — | Quick click stats (owner only) |

#### POST `/api/urls`

**Request:**
```json
{
  "originalUrl": "https://example.com/very-long-page",
  "expiresAt": "2027-01-01T00:00:00Z"    // optional
}
```

**Response (201):**
```json
{
  "message": "Short URL created successfully.",
  "data": {
    "id": "7",
    "shortCode": "abc12345",
    "originalUrl": "https://example.com/very-long-page",
    "shortUrl": "http://localhost:5000/abc12345",
    "createdAt": "2026-10-27T10:00:00.000Z",
    "expiresAt": "2027-01-01T00:00:00.000Z",
    "isActive": true
  }
}
```

#### GET `/api/urls/:code/stats`

**Response (200):**
```json
{
  "success": true,
  "data": {
    "shortCode": "abc12345",
    "originalUrl": "https://example.com/very-long-page",
    "totalClicks": 42,
    "clicksLast24Hours": 5
  }
}
```

---

### Public Redirect

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `GET` | `/:code` | None | Redirects (302) to the original URL |

This is the endpoint visitors use. When clicked:
1. Validates the link is active and not expired
2. Classifies the `User-Agent` into device/browser/OS categories
3. Stores **only the categories** (never the raw UA string)
4. Returns a `302 redirect` to the original URL

---

### Analytics

All requests require `Authorization: Bearer <token>` header.
All analytics are scoped to the authenticated user's own links.

| Method | Endpoint | Query Params | Description |
|--------|----------|-------------|-------------|
| `GET` | `/api/analytics/overview` | — | Dashboard summary |
| `GET` | `/api/analytics/clicks` | `period` | Daily click time series |
| `GET` | `/api/analytics/top-links` | `limit` | Top links by clicks |
| `GET` | `/api/analytics/sources` | `period` | Referrer breakdown |
| `GET` | `/api/analytics/devices` | `period` | Device/browser/OS breakdown |
| `GET` | `/api/analytics/links/:shortCode` | `period` | Full analytics for one link |

**Supported `period` values:** `7d`, `30d` (default), `90d`
**Supported `limit` values:** `1`–`20` (default `5`)

#### GET `/api/analytics/overview`

**Response (200):**
```json
{
  "success": true,
  "data": {
    "totalLinks": 12,
    "activeLinks": 10,
    "totalClicks": 347,
    "clicksLast24Hours": 15,
    "clicksLast7Days": 89
  }
}
```

#### GET `/api/analytics/clicks?period=7d`

**Response (200):**
```json
{
  "success": true,
  "data": {
    "period": "7d",
    "clicks": [
      { "date": "2026-10-21", "clicks": 12 },
      { "date": "2026-10-22", "clicks": 0 },
      { "date": "2026-10-23", "clicks": 8 }
    ]
  }
}
```

> Zero-click days are always included in the series.

#### GET `/api/analytics/top-links?limit=5`

**Response (200):**
```json
{
  "success": true,
  "data": {
    "links": [
      {
        "shortCode": "abc12345",
        "originalUrl": "https://example.com",
        "totalClicks": 156,
        "createdAt": "2026-10-01T00:00:00.000Z",
        "isActive": true
      }
    ]
  }
}
```

#### GET `/api/analytics/sources?period=30d`

**Response (200):**
```json
{
  "success": true,
  "data": {
    "period": "30d",
    "sources": [
      { "source": "google.com", "clicks": 45 },
      { "source": "twitter.com", "clicks": 23 },
      { "source": "Direct / Unknown", "clicks": 12 }
    ]
  }
}
```

> Referrer hostnames are normalized (`www.` stripped). Null, empty, and malformed referrers are grouped as `"Direct / Unknown"`.

#### GET `/api/analytics/devices?period=30d`

**Response (200):**
```json
{
  "success": true,
  "data": {
    "period": "30d",
    "deviceTypes": [
      { "category": "Desktop", "clicks": 45, "percentage": 60.0 },
      { "category": "Mobile",  "clicks": 25, "percentage": 33.33 },
      { "category": "Tablet",  "clicks": 3,  "percentage": 4.0 },
      { "category": "Unknown", "clicks": 2,  "percentage": 2.67 }
    ],
    "browsers": [
      { "category": "Chrome",  "clicks": 40, "percentage": 53.33 },
      { "category": "Safari",  "clicks": 20, "percentage": 26.67 }
    ],
    "os": [
      { "category": "Windows", "clicks": 35, "percentage": 46.67 },
      { "category": "iOS",     "clicks": 20, "percentage": 26.67 }
    ]
  }
}
```

#### GET `/api/analytics/links/:shortCode?period=30d`

Returns the full analytics dashboard for a single link. Returns `404` if the link doesn't exist or belongs to another user.

**Response (200):**
```json
{
  "success": true,
  "data": {
    "shortCode": "abc12345",
    "originalUrl": "https://example.com",
    "createdAt": "2026-10-01T00:00:00.000Z",
    "expiresAt": null,
    "isActive": true,
    "period": "30d",
    "totalClicks": 75,
    "clicksLast24Hours": 3,
    "dailyClicks": [
      { "date": "2026-10-25", "clicks": 5 },
      { "date": "2026-10-26", "clicks": 0 },
      { "date": "2026-10-27", "clicks": 3 }
    ],
    "deviceTypes": [
      { "category": "Desktop", "clicks": 40, "percentage": 53.33 },
      { "category": "Mobile",  "clicks": 35, "percentage": 46.67 }
    ],
    "browsers": [
      { "category": "Chrome", "clicks": 50, "percentage": 66.67 },
      { "category": "Safari", "clicks": 25, "percentage": 33.33 }
    ],
    "os": [
      { "category": "Windows", "clicks": 30, "percentage": 40.0 },
      { "category": "iOS",     "clicks": 25, "percentage": 33.33 },
      { "category": "Android", "clicks": 20, "percentage": 26.67 }
    ],
    "sources": [
      { "source": "google.com", "clicks": 30 },
      { "source": "Direct / Unknown", "clicks": 20 },
      { "source": "twitter.com", "clicks": 15 }
    ]
  }
}
```

---

### Abuse Reports

Anyone can report a short link as abusive. No authentication required.

| Method | Endpoint | Rate Limit | Description |
|--------|----------|------------|-------------|
| `POST` | `/api/abuse/reports` | 10/hour | Submit an abuse report |

#### POST `/api/abuse/reports`

**Request:**
```json
{
  "shortCode": "abc12345",
  "reportCategory": "phishing",
  "explanation": "This link mimics a bank login page."
}
```

**Valid categories:** `phishing`, `malware`, `spam`, `inappropriate_content`, `copyright_violation`, `other`

**Response (201):**
```json
{
  "success": true,
  "message": "Abuse report submitted successfully. Thank you for helping keep our platform safe.",
  "data": {
    "id": "1",
    "shortCode": "abc12345",
    "category": "phishing",
    "status": "pending",
    "createdAt": "2026-10-27T10:00:00.000Z"
  }
}
```

> Reports can be filed even for non-existent short codes (to prevent attackers from probing which codes are valid). See [ABUSE_REVIEW_PROCESS.md](backend/ABUSE_REVIEW_PROCESS.md) for the manual review workflow.

---

## Privacy & Security

### What is collected
- **Device category:** Mobile, Desktop, Tablet, or Unknown
- **Browser family:** Chrome, Safari, Firefox, Edge, Opera, Samsung Browser, IE, or Unknown
- **OS family:** Windows, macOS, iOS, Android, Linux, ChromeOS, or Unknown
- **Referrer hostname:** Normalized (e.g., `google.com`), or `"Direct / Unknown"`

### What is NOT collected
- ❌ Raw user-agent strings (classified at the boundary, then discarded)
- ❌ IP addresses
- ❌ Precise geolocation
- ❌ Device fingerprints or identifiers
- ❌ Screen dimensions or hardware details
- ❌ Cookies or third-party trackers
- ❌ Individual visitor records (only aggregated counts exposed)

### Security measures
- **JWT authentication** (HS256) on all management and analytics endpoints
- **Active-account enforcement** — deactivated users are rejected even with a valid JWT
- **Ownership enforcement** in SQL — `WHERE user_id = $1` in every analytics query
- **Parameterized queries** — no string concatenation in SQL
- **SSRF protection** — URL validation blocks localhost, private IPs, and link-local addresses
- **Rate limiting** — auth (10/15 min), URL creation (30/15 min), analytics (120/min), redirects (300/min), abuse reports (10/hour)
- **Helmet** security headers
- **Trust proxy** support — configurable via `TRUST_PROXY` for correct client IP detection behind reverse proxies
- **Input validation** on all parameters (period, limit, URLs, etc.)

---

## Getting Started

### Prerequisites
- **Node.js** ≥ 18
- **PostgreSQL** ≥ 14

### Installation

```bash
# Clone the repository
git clone <repo-url>
cd shortlink-platform/backend

# Install dependencies
npm install

# Configure environment
# Edit .env with your database credentials and JWT secret
```

### Environment Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `DB_HOST` | PostgreSQL host | `localhost` |
| `DB_PORT` | PostgreSQL port | `5432` |
| `DB_NAME` | Database name | `shortlink_db` |
| `DB_USER` | Database user | `postgres` |
| `DB_PASSWORD` | Database password | `yourpassword` |
| `JWT_SECRET` | Secret key for JWT signing | `<random 96-char hex>` |
| `JWT_EXPIRES_IN` | Token expiration | `1d` |
| `PORT` | Server port | `5000` |
| `APP_BASE_URL` | Public base URL for short links | `http://localhost:5000` |
| `CORS_ORIGIN` | Allowed frontend origins (comma-separated) | `http://localhost:3000` |
| `TRUST_PROXY` | Proxy hops to trust (for correct `req.ip`) | `1` |

### Database Setup

Create the database and tables in PostgreSQL, then run the migrations:

```sql
CREATE DATABASE shortlink_db;
```

```powershell
# Run all migrations
node -e "require('dotenv').config(); const fs=require('fs'); const pool=require('./src/config/db'); pool.query(fs.readFileSync('./migrations/001_add_device_columns.sql','utf8')).then(()=>console.log('001 done')).then(()=>pool.query(fs.readFileSync('./migrations/002_abuse_reports_and_indexes.sql','utf8'))).then(()=>{console.log('002 done');pool.end()}).catch(e=>{console.error(e);pool.end()})"
```

### Running the Server

```powershell
# Development (with auto-reload)
npm run dev

# Production
npm start
```

The API will be available at `http://localhost:5000`.

### Running Tests

```powershell
# Start the server first (in one terminal)
npm start

# Run all tests (in another terminal) — 152 total
npm test

# Or run individually
node tests/deviceAnalytics.test.js    # 63 tests
node tests/linkAnalytics.test.js      # 64 tests
node tests/abuseReport.test.js        # 25 tests
```

---

## Error Responses

All errors follow a consistent format:

**Client error (4xx):**
```json
{ "error": "Short URL not found" }
```

**Server error (5xx):**
```json
{ "error": "Internal server error." }
```

**Rate limit exceeded (429):**
```json
{ "error": "Too many URL creation requests. Please try again later." }
```

**Authentication required (401):**
```json
{ "success": false, "message": "Authentication required" }
```
