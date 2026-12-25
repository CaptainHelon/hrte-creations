/* ══════════════════════════════════════════════
   products.js — Product data & rendering
   ══════════════════════════════════════════════

   TO ADD/EDIT A PRODUCT:
   - Copy any existing product object
   - Change id, name, category, price, badge, icon, desc, isCustom
   - For photos replace the emoji with:
     '<img src="images/yourphoto.jpg" style="width:100%;height:100%;object-fit:cover;" />'

   CATEGORIES (used by filter buttons):
   'laser'    → Laser Engraved filter
   'gift'     → Gifts filter
   'business' → Business filter
   '3d'       → 3D Printed filter
   'custom'   → Custom filter
   You can combine: 'laser gift' shows in both Laser AND Gifts

   price: a number → shows Add to Cart
   price: null     → shows Order, which opens the custom order form
   notePrompt      → optional hint in the cart's details box
   woodSizes: true → customer picks a wood size, and the price is worked
                     out from WOOD_PRICING below instead of price
   photoUpload: true → customer can add pictures in the cart
   section: 'pcb'  → the Order button goes to that part of the page
   priceText       → shown instead of "Quote" when price is null
   isCustom: true  → marks a made-to-order product
   ══════════════════════════════════════════════ */

/* Wood engraving sizes in cm. The laser cutter takes up to 28 cm,
   and the smallest piece is 10 × 10 cm.
   Final price = width × height × ratePerCm2 + jobFee, per piece.
   Customers only see the final price. */
const WOOD_PRICING = { ratePerCm2: 5.5, jobFee: 150 };
const WOOD_SIDES   = [10, 15, 20, 25, 28];

/* Every pair of sides: '10x10', '15x10', '15x15', '20x10' … '28x28' */
const WOOD_SIZES = WOOD_SIDES.flatMap(w => WOOD_SIDES.filter(h => h <= w).map(h => `${w}x${h}`));

function woodPrice(size) {
  const [w, h] = size.split('x').map(Number);
  return Math.round(w * h * WOOD_PRICING.ratePerCm2 + WOOD_PRICING.jobFee);
}

function sizeText(size) {
  return size.replace('x', ' × ') + ' cm';
}


const PRODUCTS = [
  {
    id: 1,
    name: 'Wooden Photo Engraving',
    photoUpload: true,
    category: 'laser gift',
    woodSizes: true,
    badge: 'Popular',
    icon: '<img src="images/13.jpeg" style="width:100%;height:100%;object-fit:cover;" />',
    desc: 'Your photo engraved on wood, varnished & finished. Choose your wood size below. Customized orders are available!',
    isCustom: true,
  },
  {
    id: 2,
    name: 'Custom Key Tag',
    notePrompt: 'Name or text for the key tag',
    photoUpload: true,
    category: 'laser gift',
    price: 250,
    badge: 'Bestseller',
    icon: '<img src="images/keytag.jpeg" style="width:100%;height:100%;object-fit:cover;" />',
    desc: 'Heart-shaped or square wooden key tags with your design/name(50x50 mm Range/Keytag chain Included) Customized orders are available!.',
    isCustom: true,
  },
  {
    id: 3,
    name: 'Restaurant Table Numbers',
    category: 'laser business',
    price: 800,
    badge: null,
   icon: '<img src="images/11.jpeg" style="width:100%;height:100%;object-fit:cover;" />',
    desc: 'Custom numbered table signs or tags for your business, laser-engraved on wood. For table number stands with an attached metal stand (100+700 = 800 rs 100 x 100 mm Per Piece) Customized orders are available!.',
    isCustom: true,
  },
  {
    id: 4,
    name: 'Business Logo Sign',
    photoUpload: true,
    category: 'laser business',
    price: 1200,
    badge: null,
    icon: '<img src="images/businesslogo.png" style="width:100%;height:100%;object-fit:cover;" />',
    desc: 'Your logo or business name engraved on a polished wooden plaque.Both Engrave and cutting as a finished product. (100 x 100 mm Range) Customized orders are available!. ',
    isCustom: true,
  },
  {
    id: 5,
    name: 'Custom 3D Phone Cover',
    notePrompt: 'Phone model and name to add',
    category: '3d',
    price: 2500,
    badge: 'Custom',
   icon: '<img src="images/phone.jpeg" style="width:100%;height:100%;object-fit:cover;" />',
    desc: '3D printed to fit your exact phone model. iPhone & Samsung available. Will be printed with PLA or ABS material. Only the Shown model available,Our team will add your favourite name on the phone cover and design it for you with in the given price.',
    isCustom: true,
  },
 
  {
    id: 7,
    name: 'Couple Photo Engraving',
    photoUpload: true,
    category: 'laser gift',
    woodSizes: true,
    badge: 'Gift',
     icon: '<img src="images/couple1.jpeg" style="width:100%;height:100%;object-fit:cover;" />',
    desc: 'Couple photo engraved on wood, varnished & finished. Perfect anniversary gift. Choose your wood size below. Customized orders are available!',
    isCustom: true,
  },
  {
    id: 8,
    name: 'Custom Laser Cutting',
    category: 'laser custom',
    price: null,
    badge: 'Custom',
     icon: '<img src="images/las.jpeg" style="width:100%;height:100%;object-fit:cover;" />',
    desc: 'Custom shapes cut from wood or acrylic. Upload your vector file.',
    isCustom: true,
  },
  {
    id: 9,
    name: '3D Printed Prototype',
    category: '3d custom',
    price: null,
    badge: 'Custom',
    icon: '<img src="images/3d2.jpg" style="width:100%;height:100%;object-fit:cover;" />',
    desc: 'Have a design in STL? We print it for you.',
    isCustom: true,
  },
  
  {
    id: 11,
    name: 'Acrylic Name Plate',
    category: 'laser business',
    price:100,
    badge: null,
    icon: '<img src="images/acryliccut.png" style="width:100%;height:100%;object-fit:cover;" />',
    desc: 'Laser-cut acrylic desk name plate with your name and designation.(Price is for 100x100 mm Range) Customized orders are available!.',
    isCustom: true,
  },
  {
    id: 13,
    name: 'PCB Prototype',
    category: 'pcb custom',
    price: null,
    priceText: 'From Rs 650',
    section: 'pcb',
    notePrompt: 'Anything we should know?',
    badge: 'New',
    icon: '<img src="images/pcb.svg" alt="" style="width:100%;height:100%;object-fit:cover;" />',
    desc: 'Single-sided PCB made from your own design. Upload your file to see your board, its size and the price.',
    isCustom: true,
  },
  {
    id: 12,
    name: 'Full Custom Order',
    category: 'custom',
    price: null,
    badge: 'Custom',
    icon: '<img src="images/customboardcreate.png" style="width:100%;height:100%;object-fit:cover;" />',
    desc: 'Describe your idea — We give the cheapest price based on complexity & material.',
    isCustom: true,
  },
];


