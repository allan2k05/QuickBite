/**
 * QuickBite — db.js
 * SQLite via sql.js (pure JS — no C++ build tools needed)
 * Data is persisted to quickbite.db using Node fs
 */

const fs   = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'quickbite.db');

// Lazy-load sql.js (async WASM init)
let _db = null;

async function getDb() {
  if (_db) return _db;

  const initSqlJs = require('sql.js');
  const SQL = await initSqlJs();

  // Load existing DB file if it exists
  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    _db = new SQL.Database(fileBuffer);
  } else {
    _db = new SQL.Database();
  }

  // Persist helper — write DB to file after every mutating operation
  _db.persist = () => {
    const data = _db.export();
    fs.writeFileSync(DB_PATH, Buffer.from(data));
  };

  // Convenience: run and persist
  _db.runAndSave = (sql, params) => {
    _db.run(sql, params);
    _db.persist();
  };

  // Convenience: exec multi-statement
  _db.execAndSave = (sql) => {
    _db.exec(sql);
    _db.persist();
  };

  // Query helpers (mimic better-sqlite3 API)
  _db.prepare2 = (sql) => {
    const stmt = _db.prepare(sql);
    return {
      get: (...params) => {
        stmt.bind(params);
        if (stmt.step()) {
          const row = stmt.getAsObject();
          stmt.free();
          return row;
        }
        stmt.free();
        return null;
      },
      all: (...params) => {
        const rows = [];
        stmt.bind(params);
        while (stmt.step()) rows.push(stmt.getAsObject());
        stmt.free();
        return rows;
      },
      run: (...params) => {
        stmt.bind(params);
        stmt.step();
        stmt.free();
        _db.persist();
      },
      free: () => stmt.free(),
    };
  };

  await createSchema();
  await seedData();

  return _db;
}

/* ════════════════════════════════
   SCHEMA
   ════════════════════════════════ */
async function createSchema() {
  _db.exec(`
    CREATE TABLE IF NOT EXISTS foods (
      id            INTEGER PRIMARY KEY,
      name          TEXT    NOT NULL,
      category      TEXT    NOT NULL,
      price         REAL    NOT NULL,
      rating        REAL    DEFAULT 4.5,
      rating_count  INTEGER DEFAULT 0,
      description   TEXT,
      veg           INTEGER DEFAULT 1,
      image_url     TEXT
    );

    CREATE TABLE IF NOT EXISTS orders (
      id             INTEGER  PRIMARY KEY AUTOINCREMENT,
      order_id       TEXT     UNIQUE NOT NULL,
      customer_name  TEXT     NOT NULL,
      phone          TEXT     NOT NULL,
      address        TEXT     NOT NULL,
      payment_method TEXT     DEFAULT 'cod',
      subtotal       REAL     NOT NULL,
      delivery_fee   REAL     DEFAULT 40,
      tax            REAL     NOT NULL,
      total          REAL     NOT NULL,
      status         TEXT     DEFAULT 'confirmed',
      created_at     DATETIME DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id    TEXT    NOT NULL,
      food_id     INTEGER NOT NULL,
      food_name   TEXT    NOT NULL,
      quantity    INTEGER NOT NULL,
      unit_price  REAL    NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id            INTEGER  PRIMARY KEY AUTOINCREMENT,
      reviewer_name TEXT     NOT NULL,
      rating        INTEGER  NOT NULL,
      comment       TEXT     NOT NULL,
      created_at    DATETIME DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id            INTEGER  PRIMARY KEY AUTOINCREMENT,
      name          TEXT     NOT NULL,
      email         TEXT     UNIQUE NOT NULL,
      password      TEXT     NOT NULL,
      created_at    DATETIME DEFAULT (datetime('now'))
    );
  `);
  _db.persist();
}

/* ════════════════════════════════
   SEED DATA
   ════════════════════════════════ */
