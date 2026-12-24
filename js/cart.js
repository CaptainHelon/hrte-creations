/* ══════════════════════════════════════════════
   cart.js — Shopping cart logic
   Add, remove, change quantity, personal details,
   save to localStorage
   ══════════════════════════════════════════════ */

/* Only the product id, quantity and note are saved.
   Names and prices always come from products.js, so a price
   change there also reaches carts that customers saved earlier. */
let cart = loadCart();

function loadCart() {
  let saved = [];
  try {
    saved = JSON.parse(localStorage.getItem('hrte_cart')) || [];
  } catch { /* unreadable cart: start empty */ }

  return saved
    .filter(i => i.qty > 0 && PRODUCTS.some(p => p.id === i.id && p.price))
    .map(i => ({ id: i.id, qty: i.qty, note: i.note || '' }));
}

function getProduct(id) {
  return PRODUCTS.find(p => p.id === id);
}

function cartTotal() {
  return cart.reduce((sum, i) => sum + getProduct(i.id).price * i.qty, 0);
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML.replace(/"/g, '&quot;');
}


/* ── ADD TO CART ── */
function addToCart(id) {
  const existing = cart.find(i => i.id === id);

  if (existing) {
    existing.qty++;
  } else {
    cart.push({ id, qty: 1, note: '' });
  }

  refreshCart();
  showToast(`✅ ${getProduct(id).name} added!`);
}


/* ── REMOVE FROM CART ── */
function removeFromCart(id) {
  cart = cart.filter(i => i.id !== id);
  refreshCart();
}


/* ── CHANGE QUANTITY ── */
function changeQty(id, delta) {
  const item = cart.find(i => i.id === id);
  if (!item) return;

  item.qty += delta;
  if (item.qty <= 0) {
    removeFromCart(id);
  } else {
    refreshCart();
  }
}


/* ── PERSONAL DETAILS (name to engrave, phone model…) ── */
function setNote(id, text) {
  const item = cart.find(i => i.id === id);
  if (!item) return;
  item.note = text;
  saveCart();
}


/* ── EMPTY THE CART ── */
function clearCart() {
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
    const p = getProduct(i.id);
    return `
    <div class="cart-item">
      <div class="cart-item-icon">${p.icon}</div>
      <div class="cart-item-details">
        <div class="cart-item-name">${p.name}</div>
        <div class="cart-item-price">Rs ${(p.price * i.qty).toLocaleString()}</div>
        <div class="cart-qty">
          <button class="qty-btn" aria-label="Reduce quantity" onclick="changeQty(${i.id}, -1)">−</button>
          <span class="qty-val">${i.qty}</span>
          <button class="qty-btn" aria-label="Increase quantity" onclick="changeQty(${i.id}, 1)">+</button>
        </div>
        <input type="text" class="form-input cart-note" maxlength="200"
               aria-label="Details for ${p.name}"
               placeholder="${p.notePrompt || 'Name, text or size you want'}"
               value="${escapeHtml(i.note)}" oninput="setNote(${i.id}, this.value)" />
      </div>
      <button class="cart-item-remove" aria-label="Remove ${p.name}" onclick="removeFromCart(${i.id})">🗑️</button>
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