/* ── RENDER PRODUCTS ── */
function renderProducts(filter) {
  const grid     = document.getElementById('productsGrid');
  const filtered = filter === 'all'
    ? PRODUCTS
    : PRODUCTS.filter(p => p.category.includes(filter));

  grid.innerHTML = filtered.map(p => `
    <div class="product-card">
      <div class="product-img">
        ${p.icon}
        ${p.badge ? `<div class="product-badge ${p.isCustom ? 'custom' : ''}">${p.badge}</div>` : ''}
      </div>
      <div class="product-info">
        <div class="product-cat">${p.category.split(' ').map(c => c.toUpperCase()).join(' · ')}</div>
        <div class="product-name">${p.name}</div>
        <div class="product-desc">${p.desc}</div>
        ${p.woodSizes ? `
        <label class="size-picker">
          <span>Wood size</span>
          <select id="size-${p.id}" onchange="showSizePrice(${p.id})">
            ${WOOD_SIZES.map(size => `<option value="${size}">${sizeText(size)}</option>`).join('')}
          </select>
        </label>` : ''}
        <div class="product-footer">
          <div class="product-price">
            ${p.woodSizes ? `<b id="price-${p.id}">Rs ${woodPrice(WOOD_SIZES[0]).toLocaleString()}</b>`
              : p.price ? 'Rs ' + p.price : p.priceText || 'Quote'}
            ${p.woodSizes || p.price ? '<span>/ piece</span>' : ''}
          </div>
          <div class="product-btn-row">
            ${p.category.includes('3d')
              ? `<a href="3d-calculator.html" class="calc-mini-btn" title="Get instant price estimate">🖩 Quote</a>`
              : ''}
            ${p.woodSizes || p.price
              ? `<button class="add-to-cart" onclick="addToCart(${p.id})">+ Add</button>`
              : `<button class="add-to-cart custom-order" onclick="scrollToSection('${p.section || 'custom'}')">${p.section === 'pcb' ? '⬆️ Upload' : '✏️ Order'}</button>`}
          </div>
        </div>
      </div>
    </div>
  `).join('');
}


/* ── WOOD SIZE MENU ── */
function showSizePrice(id) {
  const size = document.getElementById(`size-${id}`).value;
  document.getElementById(`price-${id}`).textContent = 'Rs ' + woodPrice(size).toLocaleString();
}


/* ── FILTER BUTTONS ── */
function filterProducts(cat, btn) {
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderProducts(cat);
}


/* ── SCROLL HELPERS ── */
function scrollToShop(filter) {
  document.getElementById('shop').scrollIntoView({ behavior: 'smooth' });
  setTimeout(() => {
    const btn = [...document.querySelectorAll('.filter-btn')]
      .find(b => b.textContent.toLowerCase().includes(filter === '3d' ? '3d' : filter));
    if (btn) filterProducts(filter, btn);
  }, 600);
}

function scrollToSection(id) {
  document.getElementById(id).scrollIntoView({ behavior: 'smooth' });
}
