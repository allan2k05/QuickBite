/**
 * QuickBite — server.js
 * Express REST API + static file serving
 * http://localhost:3000
 */

const express = require('express');
const cors    = require('cors');
const path    = require('path');
const { getDb } = require('./db');

const app  = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Serve frontend (index.html, style.css, script.js, hero_banner.png …)
app.use(express.static(path.join(__dirname, '..')));

/* ─── db reference (set after async init) ─── */
let db;

/* ════════════════════════════════════════════
   HELPER — run a SELECT and return rows
   ════════════════════════════════════════════ */
function query(sql, params = []) {
  const res = db.exec(sql, params);
  if (!res.length) return [];
  const { columns, values } = res[0];
  return values.map(row =>
    Object.fromEntries(columns.map((col, i) => [col, row[i]]))
  );
}

function queryOne(sql, params = []) {
  return query(sql, params)[0] || null;
}

function run(sql, params = []) {
  db.run(sql, params);
  db.persist();
  // Return last inserted rowid via a scalar query
  const row = queryOne('SELECT last_insert_rowid() as id');
  return { lastInsertRowid: row?.id ?? null };
}

/* ════════════════════════════════════════════
   FOODS
   ════════════════════════════════════════════ */

// GET /api/foods?cat=biryani&search=chicken
app.get('/api/foods', (req, res) => {
  try {
    const { cat, search } = req.query;
    let sql = 'SELECT * FROM foods';
    const params = [];
    const conds  = [];

    if (cat && cat !== 'all') {
      conds.push('category = ?');
      params.push(cat);
    }
    if (search) {
      conds.push('(LOWER(name) LIKE ? OR LOWER(description) LIKE ? OR LOWER(category) LIKE ?)');
      const t = `%${search.toLowerCase()}%`;
      params.push(t, t, t);
    }
    if (conds.length) sql += ' WHERE ' + conds.join(' AND ');
    sql += ' ORDER BY id';

    const foods = query(sql, params);
    res.json({ success: true, data: foods });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to fetch foods' });
  }
});

