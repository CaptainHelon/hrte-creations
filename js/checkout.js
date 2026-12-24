/* ══════════════════════════════════════════════
   checkout.js — Order placement
   Orders are sent to the shop as a WhatsApp message.
   Pictures are sent through Netlify Forms, because a WhatsApp
   link can only carry text. See them in Netlify → Forms →
   order-pictures. Form detection must be turned on there.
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


function photoCount(id) {
  return (photos[id] || []).length;
}


/* ── SEND PICTURES ──
   Netlify accepts up to 8 MB at a time and may limit storage, so
   large photos are made smaller first (1800 px on the long side,
   sharp enough for prints up to about 150 mm). */
async function shrinkPhoto(file) {
  if (file.size < 500000) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale  = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width  = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(done => canvas.toBlob(done, 'image/jpeg', 0.85));
    if (!blob) return file;
    return new File([blob], file.name.replace(/\.[^.]*$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    return file; /* format this browser cannot open: send it as it is */
  }
}

async function uploadPhoto(ref, name, phone, productName, photo) {
  const data = new FormData();
  data.append('form-name', 'order-pictures');
  data.append('order', ref);
  data.append('name', name);
  data.append('phone', phone);
  data.append('product', productName);
  const file = await shrinkPhoto(photo.file);
  data.append('picture', file, file.name);

  const res = await fetch('/', { method: 'POST', body: data, signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error(`Picture upload failed: ${res.status}`);
}

/* Returns how many pictures did not go through */
async function uploadAllPhotos(ref, name, phone) {
  const uploads = cart.flatMap(i => (photos[i.id] || [])
    .map(photo => uploadPhoto(ref, name, phone, getProduct(i.id).name, photo)));
  const results = await Promise.allSettled(uploads);
  return results.filter(r => r.status === 'rejected').length;
}


/* ── OPEN / CLOSE CHECKOUT MODAL ── */
function openCheckout() {
  if (cart.length === 0) return;
  closeCart();

  document.getElementById('co-summary').innerHTML = cart.map(i => {
    const p = getProduct(i.id);
    return `<div class="co-line">
        <span>${p.name} × ${i.qty}${i.note.trim() ? `<small>${escapeHtml(i.note.trim())}</small>` : ''}${p.photoUpload ? `<small>${photoCount(i.id) ? `📷 Pictures: ${photoCount(i.id)}` : '📷 No picture added. Go back to the cart to add one.'}</small>` : ''}</span>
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
async function placeOrder(e) {
  e.preventDefault();

  const value   = id => document.getElementById(id).value.trim();
  const payment = document.querySelector('input[name="payment"]:checked').value;
  const ref     = newOrderRef();
  const total   = cart.reduce((sum, i) => sum + photoCount(i.id), 0);
  let failed    = 0;

  if (total > 0) {
    const button = document.getElementById('co-submit');
    const label  = button.textContent;
    button.disabled    = true;
    button.textContent = '⏳ Sending your pictures…';
    failed = await uploadAllPhotos(ref, value('co-name'), value('co-phone'));
    button.disabled    = false;
    button.textContent = label;
  }

  const lines = [
    `Hi HRTE Creations! I want to place an order.`,
    `Order: ${ref}`,
    ``,
    `Items:`,
    ...cart.flatMap(i => {
      const p    = getProduct(i.id);
      const line = `- ${p.name} x${i.qty} = Rs ${(p.price * i.qty).toLocaleString()}`;
      const more = [];
      if (i.note.trim())    more.push(`  Details: ${i.note.trim()}`);
      if (photoCount(i.id)) more.push(`  Pictures: ${photoCount(i.id)}`);
      return [line, ...more];
    }),
    `Items total: Rs ${cartTotal().toLocaleString()} (delivery extra)`,
    ``,
    `Name: ${value('co-name')}`,
    `Phone: ${value('co-phone')}`,
  ];
  if (value('co-email')) lines.push(`Email: ${value('co-email')}`);
  lines.push(`Address: ${value('co-address')}`, `Payment: ${PAYMENT_LABELS[payment]}`);

  if (failed)     lines.push(`Pictures: I will send them in this chat`);
  else if (total) lines.push(`Pictures: uploaded on the website (${total})`);

  lastOrderUrl = whatsappUrl(lines);
  /* Browsers block a new tab after the wait for an upload,
     so with pictures the customer opens WhatsApp themselves. */
  if (total === 0) window.open(lastOrderUrl, '_blank');

  document.getElementById('co-pictures').textContent =
    failed ? '⚠️ Your pictures could not be uploaded. Please attach them in the WhatsApp chat after you send the order.'
    : total ? '✅ We have received your pictures.' : '';
  document.getElementById('co-ref').textContent  = ref;
  document.getElementById('checkoutForm').hidden = true;
  document.getElementById('checkoutDone').hidden = false;
}

function openOrderInWhatsApp() {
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
