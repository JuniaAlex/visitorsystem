/**
 * VisitorLog — Visitor Entry & Exit Log System
 * Backend: Node.js + Express.js + MySQL REST API
 *
 * Setup:
 *   cp .env.example .env   (then edit .env with your MySQL password)
 *   npm install
 *   node server.js
 *
 * API runs on: http://localhost:3000
 */

require('dotenv').config();

const express = require('express');
const cors = require('cors');
const path = require('path');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { initDB, getPool } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

// ── Security & middleware ──────────────────────────────────────
app.use(helmet({
  contentSecurityPolicy: false,   // frontend loads Google Fonts CDN
  crossOriginEmbedderPolicy: false,
}));
app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Rate limiting — 100 requests per 15 minutes per IP
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests, please try again later.' },
});
app.use('/api/', apiLimiter);

// Favicon fix
app.get('/favicon.ico', (req, res) => res.status(204).end());

// Helper — get the pool (available after initDB)
const db = () => getPool();

// ── Input sanitisation helper ──────────────────────────────────
function sanitise(str) {
  if (typeof str !== 'string') return str;
  return str.replace(/[<>]/g, '').trim();
}

// ============================================================
// HEALTH CHECK / INITIAL DATA LOAD
// ============================================================
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'visitor-system.html'));
});

app.get('/api', (req, res) => {
  res.json({
    system: 'VisitorLog API',
    version: '1.1.0',
    status: 'online',
    endpoints: {
      visitors: '/api/visitors',
      visit_log: '/api/visit-log',
      stats: '/api/stats',
    }
  });
});

