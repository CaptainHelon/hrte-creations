/* ══════════════════════════════════════════════
   cart.js — Shopping cart logic
   Add, remove, change quantity, personal details,
   save to localStorage
   ══════════════════════════════════════════════ */

/* Each cart line is { key, id, qty, note } plus one of:
     size          → wood size such as '20x15'; its price is worked out in products.js
     price + label → a price worked out for this customer's own item, and its details
   Lines with neither use the price in products.js, so a price
   change there also reaches carts that customers saved earlier. */
let cart = loadCart();

function loadCart() {
  let saved = [];
  try {
    saved = JSON.parse(localStorage.getItem('hrte_cart')) || [];
  } catch { /* unreadable cart: start empty */ }

  return saved
    .filter(i => i.qty > 0 && PRODUCTS.some(p => p.id === i.id))
    .map(i => {
      const line = { ...i, note: i.note || '' };
      if (getProduct(i.id).woodSizes && !WOOD_SIZES.includes(i.size)) line.size = WOOD_SIZES[0];
      line.key = i.key || lineKey(line);
      return line;
    })
    .filter(line => unitPrice(line) > 0);
}

function lineKey(line) {
  return line.size ? `${line.id}-${line.size}` : String(line.id);
}

function getLine(key) {
  return cart.find(i => i.key === key);
}

function unitPrice(line) {
  if (line.size)  return woodPrice(line.size);
  return line.price || getProduct(line.id).price;
}

/* Product name with its size or details, as plain text */
function lineName(line) {
  const extra = line.size ? sizeText(line.size) : line.label;
  return getProduct(line.id).name + (extra ? ` (${extra})` : '');
}

/* Pictures customers add, by cart line key: { '2': [{ file, url }] }.
   Kept in memory only, so they must be added again after a page reload. */
const photos = {};
const MAX_PHOTOS = 5;

function getProduct(id) {
  return PRODUCTS.find(p => p.id === id);
}

