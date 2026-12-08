const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const db = require('../server/db');
const { createApp } = require('../server/index');

function requestJson(baseUrl, path, { method = 'GET', body, token } = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, baseUrl);
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request(
      url,
      {
        method,
        headers: {
          ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => {
          raw += chunk;
        });
        res.on('end', () => {
          const isJson = (res.headers['content-type'] || '').includes('application/json');
          resolve({
            status: res.statusCode,
            body: isJson && raw ? JSON.parse(raw) : raw,
          });
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

test('full end-to-end Split-It API flow (auth, QR upload, group, multi-split, greedy, settle, CSV)', async () => {
  await db.initDb({ databaseUrl: '', pgliteDir: 'memory://' });
  const app = createApp();
  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Register 3 users
    const u1 = await requestJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { name: 'Alice', email: 'alice@test.com', password: 'password123', defaultCurrency: 'INR' },
    });
    assert.equal(u1.status, 201);
    const token1 = u1.body.token;
    const aliceId = u1.body.user.id;

    const u2 = await requestJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { name: 'Bob', email: 'bob@test.com', password: 'password123' },
    });
    assert.equal(u2.status, 201);
    const token2 = u2.body.token;
    const bobId = u2.body.user.id;

    const u3 = await requestJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { name: 'Charlie', email: 'charlie@test.com', password: 'password123' },
    });
    assert.equal(u3.status, 201);
    const token3 = u3.body.token;
    const charlieId = u3.body.user.id;

    // 2. Alice uploads Payment QR & UPI handle
    const sampleQr = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const profRes = await requestJson(baseUrl, '/api/auth/profile', {
      method: 'PUT',
      token: token1,
      body: {
        paymentQrData: sampleQr,
        paymentHandle: 'alice@okaxis',
        paymentNote: 'Pay via UPI',
      },
    });
    assert.equal(profRes.status, 200);
    assert.equal(profRes.body.user.payment_handle, 'alice@okaxis');

    // 3. Alice creates group; Bob & Charlie join via invite code
    const grpRes = await requestJson(baseUrl, '/api/groups', {
      method: 'POST',
      token: token1,
      body: { name: 'Weekend Trip', currency: 'INR', simplifyDebts: true },
    });
    assert.equal(grpRes.status, 201);
    const groupId = grpRes.body.group.id;
    const inviteCode = grpRes.body.group.invite_code;

    const joinBob = await requestJson(baseUrl, '/api/groups/join', {
      method: 'POST',
      token: token2,
      body: { inviteCode },
    });
    assert.equal(joinBob.status, 200);

    const joinCharlie = await requestJson(baseUrl, '/api/groups/join', {
      method: 'POST',
      token: token3,
      body: { inviteCode },
    });
    assert.equal(joinCharlie.status, 200);

    // Verify Bob can see Alice's uploaded Payment QR in the group members list!
    const aliceInGroup = joinBob.body.members.find((m) => m.id === aliceId);
    assert.equal(aliceInGroup.payment_qr_data, sampleQr);
    assert.equal(aliceInGroup.payment_handle, 'alice@okaxis');

    // 4. Add expenses creating a chain: Alice paid 300 (equal A,B,C), Bob paid 200 (percentage B 50%, C 50%)
    const e1 = await requestJson(baseUrl, `/api/groups/${groupId}/expenses`, {
      method: 'POST',
      token: token1,
      body: {
        description: 'Hotel',
        amount: 300,
        category: 'accommodation',
        splitType: 'equal',
        paidBy: aliceId,
        participants: [aliceId, bobId, charlieId],
      },
    });
    assert.equal(e1.status, 201);

    const e2 = await requestJson(baseUrl, `/api/groups/${groupId}/expenses`, {
      method: 'POST',
      token: token2,
      body: {
        description: 'Dinner',
        amount: 200,
        category: 'food',
        splitType: 'percentage',
        paidBy: bobId,
        participants: [
          { userId: bobId, percentage: 50 },
          { userId: charlieId, percentage: 50 },
        ],
      },
    });
    assert.equal(e2.status, 201);

    // Net balances:
    // Alice: +300 - 100 = +200
    // Bob: +200 - 100 - 100 = 0!
    // Charlie: 0 - 100 - 100 = -200
    // Pairwise had Bob->Alice 100 & Charlie->Alice 100 & Charlie->Bob 100 (3 tx)!
    // Greedy collapses Bob out completely -> only Charlie->Alice 200 (1 tx)!
    assert.equal(e2.body.analysis.stats.directCount, 3);
    assert.equal(e2.body.analysis.stats.greedyCount, 1);
    assert.equal(e2.body.analysis.stats.transactionsSaved, 2);
    assert.equal(e2.body.analysis.greedyTransactions[0].fromUserId, charlieId);
    assert.equal(e2.body.analysis.greedyTransactions[0].toUserId, aliceId);
    assert.equal(e2.body.analysis.greedyTransactions[0].amountCents, 20000);

    // 5. Enforce receiver-only rule: Charlie (payer) & Bob (other member) CANNOT mark payment to Alice
    const payerSettleAttempt = await requestJson(baseUrl, `/api/groups/${groupId}/settlements`, {
      method: 'POST',
      token: token3,
      body: {
        fromUserId: charlieId,
        toUserId: aliceId,
        amount: 200,
        paymentMethod: 'UPI / QR',
      },
    });
    assert.equal(payerSettleAttempt.status, 403);

    const thirdPartyAttempt = await requestJson(baseUrl, `/api/groups/${groupId}/settlements`, {
      method: 'POST',
      token: token2,
      body: {
        fromUserId: charlieId,
        toUserId: aliceId,
        amount: 200,
        paymentMethod: 'Cash',
      },
    });
    assert.equal(thirdPartyAttempt.status, 403);

    // Only Alice (receiver) can mark payment from Charlie to herself as received
    const settleRes = await requestJson(baseUrl, `/api/groups/${groupId}/settlements`, {
      method: 'POST',
      token: token1,
      body: {
        fromUserId: charlieId,
        toUserId: aliceId,
        amount: 200,
        paymentMethod: 'UPI / QR',
      },
    });
    assert.equal(settleRes.status, 201);
    assert.equal(settleRes.body.analysis.greedyTransactions.length, 0);

    const settlementId = settleRes.body.settlements[0].id;
    const nonReceiverDelete = await requestJson(baseUrl, `/api/settlements/${settlementId}`, {
      method: 'DELETE',
      token: token3,
    });
    assert.equal(nonReceiverDelete.status, 403);

    // 6. Export CSV
    const csvRes = await requestJson(baseUrl, `/api/groups/${groupId}/export`, { token: token1 });
    assert.equal(csvRes.status, 200);
    assert.match(csvRes.body, /Hotel/);
    assert.match(csvRes.body, /Dinner/);
  } finally {
    server.close();
    await db.closeDb();
  }
});
