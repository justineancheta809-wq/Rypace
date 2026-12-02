// Run Your Own Pace - Node.js server
// Uses ONLY Node's built-in modules (http, fs, crypto): no npm install, no MongoDB.
// Data is saved in data.json (created automatically).
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const DB_FILE = path.join(__dirname, 'data.json');
const WEB_DIR = path.join(__dirname, 'html');
const CATS = ['shoes', 'apparel', 'watches', 'gear', 'raceprep'];
const STATUS = ['Placed', 'Packed', 'Shipped', 'Delivered', 'Cancelled'];
const config = require('./config');   // MongoDB address (edit config.js if needed)

/* ---------- sample products (copied into data.json the first time) ---------- */
const sp = a => a.map(([label, value]) => ({ label, value }));
const shoe = (slug, name, price, priceText, note, meta, image, colors, desc, specs) =>
  ({ slug, cat: 'shoes', terrain: 'road', name, price, priceText, note, meta, image, colors, desc, specs: sp(specs) });
const dark = '--body:#111;--stripe:#fff;--sole:#151515;--sole2:#0a0a0a';

const products = [
  shoe('adios', 'adidas Adizero Adios Pro 4', 10400, '₱10,400 – ₱13,000', '', 'Road · 5K–Marathon<br>Racing · carbon-infused', 'adios-pro-4.png',
    '--body:#F4F6EF;--stripe:#1a1a1a;--sole:#EDEBDD;--sole2:#EDEBDD',
    'The adidas Adizero Adios Pro 4 is an elite carbon-infused racing shoe designed for fast road races ranging from 5K to the full marathon. It is available locally through retailers like Runnr starting around ₱10,400 to ₱13,000 depending on sales',
    [['Weight', '210 g'], ['Drop', '8 mm'], ['Stack height', '32 mm'], ['Best for', 'Road · 5K-21K']]),
  shoe('evo', 'adidas Adizero Evo SL', 8500, '', 'Sale from ₱6,800', 'Road · Daily / Racing<br>LightstrikePro midsole', 'evo-sl.png', dark,
    'Inspired by the record-breaking Adizero EVO 1, the Evo SL is a lightweight LightstrikePro shoe for racing or training. Listed at ₱8,500, with Runnr sale prices from ₱6,800.',
    [['Midsole', 'LightstrikePro'], ['Outsole', 'Rubber'], ['Upper', 'Textile'], ['Best for', 'Road · Daily']]),
  shoe('sl', 'adidas Adizero SL', 0, 'Check Runnr', '', 'Road · Daily training<br>Best Buy pick', 'adizero-sl.png', dark,
    'The adidas Adizero SL is a light road trainer and our best buy. Check Runnr for the current price.',
    [['Brand', 'adidas'], ['Type', 'Road'], ['Best for', 'Daily training'], ['Sold at', 'Runnr']]),
  shoe('boston', 'adidas Adizero Boston 13', 8500, '', 'Sale from ₱5,950', 'Road · Tempo / Training<br>Drop 6 mm · 36/30 mm stack', 'boston-13.png',
    '--body:#C9D84A;--stripe:#111;--sole:#fff;--sole2:#222',
    'The Adizero Boston 13 is adidas’ fast training shoe, with more LightstrikePro foam than the Boston 12 and ENERGYRODS 2.0. Listed at ₱8,500, with some colors on sale from ₱5,950.',
    [['Drop', '6 mm'], ['Stack height', '36 / 30 mm'], ['Midsole', 'Lightstrike Pro'], ['Best for', 'Road · Tempo']]),
  shoe('eqt', 'adidas Adizero Boston 13 EQT', 10500, '', '', 'Road · Tempo / Training<br>Drop 6 mm · ENERGYRODS', 'boston-13-eqt.png',
    '--body:#E8F0F0;--stripe:#2A8C8C;--sole:#fff;--sole2:#ddd',
    'The Adizero Boston 13 EQT is a version of the Boston 13 for training and race prep, with Lightstrike Pro cushioning and ENERGYRODS. Listed at ₱10,500.',
    [['Drop', '6 mm'], ['Stack height', '36 / 30 mm'], ['Midsole', 'Lightstrike Pro'], ['Best for', 'Road · Tempo']]),
  shoe('falcon', 'adidas Runfalcon 5', 0, 'Check Runnr', '', 'Road · Everyday running', 'runfalcon-5.png',
    '--body:#111;--stripe:#E8EEF5;--sole:#fff;--sole2:#fff',
    'The adidas Runfalcon 5 is an everyday road running shoe. Check Runnr for the current price.',
    [['Brand', 'adidas'], ['Type', 'Road'], ['Best for', 'Everyday running'], ['Sold at', 'Runnr']])
];

