/**
 * VisitorLog — Automated API Tests
 * 
 * Tests all REST API endpoints against the running server.
 * Usage: node test.js
 * 
 * Prerequisites: server must be running (npm start)
 */

const BASE = 'http://localhost:3000/api';
let passed = 0, failed = 0;
let createdVisitorId = null;
let createdLogId = null;

// ── Helpers ────────────────────────────────────────────────

async function test(name, fn) {
    try {
        await fn();
        passed++;
        console.log(`  ✅ ${name}`);
    } catch (err) {
        failed++;
        console.log(`  ❌ ${name}`);
        console.log(`     → ${err.message}`);
    }
}

function assert(condition, msg) {
    if (!condition) throw new Error(msg || 'Assertion failed');
}

async function api(path, opts = {}) {
    const res = await fetch(`${BASE}${path}`, {
        headers: { 'Content-Type': 'application/json' },
        ...opts,
    });
    const data = await res.json();
    return { status: res.status, data };
}

// ── Tests ──────────────────────────────────────────────────

async function run() {
    console.log('\n🧪 VisitorLog API Tests\n');
    console.log('── Health & Init ──────────────────────');

    await test('GET /api — returns system info', async () => {
        const { status, data } = await api('');
        assert(status === 200, `Expected 200, got ${status}`);
        assert(data.system === 'VisitorLog API', 'Wrong system name');
        assert(data.status === 'online', 'Status not online');
    });

    await test('GET /api/init — loads all data', async () => {
        const { status, data } = await api('/init');
        assert(status === 200, `Expected 200, got ${status}`);
        assert(data.success === true, 'success should be true');
        assert(Array.isArray(data.visitors), 'visitors should be array');
        assert(Array.isArray(data.visit_log), 'visit_log should be array');
    });

    await test('GET /api/stats — returns statistics', async () => {
        const { status, data } = await api('/stats');
        assert(status === 200, `Expected 200, got ${status}`);
        assert(data.success === true, 'success should be true');
        assert(typeof data.data.visitsToday === 'number', 'visitsToday should be number');
        assert(typeof data.data.currentlyInside === 'number', 'currentlyInside should be number');
        assert(typeof data.data.totalVisits === 'number', 'totalVisits should be number');
        assert(typeof data.data.uniqueVisitors === 'number', 'uniqueVisitors should be number');
    });

    console.log('\n── Visitors CRUD ──────────────────────');

    await test('GET /api/visitors — lists all visitors', async () => {
        const { status, data } = await api('/visitors');
        assert(status === 200, `Expected 200, got ${status}`);
        assert(data.success === true, 'success should be true');
        assert(Array.isArray(data.data), 'data should be array');
        assert(data.count >= 0, 'count should be >= 0');
    });

    await test('POST /api/visitors — creates new visitor', async () => {
        const { status, data } = await api('/visitors', {
            method: 'POST',
            body: JSON.stringify({ name: 'Test User', phone: '9999999999', purpose: 'Automated Test' }),
        });
        assert(status === 201, `Expected 201, got ${status}`);
        assert(data.success === true, 'success should be true');
        assert(data.data.visitorId, 'should return visitorId');
        assert(data.data.name === 'Test User', 'name mismatch');
        createdVisitorId = data.data.visitorId;
    });

    await test('POST /api/visitors — rejects missing fields', async () => {
        const { status, data } = await api('/visitors', {
            method: 'POST',
            body: JSON.stringify({ name: 'Incomplete' }),
        });
        assert(status === 400, `Expected 400, got ${status}`);
        assert(data.success === false, 'should fail');
    });

    await test('POST /api/visitors — rejects invalid phone', async () => {
        const { status, data } = await api('/visitors', {
            method: 'POST',
            body: JSON.stringify({ name: 'Bad Phone', phone: '123', purpose: 'Test' }),
        });
        assert(status === 400, `Expected 400, got ${status}`);
        assert(data.success === false, 'should fail');
    });

    await test('GET /api/visitors/:id — gets single visitor', async () => {
        const { status, data } = await api(`/visitors/${createdVisitorId}`);
        assert(status === 200, `Expected 200, got ${status}`);
        assert(data.data.visitorId === createdVisitorId, 'visitorId mismatch');
        assert(data.data.name === 'Test User', 'name mismatch');
    });

    await test('GET /api/visitors/:id — 404 for nonexistent', async () => {
        const { status, data } = await api('/visitors/NONEXIST999');
        assert(status === 404, `Expected 404, got ${status}`);
        assert(data.success === false, 'should fail');
    });

    await test('PUT /api/visitors/:id — updates visitor', async () => {
        const { status, data } = await api(`/visitors/${createdVisitorId}`, {
            method: 'PUT',
            body: JSON.stringify({ name: 'Updated User', phone: '8888888888', purpose: 'Updated Test' }),
        });
        assert(status === 200, `Expected 200, got ${status}`);
        assert(data.data.name === 'Updated User', 'name not updated');
        assert(data.data.phone === '8888888888', 'phone not updated');
    });

    await test('GET /api/visitors?q= — search works', async () => {
        const { status, data } = await api('/visitors?q=Updated');
        assert(status === 200, `Expected 200, got ${status}`);
        assert(data.data.some(v => v.name === 'Updated User'), 'search should find updated user');
    });

    console.log('\n── Visit Log CRUD ────────────────────');

    await test('POST /api/visit-log/entry — records entry', async () => {
        const { status, data } = await api('/visit-log/entry', {
            method: 'POST',
            body: JSON.stringify({ visitorId: createdVisitorId, personToMeet: 'Dr. Test' }),
        });
        assert(status === 201, `Expected 201, got ${status}`);
        assert(data.success === true, 'success should be true');
        assert(data.data.status === 'Inside', 'status should be Inside');
        createdLogId = data.data.id;
    });

    await test('POST /api/visit-log/entry — rejects duplicate entry (already inside)', async () => {
        const { status, data } = await api('/visit-log/entry', {
            method: 'POST',
            body: JSON.stringify({ visitorId: createdVisitorId, personToMeet: 'Dr. Duplicate' }),
        });
        assert(status === 409, `Expected 409, got ${status}`);
        assert(data.success === false, 'should fail');
    });

    await test('POST /api/visit-log/entry — rejects missing fields', async () => {
        const { status, data } = await api('/visit-log/entry', {
            method: 'POST',
            body: JSON.stringify({ visitorId: createdVisitorId }),
        });
        assert(status === 400, `Expected 400, got ${status}`);
        assert(data.success === false, 'should fail');
    });

    await test('GET /api/visit-log — lists all records', async () => {
        const { status, data } = await api('/visit-log');
        assert(status === 200, `Expected 200, got ${status}`);
        assert(data.success === true, 'success should be true');
        assert(Array.isArray(data.data), 'data should be array');
    });

    await test('GET /api/visit-log?status=Inside — filters by status', async () => {
        const { status, data } = await api('/visit-log?status=Inside');
        assert(status === 200, `Expected 200, got ${status}`);
        assert(data.data.every(l => l.status === 'Inside'), 'all should be Inside');
    });

    await test('PUT /api/visit-log/:id/exit — records exit', async () => {
        const { status, data } = await api(`/visit-log/${createdLogId}/exit`, { method: 'PUT' });
        assert(status === 200, `Expected 200, got ${status}`);
        assert(data.data.status === 'Exited', 'status should be Exited');
        assert(data.data.exitTime !== null, 'exitTime should be set');
    });

    await test('PUT /api/visit-log/:id/exit — rejects double exit', async () => {
        const { status, data } = await api(`/visit-log/${createdLogId}/exit`, { method: 'PUT' });
        assert(status === 409, `Expected 409, got ${status}`);
        assert(data.success === false, 'should fail');
    });

    await test('PUT /api/visit-log/9999999/exit — 404 for nonexistent', async () => {
        const { status, data } = await api('/visit-log/9999999/exit', { method: 'PUT' });
        assert(status === 404, `Expected 404, got ${status}`);
    });

    await test('DELETE /api/visit-log/:id — deletes log entry', async () => {
        const { status, data } = await api(`/visit-log/${createdLogId}`, { method: 'DELETE' });
        assert(status === 200, `Expected 200, got ${status}`);
        assert(data.success === true, 'success should be true');
    });

    await test('DELETE /api/visit-log/9999999 — 404 for nonexistent', async () => {
        const { status, data } = await api('/visit-log/9999999', { method: 'DELETE' });
        assert(status === 404, `Expected 404, got ${status}`);
    });

    console.log('\n── Cleanup ───────────────────────────');

    await test('DELETE /api/visitors/:id — deletes test visitor', async () => {
        const { status, data } = await api(`/visitors/${createdVisitorId}`, { method: 'DELETE' });
        assert(status === 200, `Expected 200, got ${status}`);
        assert(data.success === true, 'success should be true');
    });

    await test('GET /api/visitors/:id — confirms deletion', async () => {
        const { status } = await api(`/visitors/${createdVisitorId}`);
        assert(status === 404, `Expected 404 after delete, got ${status}`);
    });

    // ── Summary ──────────────────────────────────────────────
    const total = passed + failed;
    console.log(`\n${'═'.repeat(42)}`);
    console.log(`  Results: ${passed}/${total} passed${failed ? `, ${failed} FAILED` : ''}`);
    console.log(`${'═'.repeat(42)}\n`);

    process.exit(failed > 0 ? 1 : 0);
}

run().catch(err => {
    console.error('Fatal error:', err);
    process.exit(1);
});
