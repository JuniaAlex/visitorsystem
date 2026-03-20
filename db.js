/**
 * VisitorLog — MySQL Database Module
 *
 * Creates a connection pool, initialises the database & tables,
 * and seeds sample visitor data on first launch.
 */

const mysql = require('mysql2/promise');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_USER = process.env.DB_USER || 'root';
const DB_PASS = process.env.DB_PASSWORD || '';
const DB_NAME = process.env.DB_NAME || 'visitor_log_os';

// Connection pool (created AFTER the database exists)
let pool;

/**
 * Initialise MySQL: create database, tables, and seed data.
 */
async function initDB() {
  // 1. Connect without a database to create it if needed
  const tmpConn = await mysql.createConnection({
    host: DB_HOST,
    user: DB_USER,
    password: DB_PASS,
  });

  await tmpConn.query(`CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\``);
  await tmpConn.end();

  // 2. Create the pool pointing at the new database
  pool = mysql.createPool({
    host: DB_HOST,
    user: DB_USER,
    password: DB_PASS,
    database: DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
  });

  // 3. Create tables ---------------------------------------------------

  // visitors — stores unique visitor profiles
  await pool.query(`
    CREATE TABLE IF NOT EXISTS visitors (
      id          INT          AUTO_INCREMENT PRIMARY KEY,
      visitorId   VARCHAR(30)  NOT NULL UNIQUE,
      name        VARCHAR(100) NOT NULL,
      phone       VARCHAR(15)  NOT NULL,
      purpose     VARCHAR(255) NOT NULL,
      createdAt   DATETIME     DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // visit_log — each individual visit (entry + optional exit)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS visit_log (
      id            INT          AUTO_INCREMENT PRIMARY KEY,
      visitorId     VARCHAR(30)  NOT NULL,
      visitorName   VARCHAR(100) NOT NULL,
      personToMeet  VARCHAR(100) NOT NULL,
      entryTime     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
      exitTime      DATETIME     DEFAULT NULL,
      status        VARCHAR(20)  DEFAULT 'Inside',
      createdAt     DATETIME     DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (visitorId) REFERENCES visitors(visitorId) ON DELETE CASCADE
    )
  `);

  // 4. Seed sample visitors if empty -----------------------------------
  const [existingVisitors] = await pool.query('SELECT COUNT(*) AS cnt FROM visitors');
  if (existingVisitors[0].cnt === 0) {
    console.log('  ⚠ Visitor table is empty, seeding sample data...');

    const visitors = [
      ['VIS001', 'Arjun Sharma', '9876543210', 'Job Interview'],
      ['VIS002', 'Priya Nair', '8765432109', 'Meeting with HOD'],
      ['VIS003', 'Ravi Kumar', '7654321098', 'Document Submission'],
      ['VIS004', 'Ananya Menon', '9988776655', 'Parent–Teacher Meeting'],
      ['VIS005', 'Suresh Pillai', '9123456789', 'Hostel Admission Inquiry'],
    ];

    for (const [vid, name, phone, purpose] of visitors) {
      await pool.query(
        'INSERT INTO visitors (visitorId, name, phone, purpose) VALUES (?, ?, ?, ?)',
        [vid, name, phone, purpose]
      );
    }
    console.log('  ✔ Seeded 5 sample visitors');

    // Seed visit_log entries
    const logs = [
      ['VIS001', 'Arjun Sharma', 'Dr. Rajesh Verma', 'Exited'],
      ['VIS002', 'Priya Nair', 'Prof. Anita Singh', 'Exited'],
      ['VIS003', 'Ravi Kumar', 'Admin Office', 'Inside'],
      ['VIS004', 'Ananya Menon', 'Class Teacher', 'Inside'],
      ['VIS005', 'Suresh Pillai', 'Warden Mr. Das', 'Exited'],
    ];

    for (const [vid, vname, ptm, status] of logs) {
      const entry = new Date(Date.now() - Math.floor(Math.random() * 4 * 3600000));
      const entryStr = entry.toISOString().slice(0, 19).replace('T', ' ');
      let exitStr = null;
      let st = status;
      if (status === 'Exited') {
        const exit = new Date(entry.getTime() + Math.floor(Math.random() * 60 + 20) * 60000);
        exitStr = exit.toISOString().slice(0, 19).replace('T', ' ');
      } else {
        st = 'Inside';
      }
      await pool.query(
        `INSERT INTO visit_log (visitorId, visitorName, personToMeet, entryTime, exitTime, status)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [vid, vname, ptm, entryStr, exitStr, st]
      );
    }
    console.log('  ✔ Seeded 5 sample visit log entries');
  }

  console.log(`  ✔ Database "${DB_NAME}" ready`);
}

/**
 * Return the pool. Must call initDB() first.
 */
function getPool() {
  return pool;
}

module.exports = { initDB, getPool };