const other = {
  apparel: [['Running singlet', '🎽'], ['Running shorts', '🩳'], ['Compression socks', '🧦']],
  watches: [['Garmin Forerunner 165', '⌚'], ['Garmin Forerunner 265', '⌚'], ['Coros Pace 3', '⌚']],
  gear: [['Hydration vest', '🎒'], ['Running belt', '🏃'], ['Running cap', '🧢']],
  raceprep: [['Energy gels', '🥤'], ['Race bib belt', '🎽'], ['Anti-chafe balm', '🧴']]
};
Object.keys(other).forEach(cat => other[cat].forEach(([name, emoji], k) => products.push({
  slug: cat + (k + 1), cat, name, emoji, price: 0, priceText: 'Price coming soon', meta: '',
  desc: name + ' for runners. Details and price coming soon.',
  specs: sp([['Category', cat === 'raceprep' ? 'Race prep' : cat], ['Status', 'Coming soon'], ['Price', 'TBA'], ['Sold at', 'Runnr']])
})));



let db = { users: [], sessions: [], products: [], orders: [], carts: [] };
let mongo = null;                                    // set when MongoDB is connected
const COLLECTIONS = { users: 'id', sessions: 'token', products: 'slug', orders: 'id', carts: 'userId' };   // collection -> its unique field
const now = () => new Date().toISOString();
const saveFile = () => fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
function loadFile() {
  try { if (fs.existsSync(DB_FILE)) db = { ...db, ...JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) }; }
  catch (e) { console.error('data.json is damaged - starting fresh'); }
}
async function connectMongo() {
  let MongoClient;
  try { ({ MongoClient } = require('mongodb')); }
  catch (e) { console.log('! The "mongodb" package is not installed. Run:  npm.cmd install   (using data.json for now)'); return null; }
  const client = new MongoClient(process.env.MONGO_URI || config.MONGO_URI, { serverSelectionTimeoutMS: 4000 });
  try { await client.connect(); }
  catch (e) {
    console.log('! Cannot connect to MongoDB: ' + e.message + '\n  Is MongoDB running? (using data.json for now)');
    try { await client.close(); } catch (x) { /* ignore */ }
    return null;
  }
  console.log('OK Connected to MongoDB - database "' + config.DB_NAME + '" (open it in MongoDB Compass)');
  return client.db(config.DB_NAME);
}
async function loadMongo() {
  for (const name of Object.keys(COLLECTIONS)) {
    const docs = await mongo.collection(name).find({}).toArray();
    db[name] = docs.map(({ _id, ...rest }) => rest);
  }
  db.orders.sort((a, b) => String(b.date).localeCompare(String(a.date)));      // newest first
}
async function syncMongo() {                          // write the current data to the MongoDB collections
  for (const [name, key] of Object.entries(COLLECTIONS)) {
    const col = mongo.collection(name), arr = db[name];
    if (arr.length) await col.bulkWrite(arr.map(d => ({ replaceOne: { filter: { _id: d[key] }, replacement: { ...d, _id: d[key] }, upsert: true } })));
    await col.deleteMany({ _id: { $nin: arr.map(d => d[key]) } });
  }
}
let writing = Promise.resolve();
function saveDb() {
  if (!mongo) return saveFile();
  writing = writing.then(syncMongo).catch(e => console.error('MongoDB save failed: ' + e.message));
  return writing;
}
const hashPassword = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString('hex');
function addUser(name, email, password, role) {
  const salt = crypto.randomBytes(16).toString('hex');
  const u = { id: crypto.randomBytes(8).toString('hex'), name, email, role, salt, passwordHash: hashPassword(password, salt), createdAt: now() };
  db.users.push(u);
  return u;
}
const publicUser = u => ({ id: u.id, name: u.name, email: u.email, role: u.role, createdAt: u.createdAt });
function seed() {
  if (!db.products.length) db.products = products.map(p => ({ ...p, createdAt: now() }));
  if (!db.users.length) {
    addUser('Admin', 'admin@runyourownpace.com', 'admin123', 'admin');
    addUser('Juan Dela Cruz', 'juan@example.com', 'juan1234', 'user');
  }
  saveDb();
}