// GET /api/foods/:id
app.get('/api/foods/:id', (req, res) => {
  try {
    const food = queryOne('SELECT * FROM foods WHERE id = ?', [req.params.id]);
    if (!food) return res.status(404).json({ success: false, message: 'Food not found' });
    res.json({ success: true, data: food });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

/* ════════════════════════════════════════════
   ORDERS
   ════════════════════════════════════════════ */

// POST /api/orders
app.post('/api/orders', (req, res) => {
  try {
    const { customer_name, phone, address, payment_method, items } = req.body;

    if (!customer_name?.trim()) return res.status(400).json({ success: false, message: 'Name is required' });
    if (!phone?.trim())         return res.status(400).json({ success: false, message: 'Phone is required' });
    if (!address?.trim())       return res.status(400).json({ success: false, message: 'Address is required' });
    if (!items?.length)         return res.status(400).json({ success: false, message: 'Cart is empty' });

    // Re-calculate totals server-side (tamper-proof)
    let subtotal = 0;
    const enriched = [];
    for (const item of items) {
      const food = queryOne('SELECT * FROM foods WHERE id = ?', [item.food_id]);
      if (!food) return res.status(400).json({ success: false, message: `Food id ${item.food_id} not found` });
      subtotal += food.price * item.quantity;
      enriched.push({ food_id: food.id, food_name: food.name, quantity: item.quantity, unit_price: food.price });
    }
    const delivery_fee = 40;
    const tax          = Math.round(subtotal * 0.05);
    const total        = subtotal + delivery_fee + tax;
    const order_id     = 'QB' + Date.now().toString(36).toUpperCase().slice(-6);

    // Insert order
    run(
      `INSERT INTO orders (order_id, customer_name, phone, address, payment_method, subtotal, delivery_fee, tax, total)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [order_id, customer_name.trim(), phone.trim(), address.trim(),
       payment_method || 'cod', subtotal, delivery_fee, tax, total]
    );

    // Insert each order item
    for (const it of enriched) {
      run(
        `INSERT INTO order_items (order_id, food_id, food_name, quantity, unit_price)
         VALUES (?, ?, ?, ?, ?)`,
        [order_id, it.food_id, it.food_name, it.quantity, it.unit_price]
      );
    }

    console.log(`📦  New order: ${order_id} | ₹${total} | ${customer_name.trim()}`);
    res.status(201).json({
      success: true,
      message: 'Order placed successfully!',
      data: { order_id, subtotal, delivery_fee, tax, total, status: 'confirmed' }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to place order' });
  }
});

// GET /api/orders  (all orders, newest first)
app.get('/api/orders', (req, res) => {
  try {
    const orders = query(`
      SELECT o.*,
             GROUP_CONCAT(oi.food_name || ' x' || oi.quantity, ', ') AS items_summary
      FROM   orders o
      LEFT JOIN order_items oi ON o.order_id = oi.order_id
      GROUP  BY o.id
      ORDER  BY o.created_at DESC
      LIMIT  100
    `);
    res.json({ success: true, data: orders });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// GET /api/orders/:order_id
app.get('/api/orders/:order_id', (req, res) => {
  try {
    const order = queryOne('SELECT * FROM orders WHERE order_id = ?', [req.params.order_id]);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    const orderItems = query('SELECT * FROM order_items WHERE order_id = ?', [req.params.order_id]);
    res.json({ success: true, data: { ...order, items: orderItems } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// PATCH /api/orders/:order_id/status
app.patch('/api/orders/:order_id/status', (req, res) => {
  try {
    const { status } = req.body;
    const valid = ['confirmed', 'preparing', 'out_for_delivery', 'delivered', 'cancelled'];
    if (!valid.includes(status))
      return res.status(400).json({ success: false, message: 'Invalid status' });

    const existing = queryOne('SELECT id FROM orders WHERE order_id = ?', [req.params.order_id]);
    if (!existing) return res.status(404).json({ success: false, message: 'Order not found' });

    run('UPDATE orders SET status = ? WHERE order_id = ?', [status, req.params.order_id]);
    res.json({ success: true, message: `Status updated to "${status}"` });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

/* ════════════════════════════════════════════
   REVIEWS
   ════════════════════════════════════════════ */

// GET /api/reviews
app.get('/api/reviews', (req, res) => {
  try {
    const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    const reviews = query(`SELECT * FROM reviews ORDER BY created_at DESC LIMIT 50`).map(r => {
      const d = new Date(r.created_at);
      r.formatted_date = `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
      return r;
    });
    res.json({ success: true, data: reviews });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// POST /api/reviews
app.post('/api/reviews', (req, res) => {
  try {
    const { reviewer_name, rating, comment } = req.body;
    if (!reviewer_name?.trim()) return res.status(400).json({ success: false, message: 'Name is required' });
    if (!comment?.trim())       return res.status(400).json({ success: false, message: 'Comment is required' });
    if (!rating || rating < 1 || rating > 5)
      return res.status(400).json({ success: false, message: 'Rating 1–5 required' });

    const { lastInsertRowid } = run(
      'INSERT INTO reviews (reviewer_name, rating, comment) VALUES (?, ?, ?)',
      [reviewer_name.trim(), parseInt(rating), comment.trim()]
    );
    const review = queryOne('SELECT * FROM reviews WHERE id = ?', [lastInsertRowid]);
    console.log(`⭐  Review from ${reviewer_name} — ${rating}/5`);
    res.status(201).json({ success: true, message: 'Review submitted!', data: review });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to submit review' });
  }
});

/* ════════════════════════════════════════════
   STATS
   ════════════════════════════════════════════ */
app.get('/api/stats', (req, res) => {
  try {
    const totalOrders  = queryOne('SELECT COUNT(*) AS cnt FROM orders')?.cnt || 0;
    const totalRevenue = queryOne('SELECT COALESCE(SUM(total),0) AS s FROM orders')?.s || 0;
    const avgRating    = queryOne('SELECT ROUND(AVG(rating),1) AS a FROM reviews')?.a || 0;
    const totalItems   = queryOne('SELECT COUNT(*) AS cnt FROM foods')?.cnt || 0;
    res.json({ success: true, data: { totalOrders, totalRevenue, avgRating, totalItems } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

/* ════════════════════════════════════════════
   AUTH
   ════════════════════════════════════════════ */
app.post('/api/auth/register', (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name?.trim() || !email?.trim() || !password?.trim()) {
      return res.status(400).json({ success: false, message: 'All fields are required' });
    }
    const existing = queryOne('SELECT id FROM users WHERE email = ?', [email.trim()]);
    if (existing) return res.status(400).json({ success: false, message: 'Email already exists' });
    
    // In production, encrypt the password! Plaintext for demo purposes.
    const { lastInsertRowid } = run(
      'INSERT INTO users (name, email, password) VALUES (?, ?, ?)',
      [name.trim(), email.trim(), password]
    );
    const user = queryOne('SELECT id, name, email FROM users WHERE id = ?', [lastInsertRowid]);
    res.status(201).json({ success: true, message: 'Registered successfully', data: user });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error during registration' });
  }
});

app.post('/api/auth/login', (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email?.trim() || !password?.trim()) {
      return res.status(400).json({ success: false, message: 'Email and password required' });
    }
    const user = queryOne('SELECT id, name, email, password FROM users WHERE email = ?', [email.trim()]);
    if (!user || user.password !== password) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }
    delete user.password;
    res.json({ success: true, message: 'Logged in', data: user });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error during login' });
  }
});

/* ─── SPA fallback ─── */
app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, '..', 'index.html'));
});

/* ════════════════════════════════════════════
   BOOT — init DB then start listening
   ════════════════════════════════════════════ */
(async () => {
  try {
    console.log('⏳  Initialising database...');
    db = await getDb();
    console.log('✅  Database ready.');

    app.listen(PORT, () => {
      console.log(`\n🔥  QuickBite is live → http://localhost:${PORT}`);
      console.log(`\n📋  API routes:`);
      console.log(`    GET  /api/foods`);
      console.log(`    GET  /api/foods/:id`);
      console.log(`    POST /api/orders`);
      console.log(`    GET  /api/orders`);
      console.log(`    GET  /api/orders/:order_id`);
      console.log(`    PATCH /api/orders/:order_id/status`);
      console.log(`    GET  /api/reviews`);
      console.log(`    POST /api/reviews`);
      console.log(`    GET  /api/stats\n`);
    });
  } catch (err) {
    console.error('❌  Failed to start server:', err);
    process.exit(1);
  }
})();
