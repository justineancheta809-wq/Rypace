/* Run Your Own Pace – front end (talks to the Node/Express API) */
var views = ['home', 'list', 'product', 'checkout', 'done'];
var CATS = { shoes: 'TOP RUNNING SHOES', apparel: 'RUNNING APPAREL', watches: 'RUNNING WATCHES', gear: 'RUNNING GEAR', raceprep: 'RACE PREP' };
function load(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }
var ITEMS = {}, cart = load('rc', []), user = load('ru', null), token = localStorage.getItem('rt') || '';
var terr = '', cur = null, lastOrder = null, promo = '', mode = 'login';
function $(id) { return document.getElementById(id); }
function peso(n) { return '₱' + n.toLocaleString('en-US'); }
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

/* ---------- API ---------- */
function api(path, opt) {
  opt = opt || {};
  opt.headers = { 'Content-Type': 'application/json' };
  if (token) opt.headers.Authorization = 'Bearer ' + token;
  if (opt.body && typeof opt.body !== 'string') opt.body = JSON.stringify(opt.body);
  return fetch('/api' + path, opt).then(function (r) {
    return r.json().then(function (d) { if (!r.ok) throw new Error(d.error || d.message || 'Something went wrong'); return d; });
  });
}
function loadProducts() {
  return Promise.all([api('/products'), api('/images').catch(function () { return { matches: {} }; })]).then(function (r) {
    var list = r[0].products || r[0], pics = r[1].matches || {};
    ITEMS = {};
    list.forEach(function (p) {
      ITEMS[p.slug] = { id: p.slug, cat: p.cat, n: p.name, num: p.price, t: p.terrain, e: pics[p.slug] ? '' : p.emoji, i: pics[p.slug] || p.image, c: p.colors || '', d: p.desc, m: p.meta, o: p.note,
        p: p.priceText || (p.price ? peso(p.price) : 'Price coming soon'),
        sp: (p.specs || []).map(function (x) { return [x.label, x.value]; }) };
    });
  }).catch(function () { $('srv').hidden = false; });
}

/* ---------- pictures (png, jpg, jpeg, webp, else drawn shoe) ---------- */
function nextExt(img) {
  var e = ['png', 'jpg', 'jpeg', 'webp'], k = (+img.getAttribute('data-k') || 0) + 1;
  if (k < e.length) { img.setAttribute('data-k', k); img.src = img.getAttribute('data-b') + '.' + e[k]; }
  else if (img.getAttribute('data-m') === 'card') { img.style.display = 'none'; img.nextElementSibling.style.display = 'block'; }
  else { var p = img.previousElementSibling; if (p) p.style.display = 'block'; img.remove(); }
}
function imgSrc(s) { return 'images/' + encodeURIComponent(s.i); }
function imgBase(s) { return 'images/' + encodeURIComponent(s.i.replace(/\.\w+$/, '')); }
function pic(s) {
  return s.e ? '<div style="font-size:84px;line-height:1">' + s.e + '</div>'
    : '<img data-m="card" data-b="' + imgBase(s) + '" src="' + imgSrc(s) + '" alt="' + esc(s.n) + '" onerror="nextExt(this)"><svg viewBox="0 0 400 200" style="display:none;' + s.c + '"><use href="#shoe"/></svg>';
}

/* ---------- lists + product page ---------- */
function card(s) {
  return '<div class="pc" onclick="location.hash=\'p-' + s.id + '\'"><div class="ph">' + pic(s) + '</div><h3>' + s.n + '</h3><div class="pr">' + s.p + (s.o ? '<s>' + s.o + '</s>' : '') + '</div><div class="mt">' + (s.m || '') + '</div></div>';
}
function showList(cat) {
  $('lt').textContent = CATS[cat];
  $('fb').style.display = cat === 'shoes' ? 'flex' : 'none';
  var arr = Object.keys(ITEMS).map(function (k) { return ITEMS[k]; }).filter(function (s) { return s.cat === cat && (!terr || s.t === terr); });
  $('grid').innerHTML = arr.length ? arr.map(card).join('') : '<p style="grid-column:1/-1;font:400 18px Montserrat;color:var(--muted)">No ' + (terr || '') + ' items in the shop yet.</p>';
}
function showProduct(id) {
  var s = ITEMS[id]; cur = s;
  $('pn').textContent = s.n.replace(/^adidas /i, '').toUpperCase();
  $('pd').textContent = s.d;
  $('lg').style.display = s.cat === 'shoes' ? 'block' : 'none';
  $('pi').innerHTML = s.e ? '<div class="shoe" style="display:flex;align-items:center;justify-content:center;font-size:170px">' + s.e + '</div>'
    : '<svg class="shoe" viewBox="0 0 400 200" preserveAspectRatio="xMidYMax meet" style="display:none;' + s.c + '"><use href="#shoe"/></svg><img class="shoe" data-m="prod" data-b="' + imgBase(s) + '" src="' + imgSrc(s) + '" alt="" style="object-fit:contain" onerror="nextExt(this)">';
  $('sp').innerHTML = s.sp.map(function (r) { return '<div class="sc"><small>' + r[0] + '</small><b>' + r[1] + '</b></div>'; }).join('');
  $('ab').disabled = !s.num; $('ab').textContent = s.num ? 'ADD TO BAG' : 'PRICE COMING SOON';
}