// Load all data at once (used by frontend on startup)
app.get('/api/init', async (req, res) => {
  try {
    const [visitors] = await db().query('SELECT * FROM visitors ORDER BY createdAt DESC');
    const [visit_log] = await db().query('SELECT * FROM visit_log ORDER BY entryTime DESC');
    res.json({ success: true, visitors, visit_log });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ============================================================
// STATS ENDPOINT
// ============================================================
app.get('/api/stats', async (req, res) => {
  try {
    const [[today]] = await db().query(
      "SELECT COUNT(*) AS cnt FROM visit_log WHERE DATE(entryTime) = CURDATE()"
    );
    const [[inside]] = await db().query(
      "SELECT COUNT(*) AS cnt FROM visit_log WHERE status = 'Inside'"
    );
    const [[total]] = await db().query("SELECT COUNT(*) AS cnt FROM visit_log");
    const [[unique]] = await db().query("SELECT COUNT(DISTINCT visitorId) AS cnt FROM visit_log");
    const [[exited]] = await db().query("SELECT COUNT(*) AS cnt FROM visit_log WHERE status = 'Exited'");

    res.json({
      success: true,
      data: {
        visitsToday: today.cnt,
        currentlyInside: inside.cnt,
        totalVisits: total.cnt,
        uniqueVisitors: unique.cnt,
        totalExited: exited.cnt,
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ============================================================
// VISITORS — CRUD
// ============================================================

// GET all visitors (supports ?q= search)
app.get('/api/visitors', async (req, res) => {
  try {
    const { q, purpose } = req.query;
    let sql = 'SELECT * FROM visitors';
    const conditions = [];
    const params = [];

    if (q) {
      conditions.push('(name LIKE ? OR phone LIKE ? OR visitorId LIKE ?)');
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }
    if (purpose) { conditions.push('purpose = ?'); params.push(purpose); }
    if (conditions.length) sql += ' WHERE ' + conditions.join(' AND ');
    sql += ' ORDER BY createdAt DESC';

    const [rows] = await db().query(sql, params);
    res.json({ success: true, count: rows.length, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET single visitor
app.get('/api/visitors/:visitorId', async (req, res) => {
  try {
    const [rows] = await db().query(
      'SELECT * FROM visitors WHERE visitorId = ?', [req.params.visitorId]
    );
    if (!rows.length) return res.status(404).json({ success: false, message: 'Visitor not found' });
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST register new visitor
app.post('/api/visitors', async (req, res) => {
  try {
    const name = sanitise(req.body.name);
    const phone = sanitise(req.body.phone);
    const purpose = sanitise(req.body.purpose);

    if (!name || !phone || !purpose) {
      return res.status(400).json({ success: false, message: 'name, phone, purpose are required' });
    }
    if (!/^\d{10}$/.test(phone)) {
      return res.status(400).json({ success: false, message: 'Phone must be 10 digits' });
    }

    // Auto-generate a unique visitorId: VIS + timestamp suffix
    const visitorId = 'VIS' + Date.now().toString().slice(-7);

    const [result] = await db().query(
      'INSERT INTO visitors (visitorId, name, phone, purpose) VALUES (?, ?, ?, ?)',
      [visitorId, name, phone, purpose]
    );
    const [rows] = await db().query('SELECT * FROM visitors WHERE id = ?', [result.insertId]);
    res.status(201).json({ success: true, message: 'Visitor registered', data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT update visitor
app.put('/api/visitors/:visitorId', async (req, res) => {
  try {
    const [rows] = await db().query(
      'SELECT * FROM visitors WHERE visitorId = ?', [req.params.visitorId]
    );
    if (!rows.length) return res.status(404).json({ success: false, message: 'Visitor not found' });

    const v = rows[0];
    const name = sanitise(req.body.name) || v.name;
    const phone = sanitise(req.body.phone) || v.phone;
    const purpose = sanitise(req.body.purpose) || v.purpose;

    await db().query(
      'UPDATE visitors SET name=?, phone=?, purpose=? WHERE visitorId=?',
      [name, phone, purpose, v.visitorId]
    );
    const [result] = await db().query('SELECT * FROM visitors WHERE visitorId = ?', [v.visitorId]);
    res.json({ success: true, message: 'Visitor updated', data: result[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE visitor (cascades to visit_log via FK)
app.delete('/api/visitors/:visitorId', async (req, res) => {
  try {
    const [rows] = await db().query(
      'SELECT * FROM visitors WHERE visitorId = ?', [req.params.visitorId]
    );
    if (!rows.length) return res.status(404).json({ success: false, message: 'Visitor not found' });
    await db().query('DELETE FROM visitors WHERE visitorId = ?', [req.params.visitorId]);
    res.json({ success: true, message: `Visitor "${rows[0].name}" deleted` });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ============================================================
// VISIT LOG — CRUD
// ============================================================

// GET all visit-log entries (supports ?status=, ?date=, ?q=)
app.get('/api/visit-log', async (req, res) => {
  try {
    const { status, date, q } = req.query;
    let sql = 'SELECT * FROM visit_log';
    const conditions = [];
    const params = [];

    if (status) { conditions.push('status = ?'); params.push(status); }
    if (date) { conditions.push('DATE(entryTime) = ?'); params.push(date); }
    if (q) {
      conditions.push('(visitorName LIKE ? OR personToMeet LIKE ?)');
      params.push(`%${q}%`, `%${q}%`);
    }
    if (conditions.length) sql += ' WHERE ' + conditions.join(' AND ');
    sql += ' ORDER BY entryTime DESC LIMIT 200';

    const [rows] = await db().query(sql, params);
    res.json({ success: true, count: rows.length, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST record new entry — body: { visitorId, personToMeet }
app.post('/api/visit-log/entry', async (req, res) => {
  try {
    const visitorId = sanitise(req.body.visitorId);
    const personToMeet = sanitise(req.body.personToMeet);

    if (!visitorId || !personToMeet) {
      return res.status(400).json({ success: false, message: 'visitorId and personToMeet are required' });
    }

    const [visitors] = await db().query(
      'SELECT * FROM visitors WHERE visitorId = ?', [visitorId]
    );
    if (!visitors.length) return res.status(404).json({ success: false, message: 'Visitor not found' });
    const visitor = visitors[0];

    // Check if already inside
    const [active] = await db().query(
      'SELECT id FROM visit_log WHERE visitorId = ? AND status = "Inside"', [visitorId]
    );
    if (active.length) {
      return res.status(409).json({ success: false, message: 'Visitor is already inside' });
    }

    const [result] = await db().query(
      `INSERT INTO visit_log (visitorId, visitorName, personToMeet, entryTime, status)
       VALUES (?, ?, ?, NOW(), 'Inside')`,
      [visitorId, visitor.name, personToMeet]
    );
    const [rows] = await db().query('SELECT * FROM visit_log WHERE id = ?', [result.insertId]);
    res.status(201).json({ success: true, message: 'Entry recorded', data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT record exit — :id = visit_log.id
app.put('/api/visit-log/:id/exit', async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ success: false, message: 'Invalid ID' });

    const [rows] = await db().query('SELECT * FROM visit_log WHERE id = ?', [id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Visit record not found' });
    if (rows[0].status === 'Exited') {
      return res.status(409).json({ success: false, message: 'Exit already recorded' });
    }

    await db().query(
      "UPDATE visit_log SET exitTime = NOW(), status = 'Exited' WHERE id = ?", [id]
    );
    const [result] = await db().query('SELECT * FROM visit_log WHERE id = ?', [id]);
    res.json({ success: true, message: 'Exit recorded', data: result[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE visit log entry
app.delete('/api/visit-log/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ success: false, message: 'Invalid ID' });

    const [rows] = await db().query('SELECT * FROM visit_log WHERE id = ?', [id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Visit record not found' });
    await db().query('DELETE FROM visit_log WHERE id = ?', [id]);
    res.json({ success: true, message: 'Visit log entry deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ============================================================
// SERVE FRONTEND
// ============================================================
app.use(express.static(__dirname));

app.get(['/index.html', '/visitor-system.html'], (req, res) => {
  res.sendFile(path.join(__dirname, 'visitor-system.html'));
});

// ── Global error handler ───────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ success: false, message: 'Internal server error' });
});

// ============================================================
// START SERVER (after DB is ready)
// ============================================================
initDB().then(() => {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n🚀  Server running at http://localhost:${PORT}`);
    console.log(`🏠  Frontend at http://localhost:${PORT}/visitor-system.html`);
    console.log(`\n📡  API Endpoints:`);
    console.log(`  → GET    /api/stats`);
    console.log(`  → GET    /api/init`);
    console.log(`  → GET    /api/visitors`);
    console.log(`  → POST   /api/visitors`);
    console.log(`  → PUT    /api/visitors/:visitorId`);
    console.log(`  → DELETE /api/visitors/:visitorId`);
    console.log(`  → GET    /api/visit-log`);
    console.log(`  → POST   /api/visit-log/entry`);
    console.log(`  → PUT    /api/visit-log/:id/exit`);
    console.log(`  → DELETE /api/visit-log/:id`);
    console.log(`\n=================================\n`);
  });
}).catch(err => {
  console.error('❌  Failed to initialise database:', err.message);
  console.error('    Make sure MySQL is running on localhost:3306');
  process.exit(1);
});

module.exports = app;
