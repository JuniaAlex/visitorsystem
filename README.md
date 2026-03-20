# 🪪 VisitorLog — Smart Visitor Entry & Exit Log System

A complete **Visitor Management System** built with a single-file HTML/CSS/JS frontend and Node.js/Express backend, with full MySQL persistence.

---

## 📁 Project Structure

```
visitor-log-os/
├── visitor-system.html   ← Single-file frontend (UI + JS)
├── server.js             ← Node.js + Express REST API backend
├── db.js                 ← MySQL connection pool + auto-init
├── package.json          ← Dependencies
├── .env                  ← Environment variables (gitignored)
├── .env.example          ← Template for .env
├── .gitignore
└── README.md
```

---

## 🚀 Quick Start

### Step 1 — Install dependencies
```bash
npm install
```

### Step 2 — Configure environment
```bash
cp .env.example .env
```
Open `.env` and set your MySQL password:
```env
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_mysql_password_here
DB_NAME=visitor_log_os
PORT=3000
```

### Step 3 — Start the server
```bash
npm start
```
The server will automatically:
- Create the `visitor_log_os` database
- Create `visitors` and `visit_log` tables
- Seed 5 sample visitors and visit records

### Step 4 — Open in browser
```
http://localhost:3000
```

---

## 💡 Smart Hybrid Mode

The frontend auto-detects server availability:
- 📡 **MySQL Mode** — if the server is active, all data is saved to MySQL
- 💾 **Offline Mode** — if server is offline, a warning banner appears with a Retry button

Look for the connection badge in the top-right corner!

---

## 🗄️ Database Schema

```sql
-- Unique visitor profiles
CREATE TABLE visitors (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  visitorId   VARCHAR(30)  NOT NULL UNIQUE,
  name        VARCHAR(100) NOT NULL,
  phone       VARCHAR(15)  NOT NULL,
  purpose     VARCHAR(255) NOT NULL,
  createdAt   DATETIME     DEFAULT CURRENT_TIMESTAMP
);

-- Each individual visit (entry + exit)
CREATE TABLE visit_log (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  visitorId     VARCHAR(30)  NOT NULL,
  visitorName   VARCHAR(100) NOT NULL,
  personToMeet  VARCHAR(100) NOT NULL,
  entryTime     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  exitTime      DATETIME     DEFAULT NULL,
  status        VARCHAR(20)  DEFAULT 'Inside',
  createdAt     DATETIME     DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (visitorId) REFERENCES visitors(visitorId) ON DELETE CASCADE
);
```

---

## 🔌 REST API Reference

### Base URL: `http://localhost:3000`

### Initial Load
| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/init` | Load all visitors + visit log at once |
| `GET` | `/api/stats` | System-wide statistics |

### Visitors
| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/visitors` | All visitors (supports `?q=`, `?purpose=`) |
| `GET` | `/api/visitors/:visitorId` | Single visitor |
| `POST` | `/api/visitors` | Register new visitor |
| `PUT` | `/api/visitors/:visitorId` | Update visitor |
| `DELETE` | `/api/visitors/:visitorId` | Delete visitor + cascade logs |

### Visit Log
| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/visit-log` | All visit records (supports `?status=`, `?date=`, `?q=`) |
| `POST` | `/api/visit-log/entry` | Record visitor entry |
| `PUT` | `/api/visit-log/:id/exit` | Record visitor exit |
| `DELETE` | `/api/visit-log/:id` | Delete log entry |

---

## 🔒 Security

- **Helmet** — secure HTTP headers
- **Rate limiting** — 100 requests per 15 minutes per IP
- **Input sanitisation** — server-side stripping of `<>` tags
- **XSS protection** — frontend escapes all user data before render
- **Parameterised queries** — all SQL uses prepared statements (no string interpolation)
- **Environment variables** — credentials stored in `.env`, not in code

---

## ✨ Features

- ✅ **Full CRUD** for Visitors and Visit Log
- ✅ **Auto entry time** — recorded server-side on entry
- ✅ **Exit tracking** — mark exit from dashboard, exit page, or by log ID
- ✅ **Daily Report** — summary stats + full table, printable
- ✅ **CSV Export** — download visit log or daily report as CSV
- ✅ **Auto-refresh** — dashboard updates every 30 seconds
- ✅ **Search & filter** — by name, phone, status, date
- ✅ **Live duration** — shows time inside in real-time
- ✅ **Keyboard shortcuts** — D, E, X, V, L, R
- ✅ **Responsive mobile layout** — sidebar collapses to hamburger menu on small screens
- ✅ **Offline detection** — banner with retry when server is down
- ✅ **Animated counters, particles, glow effects**
- ✅ **Cascade delete** — deleting a visitor removes all their log entries

---

## 🛠 Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | HTML5, CSS3, Vanilla JavaScript |
| Backend | Node.js, Express.js |
| Database | MySQL 8 with mysql2 driver |
| Security | Helmet, express-rate-limit |
| Config | dotenv |
| Fonts | DM Serif Display + Outfit + JetBrains Mono (Google Fonts) |