function cartTotal() {
  return cart.reduce((sum, i) => sum + unitPrice(i) * i.qty, 0);
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML.replace(/"/g, '&quot;');
}


/* ── ADD TO CART ── */
function addToCart(id) {
  const p    = getProduct(id);
  const line = { id };
  if (p.woodSizes) line.size = document.getElementById(`size-${id}`).value;

  const added = addLine(line);
  showToast(`✅ ${lineName(added)} added!` + (p.photoUpload ? ' Open the cart to add your picture.' : ''));
}

/* Adds one line: { id }, { id, size } or { id, price, label }.
   The same product and size joins the line already in the cart;
   an item with its own price always gets a new line. */
function addLine({ id, size, price, label }) {
  const line = { id, qty: 1, note: '' };
  if (size)  line.size = size;
  if (price) Object.assign(line, { price, label });
  line.key = price ? `${id}-${Date.now().toString(36)}` : lineKey(line);

  const existing = getLine(line.key);
  if (existing) {
    existing.qty++;
  } else {
    cart.push(line);
  }

  refreshCart();
  return existing || line;
}


/* ── REMOVE FROM CART ── */
function removeFromCart(key) {
  delete photos[key];
  cart = cart.filter(i => i.key !== key);
  refreshCart();
}


/* ── CHANGE QUANTITY ── */
function changeQty(key, delta) {
  const item = getLine(key);
  if (!item) return;

  item.qty += delta;
  if (item.qty <= 0) {
    removeFromCart(key);
  } else {
    refreshCart();
  }
}


/* ── PERSONAL DETAILS (name to engrave, phone model…) ── */
function setNote(key, text) {
  const item = getLine(key);
  if (!item) return;
  item.note = text;
  saveCart();
}


/* ── PICTURES FOR PRINTING / ENGRAVING ── */
function addPhotos(key, input) {
  const list  = photos[key] || (photos[key] = []);
  const added = [...input.files].filter(f => f.type.startsWith('image/'));

  if (added.length < input.files.length) {
    showToast('Please choose a picture file, such as JPG or PNG.');
  } else if (list.length + added.length > MAX_PHOTOS) {
    showToast(`You can add up to ${MAX_PHOTOS} pictures for each product.`);
  }

  added.slice(0, MAX_PHOTOS - list.length)
    .forEach(file => list.push({ file, url: URL.createObjectURL(file) }));
  renderCartItems();
}

function removePhoto(key, index) {
  const [removed] = photos[key].splice(index, 1);
  URL.revokeObjectURL(removed.url);
  renderCartItems();
}

function photoBox(key) {
  const list = photos[key] || [];
  return `
        <div class="cart-photos">
          ${list.map((photo, n) => `
          <button type="button" class="cart-photo" aria-label="Remove picture ${n + 1}" onclick="removePhoto('${key}', ${n})">
            <img src="${photo.url}" alt="Your picture ${n + 1}" /><span>✕</span>
          </button>`).join('')}
          ${list.length < MAX_PHOTOS ? `
          <label class="cart-photo-add">
            📷 ${list.length ? 'Add another' : 'Upload your picture'}
            <input type="file" accept="image/*" multiple onchange="addPhotos('${key}', this)" />
          </label>` : ''}
        </div>`;
}


/* ── EMPTY THE CART ── */
function clearCart() {
  Object.keys(photos).forEach(key => delete photos[key]);
  cart = [];
  refreshCart();
}


/* ── SAVE TO LOCALSTORAGE ── */
function saveCart() {
  localStorage.setItem('hrte_cart', JSON.stringify(cart));
}

function refreshCart() {
  saveCart();
  updateCartUI();
  renderCartItems();
}


/* ── UPDATE CART COUNT + TOTAL IN UI ── */
function updateCartUI() {
  const count   = cart.reduce((sum, i) => sum + i.qty, 0);
  const countEl = document.getElementById('cartCount');

  countEl.textContent   = count;
  countEl.style.display = count > 0 ? 'flex' : 'none';

  document.getElementById('cartTotal').textContent    = 'Rs ' + cartTotal().toLocaleString();
  document.getElementById('cartFooter').style.display = count > 0 ? 'block' : 'none';
}


/* ── RENDER CART ITEMS IN SIDEBAR ── */
function renderCartItems() {
  const container = document.getElementById('cartItems');

  if (cart.length === 0) {
    container.innerHTML = `
      <div class="cart-empty">
        <div class="cart-empty-icon">🛒</div>
        <p>Your cart is empty.<br/>Add some amazing products!</p>
      </div>`;
    return;
  }

  container.innerHTML = cart.map(i => {
    const p    = getProduct(i.id);
    const name = escapeHtml(lineName(i));
    return `
    <div class="cart-item">
      <div class="cart-item-icon">${p.icon}</div>
      <div class="cart-item-details">
        <div class="cart-item-name">${name}</div>
        <div class="cart-item-price">Rs ${(unitPrice(i) * i.qty).toLocaleString()}</div>
        <div class="cart-qty">
          <button class="qty-btn" aria-label="Reduce quantity" onclick="changeQty('${i.key}', -1)">−</button>
          <span class="qty-val">${i.qty}</span>
          <button class="qty-btn" aria-label="Increase quantity" onclick="changeQty('${i.key}', 1)">+</button>
        </div>
        <input type="text" class="form-input cart-note" maxlength="200"
               aria-label="Details for ${name}"
               placeholder="${p.notePrompt || 'Name, text or size you want'}"
               value="${escapeHtml(i.note)}" oninput="setNote('${i.key}', this.value)" />
        ${p.photoUpload ? photoBox(i.key) : ''}
      </div>
      <button class="cart-item-remove" aria-label="Remove ${name}" onclick="removeFromCart('${i.key}')">🗑️</button>
    </div>`;
  }).join('');
}


/* ── OPEN / CLOSE CART SIDEBAR ── */
function openCart() {
  document.getElementById('cartSidebar').classList.add('open');
  document.getElementById('cartOverlay').classList.add('open');
  renderCartItems();
}

function closeCart() {
  document.getElementById('cartSidebar').classList.remove('open');
  document.getElementById('cartOverlay').classList.remove('open');
}