/* ---------- tiny router ---------- */
class HttpError extends Error {
  constructor(status, message, errors) { super(message); this.status = status; this.errors = errors; }
}
const routes = [];
function route(method, pattern, handler, access) {   // access: 'public' | 'user' | 'admin'
  const keys = [];
  const rx = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
  routes.push({ method, rx, keys, handler, access: access || 'public' });
}
function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS' });
  res.end(JSON.stringify(body, null, 2));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', c => { raw += c; if (raw.length > 1e6) req.destroy(); });
    req.on('end', () => {
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch (e) { reject(new HttpError(400, 'Invalid JSON in request body.')); }
    });
  });
}
function currentUser(req) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  const s = token && db.sessions.find(x => x.token === token);
  return s ? db.users.find(u => u.id === s.userId) || null : null;
}
async function handleApi(req, res, url) {
  await dbReady;                                      // wait until the database is loaded
  const r = routes.map(x => ({ x, m: url.pathname.match(x.rx) })).find(o => o.m && o.x.method === req.method);
  if (!r) throw new HttpError(404, 'Route not found.');
  const params = {};
  r.x.keys.forEach((k, i) => params[k] = decodeURIComponent(r.m[i + 1]));
  const user = currentUser(req);
  if (r.x.access !== 'public' && !user) throw new HttpError(401, 'Please log in.');
  if (r.x.access === 'admin' && user.role !== 'admin') throw new HttpError(403, 'Admin only.');
  const body = ['POST', 'PUT'].includes(req.method) ? await readBody(req) : {};
  const out = await r.x.handler({ body, params, query: url.searchParams, user });
  if (out.save) await saveDb();
  send(res, out.status, out.body);
}

/* ---------- AUTH ---------- */
function validateAuth(b, isRegister) {
  const errors = {};
  if (isRegister && (!b.name || String(b.name).trim().length < 2)) errors.name = 'Enter your name (at least 2 characters).';
  if (!/^\S+@\S+\.\S+$/.test(String(b.email || '').trim())) errors.email = 'Enter a valid email address.';
  if (!b.password || String(b.password).length < 6) errors.password = 'Password must be at least 6 characters.';
  if (isRegister && b.confirm !== undefined && b.confirm !== b.password) errors.confirm = 'Passwords do not match.';
  return errors;
}
route('POST', '/api/auth/register', ({ body }) => {
  const errors = validateAuth(body, true);
  if (Object.keys(errors).length) throw new HttpError(400, 'Validation failed.', errors);
  const email = body.email.trim().toLowerCase();
  if (db.users.some(u => u.email === email)) throw new HttpError(409, 'An account with this email already exists.', { email: 'Email already used.' });
  const user = addUser(body.name.trim(), email, body.password, 'user');
  const token = crypto.randomBytes(24).toString('hex');
  db.sessions.push({ token, userId: user.id });
  return { status: 201, body: { token, user: publicUser(user) }, save: true };
});
route('POST', '/api/auth/login', ({ body }) => {
  const user = db.users.find(u => u.email === String(body.email || '').trim().toLowerCase());
  if (!user || hashPassword(String(body.password || ''), user.salt) !== user.passwordHash) throw new HttpError(401, 'Incorrect email or password.');
  const token = crypto.randomBytes(24).toString('hex');
  db.sessions.push({ token, userId: user.id });
  return { status: 200, body: { token, user: publicUser(user) }, save: true };
});
route('GET', '/api/auth/me', ({ user }) => ({ status: 200, body: publicUser(user) }), 'user');