async function seedData() {
  const foodCount = _db.exec("SELECT COUNT(*) as cnt FROM foods");
  const count = foodCount[0]?.values[0]?.[0] || 0;

  if (count === 0) {
    console.log('🌱 Seeding foods...');
    const foods = [
      // STARTERS
      [1,  "Paneer Tikka",      "starters",  220, 4.8, 234, "Marinated cottage cheese cubes grilled to perfection with bell peppers and onions, served with mint chutney.", 1, "https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?w=500&q=80"],
      [2,  "Chicken Wings",     "starters",  280, 4.7, 189, "Crispy spiced chicken wings tossed in our signature hot sauce. A crowd favourite!", 0, "https://images.unsplash.com/photo-1567620832903-9fc6debc209f?w=500&q=80"],
      [3,  "Veg Spring Rolls",  "starters",  160, 4.5, 120, "Crispy golden rolls stuffed with seasoned vegetables, served with sweet chili dipping sauce.", 1, "https://images.unsplash.com/photo-1563245372-f21724e3856d?w=500&q=80"],
      [4,  "Fish Fingers",      "starters",  260, 4.6, 98,  "Golden battered fish strips fried till crunchy. Served with tartar sauce and lemon wedge.", 0, "https://images.unsplash.com/photo-1580822184713-fc5400e7fe10?w=500&q=80"],
      [5,  "Onion Rings",       "starters",  130, 4.4, 76,  "Thick-cut golden onion rings with a crispy beer batter, perfect as a starter or side.", 1, "https://images.unsplash.com/photo-1586190848861-99aa4a171e90?w=500&q=80"],
      [6,  "Garlic Bread",      "starters",  120, 4.6, 165, "Toasted baguette slices loaded with herb butter and garlic, topped with melted cheese.", 1, "https://images.unsplash.com/photo-1573140247632-f8fd74997d5c?w=500&q=80"],
      // MAIN COURSE
      [7,  "Butter Chicken",         "main", 340, 4.9, 412, "Tender chicken in a rich, creamy tomato-based sauce. Our all-time bestseller. Pairs best with naan.", 0, "https://images.unsplash.com/photo-1588166524941-3bf61a9c41db?w=500&q=80"],
      [8,  "Paneer Butter Masala",   "main", 290, 4.8, 305, "Soft cottage cheese cubes simmered in a silky tomato-cashew gravy. A vegetarian classic.", 1, "https://images.unsplash.com/photo-1565557623262-b51c2513a641?w=500&q=80"],
      [9,  "Dal Makhani",            "main", 220, 4.7, 278, "Slow-cooked black lentils with butter and cream. Simmered overnight for maximum flavour.", 1, "https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=500&q=80"],
      [10, "Mutton Rogan Josh",      "main", 420, 4.8, 198, "Aromatic Kashmiri slow-cooked mutton curry with whole spices and a deep red gravy.", 0, "https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=500&q=80"],
      [11, "Palak Paneer",           "main", 260, 4.6, 231, "Fresh spinach puree cooked with cottage cheese and aromatic spices. Healthy and hearty.", 1, "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=500&q=80"],
      [12, "Prawn Masala",           "main", 480, 4.7, 143, "Juicy prawns in a bold, spiced coastal masala. A seafood lover's dream dish.", 0, "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=500&q=80"],
      // BIRYANI
      [13, "Chicken Biryani", "biryani", 320, 4.9, 521, "Fragrant basmati rice layered with tender chicken, saffron, and fried onions. A royal feast.", 0, "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=500&q=80"],
      [14, "Mutton Biryani",  "biryani", 420, 4.8, 389, "Slow-cooked mutton pieces nestled in aromatic saffron rice with caramelized onions.", 0, "https://images.unsplash.com/photo-1589302168068-964664d93dc0?w=500&q=80"],
      [15, "Veg Biryani",     "biryani", 240, 4.5, 267, "Garden-fresh vegetables and whole spices cooked in long-grain basmati rice. Light and fragrant.", 1, "https://images.unsplash.com/photo-1619781570033-cb60f3c5e2e2?w=500&q=80"],
      [16, "Prawn Biryani",   "biryani", 460, 4.7, 187, "Juicy prawns cooked with coastal spices and fragrant basmati rice. A seaside special.", 0, "https://images.unsplash.com/photo-1516100882582-96c3a05fe590?w=500&q=80"],
      [17, "Egg Biryani",     "biryani", 200, 4.5, 145, "Boiled eggs in a spiced tomato masala, layered with fragrant long-grain basmati rice.", 0, "https://images.unsplash.com/photo-1524114664604-cd8d9ecde7e4?w=500&q=80"],
      // DESSERTS
      [18, "Gulab Jamun",       "desserts", 120, 4.9, 332, "Soft milk-solid dumplings soaked in rose-flavoured sugar syrup. A classic Indian sweet.", 1, "https://images.unsplash.com/photo-1601050690597-df0568f70950?w=500&q=80"],
      [19, "Chocolate Brownie", "desserts", 180, 4.8, 289, "Warm, fudgy dark chocolate brownie with a scoop of vanilla ice cream and chocolate drizzle.", 1, "https://images.unsplash.com/photo-1564355808539-22fda35bed7e?w=500&q=80"],
      [20, "Mango Kulfi",       "desserts", 140, 4.7, 198, "Traditional Indian ice cream with fresh Alphonso mango, pistachio, and cardamom flavours.", 1, "https://images.unsplash.com/photo-1488477181946-6428a0291777?w=500&q=80"],
      [21, "Rasgulla",          "desserts", 110, 4.6, 154, "Spongy white cottage cheese balls soaked in chilled, lightly sweetened rosewater syrup.", 1, "https://images.unsplash.com/photo-1606313564200-e75d5e30476c?w=500&q=80"],
      // BEVERAGES
      [22, "Mango Lassi",      "beverages", 110, 4.8, 278, "Thick, creamy yoghurt blended with sweet Alphonso mango pulp and a hint of cardamom.", 1, "https://images.unsplash.com/photo-1586190848861-99aa4a171e90?w=500&q=80"],
      [23, "Cold Coffee",      "beverages", 130, 4.7, 321, "Chilled blended coffee with milk, sugar, and ice cream. Served with chocolate shavings.", 1, "https://images.unsplash.com/photo-1461023058943-07fcbe16d735?w=500&q=80"],
      [24, "Fresh Lime Soda",  "beverages", 80,  4.5, 187, "Refreshing mix of fresh lime juice, soda water, rock salt, and mint. Choose sweet or salted.", 1, "https://images.unsplash.com/photo-1568909344668-6f14a07b56a0?w=500&q=80"],
      [25, "Masala Chai",      "beverages", 70,  4.6, 234, "Aromatic Indian tea brewed with ginger, cardamom, cloves, and cinnamon. Served piping hot.", 1, "https://images.unsplash.com/photo-1571934811356-5cc061b6821f?w=500&q=80"],
      [26, "Watermelon Juice", "beverages", 90,  4.4, 112, "Freshly pressed watermelon juice, naturally sweet and chilled. A summer favourite.", 1, "https://images.unsplash.com/photo-1600271886742-f049cd451bba?w=500&q=80"],
      // COMBOS
      [27, "Family Feast Combo", "combos", 1199, 4.9, 98,  "2 Butter Chicken + 2 Dal Makhani + 4 Naan + 1 Raita + 4 Gulab Jamun. Perfect for 4 people!", 0, "https://images.unsplash.com/photo-1630851840628-de35f2d9cf81?w=500&q=80"],
      [28, "Date Night Combo",   "combos", 699,  4.8, 67,  "1 Chicken Biryani + 1 Paneer Tikka + 2 Mocktails + 2 Desserts. A romantic meal for two!", 0, "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?w=500&q=80"],
      [29, "Budget Meal Combo",  "combos", 299,  4.6, 145, "1 Veg Biryani + 1 Dal Makhani + 2 Rotis + 1 Lassi. A complete, wallet-friendly meal.", 1, "https://images.unsplash.com/photo-1546549032-9571cd6b27df?w=500&q=80"],
      [30, "Party Pack",         "combos", 1999, 4.9, 43,  "Mutton Biryani (serves 6) + Paneer Tikka + Chicken Wings + 4 Beverages + 6 Desserts.", 0, "https://images.unsplash.com/photo-1555244162-803834f70033?w=500&q=80"],
    ];

    for (const f of foods) {
      _db.run(
        `INSERT OR IGNORE INTO foods (id,name,category,price,rating,rating_count,description,veg,image_url)
         VALUES (?,?,?,?,?,?,?,?,?)`,
        f
      );
    }

    // Seed reviews
    const sampleReviews = [
      ["Arjun M.",  5, "QuickBite is my go-to food app! The Butter Chicken was absolutely divine. Delivery was super fast. 10/10!"],
      ["Sneha R.",  5, "Ordered the Family Feast Combo for four people — everyone was impressed. Great value and food was piping hot!"],
      ["Karthik V.",4, "The Chicken Biryani is legendary. Best I've had in Chennai! The UI is also very clean and easy to use."],
      ["Priya N.",  5, "No registration needed? AMAZING. Ordered in under 2 minutes. The Mango Lassi is out of this world fresh!"],
      ["Rahul S.",  4, "Great variety. The combo packs are brilliant value. Would love live tracking in the future, overall very happy!"],
      ["Divya K.",  5, "The Gulab Jamun and Chocolate Brownie combo — I'm in heaven. Fast delivery and neat packaging!"],
    ];
    for (const r of sampleReviews) {
      _db.run(`INSERT INTO reviews (reviewer_name, rating, comment) VALUES (?,?,?)`, r);
    }

    _db.persist();
    console.log(`✅ Seeded ${foods.length} foods and ${sampleReviews.length} reviews.`);
  }
}

module.exports = { getDb };
