/* ══════════════════════════════════════════════
   checkout.js — Order placement
   Orders are sent to the shop as a WhatsApp message.
   ══════════════════════════════════════════════ */

const SHOP_WHATSAPP = '94714754871';

const PAYMENT_LABELS = {
  bank:     'Bank Transfer',
  cod:      'Cash on Delivery',
  whatsapp: 'Decide on WhatsApp',
};

let lastOrderUrl = '';

function whatsappUrl(lines) {
  return `https://wa.me/${SHOP_WHATSAPP}?text=${encodeURIComponent(lines.join('\n'))}`;
}

/* Short reference both sides can quote, e.g. HR-261224-K7QX */
function newOrderRef() {
  const d       = new Date();
  const date    = [d.getFullYear() % 100, d.getMonth() + 1, d.getDate()]
    .map(n => String(n).padStart(2, '0')).join('');
  const letters = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const random  = Array.from({ length: 4 },
    () => letters[Math.floor(Math.random() * letters.length)]).join('');
  return `HR-${date}-${random}`;
}


/* ── OPEN / CLOSE CHECKOUT MODAL ── */
function openCheckout() {
  if (cart.length === 0) return;
  closeCart();

  document.getElementById('co-summary').innerHTML = cart.map(i => {
    const p = getProduct(i.id);
    return `<div class="co-line">
        <span>${p.name} × ${i.qty}${i.note.trim() ? `<small>${escapeHtml(i.note.trim())}</small>` : ''}</span>
        <span>Rs ${(p.price * i.qty).toLocaleString()}</span>
      </div>`;
  }).join('') + `
      <div class="co-line co-total"><span>Items total</span><span>Rs ${cartTotal().toLocaleString()}</span></div>
      <p class="co-delivery">We deliver around Colombo. Delivery is extra: Rs 200 for up to 1 kg. We confirm the final delivery cost on WhatsApp.</p>`;

  document.getElementById('checkoutForm').hidden = false;
  document.getElementById('checkoutDone').hidden = true;
  document.getElementById('checkoutModal').classList.add('open');
}

function closeCheckout() {
  document.getElementById('checkoutModal').classList.remove('open');
}


/* ── SELECT PAYMENT METHOD ── */
function selectPayment(el) {
  document.querySelectorAll('.payment-option').forEach(o => o.classList.remove('selected'));
  el.classList.add('selected');
  el.querySelector('input[type="radio"]').checked = true;
}


/* ── PLACE SHOP ORDER ──
   Opens WhatsApp with the full order. The cart is kept until the
   customer says the message was sent, so nothing is lost if
   WhatsApp does not open. */
function placeOrder(e) {
  e.preventDefault();

  const value   = id => document.getElementById(id).value.trim();
  const payment = document.querySelector('input[name="payment"]:checked').value;
  const ref     = newOrderRef();

  const lines = [
    `Hi HRTE Creations! I want to place an order.`,
    `Order: ${ref}`,
    ``,
    `Items:`,
    ...cart.flatMap(i => {
      const p    = getProduct(i.id);
      const line = `- ${p.name} x${i.qty} = Rs ${(p.price * i.qty).toLocaleString()}`;
      return i.note.trim() ? [line, `  Details: ${i.note.trim()}`] : [line];
    }),
    `Items total: Rs ${cartTotal().toLocaleString()} (delivery extra)`,
    ``,
    `Name: ${value('co-name')}`,
    `Phone: ${value('co-phone')}`,
  ];
  if (value('co-email')) lines.push(`Email: ${value('co-email')}`);
  lines.push(`Address: ${value('co-address')}`, `Payment: ${PAYMENT_LABELS[payment]}`);

  lastOrderUrl = whatsappUrl(lines);
  window.open(lastOrderUrl, '_blank');

  document.getElementById('co-ref').textContent  = ref;
  document.getElementById('checkoutForm').hidden = true;
  document.getElementById('checkoutDone').hidden = false;
}

function reopenWhatsApp() {
  window.open(lastOrderUrl, '_blank');
}

function finishOrder() {
  clearCart();
  closeCheckout();
  showToast('🎉 Thank you! We will reply on WhatsApp.');
}


/* ── SUBMIT CUSTOM ORDER FORM ── */
function submitCustomOrder(e) {
  e.preventDefault();

  const fields = [
    ['Name', 'cf-name'], ['Phone', 'cf-phone'], ['Email', 'cf-email'],
    ['Service', 'cf-service'], ['Material', 'cf-material'],
    ['Quantity', 'cf-qty'], ['Details', 'cf-desc'],
  ];
  const lines = ['Hi HRTE Creations! I want a custom order.', ''];
  fields.forEach(([label, id]) => {
    const text = document.getElementById(id).value.trim();
    if (text) lines.push(`${label}: ${text}`);
  });

  window.open(whatsappUrl(lines), '_blank');
  showToast('✅ Press send in WhatsApp to finish.');
}