/* ---------- USERS (CRUD) ---------- */
const ROLES = ['user', 'admin'];
function findUser(id, me) {                          // admin can reach anyone, a customer only their own account
  const u = db.users.find(x => x.id === id);
  if (!u) throw new HttpError(404, 'User not found.');
  if (me.role !== 'admin' && me.id !== u.id) throw new HttpError(403, 'You can only manage your own account.');
  return u;
}
route('GET', '/api/users', ({ query }) => {          // READ all (admin)  ?q= searches name/email, ?role=
  const q = (query.get('q') || '').toLowerCase(), role = query.get('role');
  const list = db.users.filter(u => (!role || u.role === role) && (!q || u.name.toLowerCase().includes(q) || u.email.includes(q)));
  return { status: 200, body: { count: list.length, users: list.map(publicUser) } };
}, 'admin');
route('GET', '/api/users/:id', ({ params, user }) => ({ status: 200, body: publicUser(findUser(params.id, user)) }), 'user');   // READ one
route('POST', '/api/users', ({ body }) => {          // CREATE (admin can also choose the role)
  const errors = validateAuth(body, true);
  const role = body.role || 'user';
  if (!ROLES.includes(role)) errors.role = 'Role must be one of: ' + ROLES.join(', ') + '.';
  if (Object.keys(errors).length) throw new HttpError(400, 'Validation failed.', errors);
  const email = body.email.trim().toLowerCase();
  if (db.users.some(u => u.email === email)) throw new HttpError(409, 'An account with this email already exists.', { email: 'Email already used.' });
  return { status: 201, body: publicUser(addUser(body.name.trim(), email, body.password, role)), save: true };
}, 'admin');
route('PUT', '/api/users/:id', ({ params, body, user }) => {   // UPDATE name / email / password (role: admin only)
  const u = findUser(params.id, user);
  const errors = {};
  if (body.name !== undefined && String(body.name).trim().length < 2) errors.name = 'Enter a name (at least 2 characters).';
  if (body.email !== undefined && !/^\S+@\S+\.\S+$/.test(String(body.email).trim())) errors.email = 'Enter a valid email address.';
  if (body.password !== undefined && String(body.password).length < 6) errors.password = 'Password must be at least 6 characters.';
  if (body.role !== undefined) {
    if (user.role !== 'admin') throw new HttpError(403, 'Only an admin can change roles.');
    if (!ROLES.includes(body.role)) errors.role = 'Role must be one of: ' + ROLES.join(', ') + '.';
    else if (u.role === 'admin' && body.role !== 'admin' && db.users.filter(x => x.role === 'admin').length < 2) errors.role = 'There must be at least one admin.';
  }
  if (Object.keys(errors).length) throw new HttpError(400, 'Validation failed.', errors);
  if (body.email !== undefined) {
    const email = String(body.email).trim().toLowerCase();
    if (db.users.some(x => x.email === email && x.id !== u.id)) throw new HttpError(409, 'An account with this email already exists.', { email: 'Email already used.' });
    u.email = email;
  }
  if (body.name !== undefined) u.name = String(body.name).trim();
  if (body.role !== undefined) u.role = body.role;
  if (body.password !== undefined) { u.salt = crypto.randomBytes(16).toString('hex'); u.passwordHash = hashPassword(String(body.password), u.salt); }
  u.updatedAt = now();
  return { status: 200, body: publicUser(u), save: true };
}, 'user');
route('DELETE', '/api/users/:id', ({ params, user }) => {      // DELETE (admin: anyone, customer: own account)
  const u = findUser(params.id, user);
  if (u.role === 'admin' && db.users.filter(x => x.role === 'admin').length < 2) throw new HttpError(400, 'You cannot delete the last admin.');
  db.users.splice(db.users.indexOf(u), 1);
  db.sessions = db.sessions.filter(s => s.userId !== u.id);   // logged out everywhere
  db.carts = db.carts.filter(c => c.userId !== u.id);
  return { status: 200, body: { message: 'User deleted.' }, save: true };
}, 'user');