/* ---------- bag + checkout ---------- */
function saveCart() {
  localStorage.setItem('rc', JSON.stringify(cart));
  $('bg').textContent = 'Bag (' + cart.reduce(function (a, l) { return a + l.q; }, 0) + ')';
  syncCart();
}
/* the bag is also saved on the server (MongoDB "carts" collection) when you are logged in */
var cartReady = !token;        // do not upload the bag until the saved one has been downloaded (else we would overwrite it)
function syncCart() {
  if (!token || !cartReady) return;
  api('/cart', { method: 'PUT', body: { items: cart.map(function (l) { return { slug: l.id, qty: l.q }; }) } }).catch(function () {});
}
function pullCart() {          // load the saved bag from the server and merge it with this browser's bag
  if (!token) return Promise.resolve();
  cartReady = false;
  return api('/cart').then(function (r) {
    cartReady = true;
    (r.items || []).forEach(function (it) {
      var l = cart.filter(function (x) { return x.id === it.slug; })[0];
      if (l) l.q = Math.max(l.q, it.qty); else cart.push({ id: it.slug, q: it.qty });
    });
    saveCart(); renderBag();
  }).catch(function () { cartReady = true; });
}
function addBag() {
  if (!cur || !cur.num) return;
  var l = cart.filter(function (x) { return x.id === cur.id; })[0];
  if (l) l.q++; else cart.push({ id: cur.id, q: 1 });
  saveCart(); location.hash = 'checkout';
}
function chg(id, d) { cart.forEach(function (l) { if (l.id === id) l.q = Math.max(1, l.q + d); }); saveCart(); renderBag(); }
function rm(id) { cart = cart.filter(function (l) { return l.id !== id; }); saveCart(); renderBag(); }
function totals() {
  var sub = 0; cart.forEach(function (l) { sub += ITEMS[l.id].num * l.q; });
  var dc = promo === 'RUN10' ? Math.round(sub * 0.1) : 0;
  return { sub: sub, dc: dc, tot: sub - dc };
}
function renderBag() {
  if (Object.keys(ITEMS).length) cart = cart.filter(function (l) { return ITEMS[l.id]; });
  $('bc').textContent = cart.length;
  $('bl').innerHTML = cart.length ? cart.map(function (l) {
    var s = ITEMS[l.id];
    return '<div class="item"><div class="tb">' + pic(s) + '</div><div><b>' + s.n + '</b><div class="qty"><button aria-label="Less" onclick="chg(\'' + s.id + '\',-1)">–</button><span>' + l.q + '</span><button aria-label="More" onclick="chg(\'' + s.id + '\',1)">+</button></div></div><div class="lp">' + peso(s.num * l.q) + '</div><button class="rm" aria-label="Remove" onclick="rm(\'' + s.id + '\')">×</button></div>';
  }).join('') : '<p class="em">Your bag is empty. <a href="#shoes">Shop shoes</a></p>';
  var t = cart.length ? totals() : { sub: 0, dc: 0, tot: 0 };
  $('sub').textContent = peso(t.sub); $('dsc').textContent = '–' + peso(t.dc); $('tot').textContent = peso(t.tot);
}
function applyPromo() {
  var c = $('promo').value.trim().toUpperCase();
  promo = c === 'RUN10' ? c : '';
  $('oerr').textContent = c && !promo ? 'Invalid promo code (try RUN10)' : '';
  renderBag();
}
function placeOrder() {
  var e = $('oerr'); e.textContent = '';
  if (!cart.length) { e.textContent = 'Your bag is empty.'; return; }
  var d = { fullName: $('n').value.trim(), mobile: $('m').value.trim(), address: $('a').value.trim(), city: $('c').value.trim(), zip: $('z').value.trim() };
  if (!d.fullName || !d.mobile || !d.address || !d.city || !d.zip) { e.textContent = 'Please complete the delivery details.'; return; }
  if (!token) { openAuth('login'); e.textContent = 'Please log in to place your order.'; return; }
  $('pl').disabled = true;
  api('/orders', { method: 'POST', body: { items: cart.map(function (l) { return { slug: l.id, qty: l.q }; }), delivery: d, promo: promo } })
    .then(function (o) { lastOrder = o; cart = []; promo = ''; saveCart(); location.hash = 'done'; })
    .catch(function (x) { e.textContent = x.message; if (/log in/i.test(x.message)) { logout(); openAuth('login'); } })
    .then(function () { $('pl').disabled = false; });
}
function showDone() {
  var o = lastOrder, d = o.delivery;
  $('dn').innerHTML = '<div class="t">Thank you, ' + esc(d.fullName) + '!</div><p class="em">Order no. <b>' + o.orderNo + '</b> · Status: <b>' + o.status + '</b></p>' +
    o.items.map(function (i) { return '<div class="ln"><span>' + esc(i.name) + ' × ' + i.qty + '</span><span>' + peso(i.price * i.qty) + '</span></div>'; }).join('') +
    (o.discount ? '<div class="ln"><span>Discount</span><span>–' + peso(o.discount) + '</span></div>' : '') +
    '<div class="tot"><span>Total</span><span>' + peso(o.total) + '</span></div>' +
    '<p class="em">Delivering to ' + esc(d.address + ', ' + d.city + ' ' + d.zip) + ' · ' + esc(d.mobile) + '</p>';
}

