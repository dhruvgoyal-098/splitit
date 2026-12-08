const bcrypt = require('bcryptjs');
const db = require('./index');

/**
 * Generates a crisp, deterministic SVG QR-style matrix as a data URL
 * so demo users have visible QR codes immediately (users can upload real PNG/JPG/SVG QR images anytime).
 */
function generateDemoQrSvgDataUrl(seedText, accentColor) {
  const size = 21;
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const isFinder = (r, c) =>
    (r < 7 && c < 7) || (r < 7 && c >= size - 7) || (r >= size - 7 && c < 7);

  const finderOn = (r, c) => {
    const lr = r >= size - 7 ? r - (size - 7) : r;
    const lc = c >= size - 7 ? c - (size - 7) : c;
    if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
    if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true;
    return false;
  };

  let rects = '';
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      let dark = false;
      if (isFinder(r, c)) {
        dark = finderOn(r, c);
      } else {
        const bit = ((hash >>> ((r * 5 + c * 3) % 24)) ^ (r * 7 + c * 11)) & 1;
        dark = bit === 1;
      }
      if (dark) {
        const fill = isFinder(r, c) ? accentColor : '#0f172a';
        rects += `<rect x="${20 + c * 8}" y="${20 + r * 8}" width="8" height="8" rx="1" fill="${fill}"/>`;
      }
    }
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 208 228" width="208" height="228">
    <rect width="208" height="228" rx="16" fill="#ffffff"/>
    ${rects}
    <text x="104" y="210" font-family="system-ui,sans-serif" font-size="11" font-weight="700" text-anchor="middle" fill="#334155">${seedText}</text>
  </svg>`;

  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

async function seedIfEmpty() {
  const { rows: existing } = await db.query('SELECT COUNT(*)::int AS count FROM users');
  if (Number(existing[0].count) > 0) {
    return;
  }

  console.log('[Seed] Populating demo users, groups, expenses, and payment QRs...');
  const passHash = await bcrypt.hash('demo1234', 10);

  const demoUsers = [
    {
      name: 'Alex Rivera',
      email: 'alex@splitit.app',
      color: '#6366f1',
      handle: 'alex.rivera@okaxis',
      note: 'Scan & pay via UPI or GPay',
    },
    {
      name: 'Priya Sharma',
      email: 'priya@splitit.app',
      color: '#10b981',
      handle: 'priya.sharma@oksbi',
      note: 'PhonePe / BHIM UPI accepted',
    },
    {
      name: 'Sam Chen',
      email: 'sam@splitit.app',
      color: '#f59e0b',
      handle: 'sam.chen@okicici',
      note: 'Send payment screenshot in chat',
    },
    {
      name: 'Maya Patel',
      email: 'maya@splitit.app',
      color: '#ec4899',
      handle: 'maya.patel@ybl',
      note: 'UPI instant transfer',
    },
  ];

  const userIds = [];
  for (const u of demoUsers) {
    const qrData = generateDemoQrSvgDataUrl(u.handle, u.color);
    const { rows } = await db.query(
      `INSERT INTO users (name, email, password_hash, avatar_color, default_currency, payment_qr_data, payment_handle, payment_note)
       VALUES ($1, $2, $3, $4, 'INR', $5, $6, $7)
       RETURNING id`,
      [u.name, u.email, passHash, u.color, qrData, u.handle, u.note]
    );
    userIds.push(rows[0].id);
  }

  const [alexId, priyaId, samId, mayaId] = userIds;

  // Group 1: Goa Beach Trip (demonstrates all 5 split types + multi-payer + greedy reduction!)
  const { rows: g1Rows } = await db.query(
    `INSERT INTO groups (name, description, category, currency, invite_code, simplify_debts, created_by)
     VALUES ('Goa Beach Trip 2026', '4-day coastal getaway with villa, flights, dining, and water sports', 'trip', 'INR', 'GOA2026X', TRUE, $1)
     RETURNING id`,
    [alexId]
  );
  const g1Id = g1Rows[0].id;

  for (const [idx, uid] of userIds.entries()) {
    await db.query(
      'INSERT INTO group_members (group_id, user_id, role) VALUES ($1, $2, $3)',
      [g1Id, uid, idx === 0 ? 'admin' : 'member']
    );
  }

  // Helper to insert seeded expense cleanly
  async function addSeedExpense(groupId, { desc, cents, cat, splitType, date, notes, payers, splits, meta = {}, createdBy }) {
    const { rows } = await db.query(
      `INSERT INTO expenses (group_id, description, amount_cents, category, split_type, expense_date, notes, metadata_json, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)
       RETURNING id`,
      [groupId, desc, cents, cat, splitType, date, notes, JSON.stringify(meta), createdBy]
    );
    const eid = rows[0].id;
    for (const [uid, paid] of payers) {
      await db.query('INSERT INTO expense_payers (expense_id, user_id, paid_cents) VALUES ($1, $2, $3)', [eid, uid, paid]);
    }
    for (const [uid, owed, sv] of splits) {
      await db.query('INSERT INTO expense_splits (expense_id, user_id, owed_cents, share_value) VALUES ($1, $2, $3, $4)', [eid, uid, owed, sv]);
    }
  }

  // 1. Equal split: Beachfront Villa Booking (₹16,000 paid by Alex & Priya multi-payer!)
  await addSeedExpense(g1Id, {
    desc: 'Beachfront Villa Booking (3 Nights)',
    cents: 1600000,
    cat: 'accommodation',
    splitType: 'equal',
    date: '2026-12-01',
    notes: 'Ocean-view 4BHK near Baga; Alex paid booking deposit, Priya paid balance at check-in',
    payers: [
      [alexId, 1000000],
      [priyaId, 600000],
    ],
    splits: [
      [alexId, 400000, 25],
      [priyaId, 400000, 25],
      [samId, 400000, 25],
      [mayaId, 400000, 25],
    ],
    createdBy: alexId,
  });

  // 2. Percentage split: Scooter & SUV Rental (₹6,000 paid by Priya)
  await addSeedExpense(g1Id, {
    desc: 'SUV & Scooter Rentals + Fuel',
    cents: 600000,
    cat: 'travel',
    splitType: 'percentage',
    date: '2026-12-02',
    notes: 'Alex & Sam drove the SUV more; Priya & Maya mostly used scooters',
    payers: [[priyaId, 600000]],
    splits: [
      [alexId, 210000, 35],
      [priyaId, 120000, 20],
      [samId, 180000, 30],
      [mayaId, 90000, 15],
    ],
    createdBy: priyaId,
  });

  // 3. Itemized split: Thalassa Sunset Dinner (₹5,400 paid by Sam)
  await addSeedExpense(g1Id, {
    desc: 'Thalassa Sunset Dinner & Drinks',
    cents: 540000,
    cat: 'food',
    splitType: 'itemized',
    date: '2026-12-03',
    notes: 'Itemized from restaurant bill including 10% service charge',
    payers: [[samId, 540000]],
    splits: [
      [alexId, 154000, 28.52],
      [priyaId, 121000, 22.41],
      [samId, 165000, 30.56],
      [mayaId, 100000, 18.52],
    ],
    meta: {
      items: [
        { name: 'Seafood Platter', amount: 2200, sharedBy: [alexId, samId] },
        { name: 'Mezze & Woodfire Pizza', amount: 1400, sharedBy: [priyaId, mayaId] },
        { name: 'Cocktails & Mocktails', amount: 1300, sharedBy: [alexId, priyaId, samId, mayaId] },
      ],
      taxAmount: 500,
      tipAmount: 0,
    },
    createdBy: samId,
  });

  // 4. Shares split: Parasailing & Jet Ski Combo (₹4,500 paid by Maya)
  await addSeedExpense(g1Id, {
    desc: 'Parasailing & Jet Ski Adventure',
    cents: 450000,
    cat: 'entertainment',
    splitType: 'shares',
    date: '2026-12-04',
    notes: 'Sam did double jet ski session (2 shares); Maya skipped parasailing (0.5 share)',
    payers: [[mayaId, 450000]],
    splits: [
      [alexId, 100000, 1],
      [priyaId, 100000, 1],
      [samId, 200000, 2],
      [mayaId, 50000, 0.5],
    ],
    createdBy: mayaId,
  });

  // 5. Exact split: Souvenirs & Beach Shack Snacks (₹2,800 paid by Alex)
  await addSeedExpense(g1Id, {
    desc: 'Beach Shack Snacks & Souvenirs',
    cents: 280000,
    cat: 'shopping',
    splitType: 'exact',
    date: '2026-12-05',
    notes: 'Exact amounts from shack tab',
    payers: [[alexId, 280000]],
    splits: [
      [alexId, 60000, 600],
      [priyaId, 80000, 800],
      [samId, 50000, 500],
      [mayaId, 90000, 900],
    ],
    createdBy: alexId,
  });

  await db.query(
    `INSERT INTO activity_logs (group_id, user_id, action_type, summary) VALUES
     ($1, $2, 'group_created', 'Alex Rivera created group "Goa Beach Trip 2026"'),
     ($1, $3, 'expense_added', 'Priya Sharma added "SUV & Scooter Rentals + Fuel" (INR 6000.00, percentage)'),
     ($1, $4, 'expense_added', 'Sam Chen added "Thalassa Sunset Dinner & Drinks" (INR 5400.00, itemized)'),
     ($1, $5, 'expense_added', 'Maya Patel added "Parasailing & Jet Ski Adventure" (INR 4500.00, shares)'),
     ($1, $2, 'expense_added', 'Alex Rivera added "Beach Shack Snacks & Souvenirs" (INR 2800.00, exact)')`,
    [g1Id, alexId, priyaId, samId, mayaId]
  );

  // Group 2: Apartment 4B Shared (Monthly Recurring Bills)
  const { rows: g2Rows } = await db.query(
    `INSERT INTO groups (name, description, category, currency, invite_code, simplify_debts, created_by)
     VALUES ('Apartment 4B Shared', 'Monthly rent, fiber Wi-Fi, electricity, and groceries', 'home', 'INR', 'APT4B999', TRUE, $1)
     RETURNING id`,
    [priyaId]
  );
  const g2Id = g2Rows[0].id;

  for (const [idx, uid] of [priyaId, alexId, samId].entries()) {
    await db.query(
      'INSERT INTO group_members (group_id, user_id, role) VALUES ($1, $2, $3)',
      [g2Id, uid, idx === 0 ? 'admin' : 'member']
    );
  }

  await addSeedExpense(g2Id, {
    desc: 'Monthly Apartment Rent (Master + 2 Rooms)',
    cents: 3600000,
    cat: 'utilities',
    splitType: 'shares',
    date: '2026-12-01',
    notes: 'Priya has master bedroom (1.5 shares); Alex & Sam have 1 share each',
    payers: [[priyaId, 3600000]],
    splits: [
      [priyaId, 1542900, 1.5],
      [alexId, 1028550, 1],
      [samId, 1028550, 1],
    ],
    createdBy: priyaId,
  });

  await addSeedExpense(g2Id, {
    desc: 'Groceries & Household Essentials',
    cents: 450000,
    cat: 'groceries',
    splitType: 'equal',
    date: '2026-12-04',
    notes: 'Weekly supermarket run',
    payers: [[alexId, 450000]],
    splits: [
      [priyaId, 150000, 33.33],
      [alexId, 150000, 33.33],
      [samId, 150000, 33.33],
    ],
    createdBy: alexId,
  });

  await db.query(
    `INSERT INTO activity_logs (group_id, user_id, action_type, summary) VALUES
     ($1, $2, 'group_created', 'Priya Sharma created group "Apartment 4B Shared"'),
     ($1, $3, 'expense_added', 'Alex Rivera added "Groceries & Household Essentials" (INR 4500.00, equal)')`,
    [g2Id, priyaId, alexId]
  );

  console.log('[Seed] Demo data seeded successfully.');
}

module.exports = {
  seedIfEmpty,
  generateDemoQrSvgDataUrl,
};