/* ---------- PRODUCTS (CRUD) ---------- */
route('GET', '/api/products', ({ query }) => {
  const cat = query.get('category') || query.get('cat') || 'all';
  const q = (query.get('q') || '').toLowerCase();
  let list = db.products.filter(p => (cat === 'all' || (cat === 'sale' ? Boolean(p.note) : p.cat === cat)) && (!q || p.name.toLowerCase().includes(q)));
  const sort = query.get('sort');
  if (sort === 'low') list = [...list].sort((a, b) => a.price - b.price);
  if (sort === 'high') list = [...list].sort((a, b) => b.price - a.price);
  return { status: 200, body: { count: list.length, products: list } };
});
route('GET', '/api/products/:slug', ({ params }) => {
  const p = db.products.find(x => x.slug === params.slug);
  if (!p) throw new HttpError(404, 'Product not found.');
  return { status: 200, body: p };
});
route('POST', '/api/products', ({ body }) => {
  if (!body.slug || !body.name || !CATS.includes(body.cat)) throw new HttpError(400, 'Validation failed.', { product: 'slug, name and cat (' + CATS.join(', ') + ') are required.' });
  if (db.products.some(x => x.slug === body.slug)) throw new HttpError(409, 'That slug already exists.');
  const p = { specs: [], ...body, price: Number(body.price) || 0, createdAt: now() };
  db.products.push(p);
  return { status: 201, body: p, save: true };
}, 'admin');
route('PUT', '/api/products/:slug', ({ params, body }) => {
  const p = db.products.find(x => x.slug === params.slug);
  if (!p) throw new HttpError(404, 'Product not found.');
  Object.assign(p, body, { slug: p.slug, updatedAt: now() });
  p.price = Number(p.price) || 0;
  return { status: 200, body: p, save: true };
}, 'admin');
route('DELETE', '/api/products/:slug', ({ params }) => {
  const i = db.products.findIndex(x => x.slug === params.slug);
  if (i < 0) throw new HttpError(404, 'Product not found.');
  db.products.splice(i, 1);
  return { status: 200, body: { message: 'Product deleted.' }, save: true };
}, 'admin');

/* ---------- PRODUCT PICTURES: match the files in html/images to the products ---------- */
const IMG_EXT = /(\.(png|jpe?g|webp|jfif|gif|avif))+$/i;
const normName = x => String(x || '').toLowerCase().replace(IMG_EXT, '').replace(/adidas|adizero/g, '').replace(/[^a-z0-9]/g, '');
route('GET', '/api/images', () => {
  const dir = path.join(WEB_DIR, 'images');
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => IMG_EXT.test(f)) : [];
  const matches = {};
  db.products.forEach(p => {
    const want = [p.image, p.name, p.slug].map(normName).filter(Boolean);
    matches[p.slug] = files.find(f => want.includes(normName(f))) || null;
  });
  return { status: 200, body: { folder: dir, files, matches } };
});

/* ---------- CART (saved per logged-in user in the "carts" collection) ---------- */
route('GET', '/api/cart', ({ user }) => {
  const c = db.carts.find(x => x.userId === user.id);
  return { status: 200, body: { items: c ? c.items : [] } };
}, 'user');
route('PUT', '/api/cart', ({ body, user }) => {      // replaces the whole cart: { items: [{ slug, qty }] }
  if (!Array.isArray(body.items)) throw new HttpError(400, 'Validation failed.', { items: 'items must be an array.' });
  const items = [];
  body.items.forEach(it => {
    const slug = it.slug || it.productId, qty = parseInt(it.qty, 10);
    if (!db.products.some(p => p.slug === slug) || !(qty > 0)) return;      // ignore unknown products / bad quantities
    const line = items.find(l => l.slug === slug);
    if (line) line.qty += qty; else items.push({ slug, qty });
  });
  const i = db.carts.findIndex(x => x.userId === user.id);
  const cart = { userId: user.id, items, updatedAt: now() };
  if (i < 0) db.carts.push(cart); else db.carts[i] = cart;
  return { status: 200, body: { items }, save: true };
}, 'user');
route('DELETE', '/api/cart', ({ user }) => {
  db.carts = db.carts.filter(x => x.userId !== user.id);
  return { status: 200, body: { message: 'Cart cleared.' }, save: true };
}, 'user');