/* ---------- login / sign up ---------- */
function renderAuth() {
  $('au').innerHTML = user ? '<span class="hi">Hi, ' + esc(user.name.split(' ')[0]) + '</span>' + (user.role === 'admin' ? '<a class="btn l" href="/admin.html" style="text-decoration:none;display:inline-flex;align-items:center">Admin</a>' : '') + '<button class="btn s" onclick="logout()">Logout</button>'
    : '<button class="btn l" onclick="openAuth(\'login\')">Login</button><button class="btn s" onclick="openAuth(\'signup\')">Sign up</button>';
}
function openAuth(m) {
  mode = m; var s = m === 'signup';
  $('at').textContent = s ? 'SIGN UP' : 'LOGIN';
  $('an').style.display = s ? 'block' : 'none';
  $('ago').textContent = s ? 'Create account' : 'Login';
  $('asw').textContent = s ? 'Already have an account? Login' : 'No account yet? Sign up';
  $('aerr').textContent = ''; $('am').hidden = false;
}
function closeAuth() { $('am').hidden = true; }
function submitAuth() {
  var b = { email: $('aem').value.trim(), password: $('apw').value };
  if (mode === 'signup') b.name = $('aname').value.trim();
  api('/auth/' + (mode === 'signup' ? 'register' : 'login'), { method: 'POST', body: b }).then(function (r) {
    token = r.token; user = r.user;
    localStorage.setItem('rt', token); localStorage.setItem('ru', JSON.stringify(user));
    closeAuth(); renderAuth(); $('n').value = user.name; $('apw').value = '';
    if (location.hash === '#checkout') $('oerr').textContent = '';
    pullCart();
  }).catch(function (x) { $('aerr').textContent = x.message; });
}
function logout() { token = ''; user = null; localStorage.removeItem('rt'); localStorage.removeItem('ru'); cart = []; saveCart(); renderBag(); renderAuth(); }

/* ---------- routing ---------- */
function route() {
  var h = (location.hash || '#home').slice(1), v = 'home', cat = h;
  if (CATS[h]) { v = 'list'; terr = ''; document.querySelectorAll('.chip').forEach(function (x) { x.classList.remove('on'); }); showList(h); }
  else if (h.indexOf('p-') === 0 && ITEMS[h.slice(2)]) { v = 'product'; cat = ITEMS[h.slice(2)].cat; showProduct(h.slice(2)); }
  else if (h === 'checkout') { v = 'checkout'; renderBag(); }
  else if (h === 'done' && lastOrder) { v = 'done'; showDone(); }
  views.forEach(function (x) { $(x).classList.toggle('on', x === v); });
  document.querySelectorAll('.menu a').forEach(function (a) { a.classList.toggle('on', a.getAttribute('href') === '#' + cat); });
  window.scrollTo(0, 0);
}
document.querySelectorAll('.chip').forEach(function (c) {
  c.onclick = function () {
    var was = c.classList.contains('on');
    document.querySelectorAll('.chip').forEach(function (x) { x.classList.remove('on'); });
    terr = was ? '' : c.getAttribute('data-t'); if (!was) c.classList.add('on');
    showList('shoes');
  };
});
['aem', 'apw', 'aname'].forEach(function (id) { $(id).addEventListener('keydown', function (e) { if (e.key === 'Enter') submitAuth(); }); });
window.addEventListener('hashchange', route);
loadProducts().then(function () { renderAuth(); saveCart(); if (user) $('n').value = user.name; route(); return pullCart(); });