/* ---------- ORDERS ---------- */
route('POST', '/api/orders', ({ body, user }) => {
  const d = body.delivery || {};
  const errors = {};
  if (!Array.isArray(body.items) || !body.items.length) errors.items = 'Your bag is empty.';
  ['fullName', 'mobile', 'address', 'city', 'zip'].forEach(k => { if (!String(d[k] || '').trim()) errors['delivery.' + k] = 'Required.'; });
  if (Object.keys(errors).length) throw new HttpError(400, 'Validation failed.', errors);
  const lines = body.items.map(it => {                 // prices always come from the server
    const p = db.products.find(x => x.slug === (it.slug || it.productId));
    const qty = parseInt(it.qty, 10);
    if (!p || !(qty > 0)) throw new HttpError(400, 'Invalid item in your bag.');
    if (!p.price) throw new HttpError(400, p.name + ' cannot be ordered yet (no price).');
    return { slug: p.slug, name: p.name, price: p.price, qty };
  });
  const subtotal = lines.reduce((s, l) => s + l.price * l.qty, 0);
  const discount = String(body.promo || '').toUpperCase() === 'RUN10' ? Math.round(subtotal * 0.1) : 0;
  const order = {
    id: crypto.randomBytes(6).toString('hex'), orderNo: 'RY-' + crypto.randomInt(10000, 100000),
    userId: user ? user.id : null, date: now(), items: lines, delivery: d,
    subtotal, discount, total: subtotal - discount, status: 'Placed'
  };
  db.orders.unshift(order);
  if (user) db.carts = db.carts.filter(c => c.userId !== user.id);      // the order is placed, so the saved cart is emptied
  return { status: 201, body: order, save: true };
});
route('GET', '/api/orders/mine', ({ user }) => ({ status: 200, body: db.orders.filter(o => o.userId === user.id) }), 'user');
route('GET', '/api/orders', () => ({ status: 200, body: db.orders }), 'admin');
function findOrder(id, user) {
  const o = db.orders.find(x => x.id === id);
  if (!o) throw new HttpError(404, 'Order not found.');
  if (o.userId && o.userId !== user.id && user.role !== 'admin') throw new HttpError(403, 'Not your order.');
  return o;
}
route('GET', '/api/orders/:id', ({ params, user }) => ({ status: 200, body: findOrder(params.id, user) }), 'user');
route('PUT', '/api/orders/:id/status', ({ params, body, user }) => {
  const o = findOrder(params.id, user);
  if (!STATUS.includes(body.status)) throw new HttpError(400, 'Status must be one of: ' + STATUS.join(', ') + '.');
  o.status = body.status;
  return { status: 200, body: o, save: true };
}, 'admin');
route('DELETE', '/api/orders/:id', ({ params, user }) => {   // customers can cancel only while "Placed"
  const o = findOrder(params.id, user);
  if (o.status !== 'Placed' && user.role !== 'admin') throw new HttpError(400, 'Only orders that are still Placed can be cancelled.');
  db.orders.splice(db.orders.indexOf(o), 1);
  return { status: 200, body: { message: 'Order cancelled and removed.' }, save: true };
}, 'user');

/* ---------- website files (html folder) ---------- */
const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
function serveStatic(req, res, url) {
  const file = path.join(WEB_DIR, url.pathname === '/' ? 'index.html' : url.pathname === '/admin' ? 'admin.html' : decodeURIComponent(url.pathname));
  if (!file.startsWith(WEB_DIR) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('Not found'); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}

async function initDb() {
  mongo = await connectMongo();
  if (mongo) {
    await loadMongo();
    const empty = Object.keys(COLLECTIONS).every(n => !db[n].length);
    if (empty && fs.existsSync(DB_FILE)) { loadFile(); console.log('OK Old data.json data was copied into MongoDB'); }
  } else loadFile();
  seed();                                             // adds sample products + test accounts if the database is empty
  await saveDb();
}

/* ---------- start ---------- */
process.on('uncaughtException', e => {   // friendly message if the port is busy
  console.error(e.code === 'EADDRINUSE'
    ? 'Port ' + PORT + ' is already in use. Close the other terminal that is running the server (Ctrl + C), then try again.'
    : e);
  process.exit(1);
});
const dbReady = initDb();
dbReady.catch(e => { console.error('Database error: ' + e.message); process.exit(1); });
http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (req.method === 'OPTIONS') return send(res, 204, {});
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    serveStatic(req, res, url);
  } catch (e) {
    send(res, e.status || 500, { error: e.status ? e.message : 'Server error.', ...(e.errors ? { errors: e.errors } : {}) });
  }
}).listen(PORT, () => console.log('Run Your Own Pace running at http://localhost:' + PORT));
