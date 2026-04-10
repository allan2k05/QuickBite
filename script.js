/* ══════════════════════════════════════════
   QuickBite — script.js  (API-connected)
   ══════════════════════════════════════════ */

const API = 'http://localhost:3000/api';

/* ─── STATE ─── */
const state = {
  foods: [],
  cart: {},
  reviews: [],
  activeCategory: 'all',
  searchQuery: '',
  selectedRating: 0,
  orderTotal: 0,
  loading: { foods: true, reviews: true },
};

/* ─── CACHED DOM ─── */
const $  = id => document.getElementById(id);
const dom = {
  navbar:         $('navbar'),
  hamburgerBtn:   $('hamburger-btn'),
  navLinks:       $('nav-links'),
  cartToggle:     $('cart-toggle-btn'),
  cartCount:      $('cart-count'),
  cartSidebar:    $('cart-sidebar'),
  cartBackdrop:   $('cart-backdrop'),
  cartClose:      $('cart-close-btn'),
  cartItems:      $('cart-items'),
  cartEmpty:      $('cart-empty'),
  cartFooter:     $('cart-footer'),
  subtotal:       $('subtotal'),
  deliveryFee:    $('delivery-fee'),
  taxes:          $('taxes'),
  cartTotal:      $('cart-total'),
  checkoutBtn:    $('checkout-btn'),
  searchInput:    $('search-input'),
  searchBtn:      $('search-btn'),
  clearSearch:    $('clear-search-btn'),
  noResults:      $('no-results'),
  searchTerm:     $('search-term'),
  foodGrid:       $('food-grid'),
  catBar:         $('categories-bar'),
  reviewsGrid:    $('reviews-grid'),
  reviewForm:     $('review-form'),
  reviewerName:   $('reviewer-name'),
  reviewerComment:$('reviewer-comment'),
  starRating:     $('star-rating'),
  orderBackdrop:  $('order-backdrop'),
  orderModal:     $('order-modal'),
  orderClose:     $('order-modal-close'),
  orderSummary:   $('order-summary-list'),
  orderForm:      $('order-form'),
  custName:       $('cust-name'),
  custPhone:      $('cust-phone'),
  custAddress:    $('cust-address'),
  orderTotalVal:  $('order-total-val'),
  confirmBackdrop:$('confirm-backdrop'),
  confirmModal:   $('confirm-modal'),
  confirmClose:   $('confirm-close-btn'),
  orderIdDisplay: $('order-id-display'),
  confirmDetails: $('confirm-details'),
  toast:          $('toast'),
  authBtn:        $('auth-btn'),
  userBtn:        $('user-btn'),
};

/* ════════════════════════════════════════════
   UTILITIES
   ════════════════════════════════════════════ */
const fmt  = n => '₹' + Number(n).toLocaleString('en-IN');
const genId = () => 'QB' + Date.now().toString(36).toUpperCase().slice(-6);

let toastTimer;
function showToast(msg, type = 'success') {
  dom.toast.textContent = msg;
  dom.toast.className = `toast show ${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => dom.toast.classList.remove('show'), 2800);
}

function openModal(backdrop, modal) {
  backdrop.classList.add('open');
  modal.classList.add('open');
  document.body.style.overflow = 'hidden';
}
function closeModal(backdrop, modal) {
  backdrop.classList.remove('open');
  modal.classList.remove('open');
  document.body.style.overflow = '';
}

function catLabel(cat) {
  const map = { starters:'Starter', main:'Main Course', biryani:'Biryani', desserts:'Dessert', beverages:'Beverage', combos:'Combo' };
  return map[cat] || cat;
}

/* ════════════════════════════════════════════
   API HELPERS
   ════════════════════════════════════════════ */
async function apiFetch(endpoint, options = {}) {
  const res = await fetch(API + endpoint, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Server error');
  return data;
}

/* ════════════════════════════════════════════
   NAVBAR
   ════════════════════════════════════════════ */
window.addEventListener('scroll', () => {
  dom.navbar.classList.toggle('scrolled', window.scrollY > 50);
});
dom.hamburgerBtn.addEventListener('click', () => {
  dom.hamburgerBtn.classList.toggle('open');
  dom.navLinks.classList.toggle('open');
});
document.querySelectorAll('.nav-link').forEach(link => {
  link.addEventListener('click', () => {
    dom.hamburgerBtn.classList.remove('open');
    dom.navLinks.classList.remove('open');
  });
});

/* ════════════════════════════════════════════
   FOOD GRID LOADING SKELETON
   ════════════════════════════════════════════ */
function showFoodSkeleton(count = 8) {
  dom.foodGrid.innerHTML = Array.from({ length: count }).map(() => `
    <div class="food-card" style="pointer-events:none">
      <div class="card-img-wrap"><div class="skeleton" style="width:100%;height:200px;border-radius:0"></div></div>
      <div class="card-body">
        <div class="skeleton" style="height:18px;width:65%;margin-bottom:10px"></div>
        <div class="skeleton" style="height:12px;width:100%;margin-bottom:6px"></div>
        <div class="skeleton" style="height:12px;width:80%;margin-bottom:16px"></div>
        <div style="display:flex;justify-content:space-between;align-items:center">
          <div class="skeleton" style="height:22px;width:60px"></div>
          <div class="skeleton" style="height:34px;width:80px;border-radius:8px"></div>
        </div>
      </div>
    </div>`).join('');
}

/* ════════════════════════════════════════════
   LOAD & RENDER FOODS
   ════════════════════════════════════════════ */
async function loadFoods() {
  showFoodSkeleton();
  try {
    const params = new URLSearchParams();
    if (state.activeCategory !== 'all') params.set('cat', state.activeCategory);
    if (state.searchQuery) params.set('search', state.searchQuery);

    const res = await apiFetch(`/foods?${params}`);
    state.foods = res.data;
    renderFoodGrid();
  } catch (err) {
    dom.foodGrid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:60px;color:var(--text-muted)">
      <div style="font-size:2.5rem;margin-bottom:12px">⚠️</div>
      <p>Could not load menu. Is the server running?</p>
      <p style="font-size:0.8rem;margin-top:6px">Make sure backend is running at http://localhost:3000</p>
    </div>`;
    console.error('Failed to load foods:', err.message);
  }
}

function renderFoodGrid() {
  const items = state.foods;
  dom.foodGrid.innerHTML = '';

  if (items.length === 0) {
    dom.noResults.classList.remove('hidden');
    dom.searchTerm.textContent = state.searchQuery;
    return;
  }
  dom.noResults.classList.add('hidden');

  items.forEach((item, i) => {
    const qty = state.cart[item.id] || 0;
    const card = document.createElement('article');
    card.className = 'food-card';
    card.setAttribute('data-id', item.id);
    card.style.animationDelay = `${i * 0.04}s`;
    card.innerHTML = `
      <div class="card-img-wrap">
        <img class="card-img" src="${item.image_url}" alt="${item.name}" loading="lazy"
             onerror="this.src='https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=500&q=80'" />
        <div class="card-badge">${catLabel(item.category)}</div>
        <div class="card-veg-badge ${item.veg ? 'veg' : 'nonveg'}">●</div>
      </div>
      <div class="card-body">
        <h3 class="card-name">${item.name}</h3>
        <p class="card-desc">${item.description}</p>
        <div class="card-footer-row">
          <div>
            <div class="card-price">${fmt(item.price)}</div>
            <div class="card-rating"><span>★</span> ${item.rating} (${item.rating_count})</div>
          </div>
          ${qty === 0
            ? `<button class="add-cart-btn" data-action="add" data-id="${item.id}" aria-label="Add ${item.name} to cart">
                 <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                 Add
               </button>`
            : `<div class="qty-control" role="group" aria-label="Quantity for ${item.name}">
                 <button class="qty-btn" data-action="dec" data-id="${item.id}" aria-label="Decrease">−</button>
                 <span class="qty-val">${qty}</span>
                 <button class="qty-btn" data-action="inc" data-id="${item.id}" aria-label="Increase">+</button>
               </div>`}
        </div>
      </div>`;
    dom.foodGrid.appendChild(card);
  });
}

/* ════════════════════════════════════════════
   CATEGORY FILTER
   ════════════════════════════════════════════ */
dom.catBar.addEventListener('click', e => {
  const btn = e.target.closest('.cat-btn');
  if (!btn) return;
  dom.catBar.querySelectorAll('.cat-btn').forEach(b => {
    b.classList.remove('active');
    b.setAttribute('aria-selected', 'false');
  });
  btn.classList.add('active');
  btn.setAttribute('aria-selected', 'true');
  state.activeCategory = btn.dataset.cat;
  loadFoods();
});

/* ════════════════════════════════════════════
   SEARCH
   ════════════════════════════════════════════ */
let searchDebounce;
dom.searchInput.addEventListener('input', () => {
  clearTimeout(searchDebounce);
  searchDebounce = setTimeout(() => {
    state.searchQuery = dom.searchInput.value.trim();
    loadFoods();
  }, 350);
});
dom.searchBtn.addEventListener('click', () => {
  state.searchQuery = dom.searchInput.value.trim();
  loadFoods();
  document.querySelector('#menu').scrollIntoView({ behavior: 'smooth' });
});
dom.searchInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    state.searchQuery = dom.searchInput.value.trim();
    loadFoods();
    document.querySelector('#menu').scrollIntoView({ behavior: 'smooth' });
  }
});
dom.clearSearch.addEventListener('click', () => {
  dom.searchInput.value = '';
  state.searchQuery = '';
  loadFoods();
});

/* ════════════════════════════════════════════
   CART LOGIC (client-side, synced with server on checkout)
   ════════════════════════════════════════════ */
dom.foodGrid.addEventListener('click', e => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const id     = parseInt(btn.dataset.id);
  const action = btn.dataset.action;
  const item   = state.foods.find(f => f.id === id);
  if (!item) return;

  if (action === 'add') {
    state.cart[id] = (state.cart[id] || 0) + 1;
    showToast(`${item.name} added to cart 🛒`);
  } else if (action === 'inc') {
    state.cart[id] = (state.cart[id] || 0) + 1;
  } else if (action === 'dec') {
    state.cart[id] = (state.cart[id] || 1) - 1;
    if (state.cart[id] <= 0) delete state.cart[id];
  }
  updateCartUI();
  renderFoodGrid();
});

function removeFromCart(id) {
  delete state.cart[id];
  updateCartUI();
  renderCartSidebar();
  renderFoodGrid();
}

function getCartCount() { return Object.values(state.cart).reduce((a,b) => a+b, 0); }

function getSubtotal() {
  return Object.entries(state.cart).reduce((sum, [id, qty]) => {
    const item = state.foods.find(f => f.id === parseInt(id));
    return sum + (item ? item.price * qty : 0);
  }, 0);
}

function updateCartUI() {
  const count = getCartCount();
  dom.cartCount.textContent = count;
  dom.cartCount.classList.toggle('visible', count > 0);
  renderCartSidebar();
  updateCartTotals();
}

function updateCartTotals() {
  const sub      = getSubtotal();
  const delivery = sub > 0 ? 40 : 0;
  const tax      = Math.round(sub * 0.05);
  const total    = sub + delivery + tax;
  state.orderTotal = total;

  dom.subtotal.textContent    = fmt(sub);
  dom.deliveryFee.textContent = fmt(delivery);
  dom.taxes.textContent       = fmt(tax);
  dom.cartTotal.textContent   = fmt(total);
  dom.cartFooter.style.display  = sub > 0 ? 'block' : 'none';
  dom.cartEmpty.style.display   = sub > 0 ? 'none'  : 'flex';
}

function renderCartSidebar() {
  const entries = Object.entries(state.cart).filter(([,qty]) => qty > 0);
  if (entries.length === 0) {
    dom.cartItems.innerHTML = '';
    dom.cartItems.appendChild(dom.cartEmpty);
    dom.cartEmpty.style.display = 'flex';
    return;
  }
  dom.cartEmpty.style.display = 'none';

  const html = entries.map(([id, qty]) => {
    const item = state.foods.find(f => f.id === parseInt(id));
    if (!item) return '';
    return `<div class="cart-item" data-id="${item.id}">
      <img class="cart-item-img" src="${item.image_url}" alt="${item.name}"
           onerror="this.src='https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=100&q=60'" />
      <div class="cart-item-info">
        <div class="cart-item-name">${item.name}</div>
        <div class="cart-item-price">${fmt(item.price)} × ${qty} = ${fmt(item.price * qty)}</div>
      </div>
      <div class="cart-item-actions">
        <div class="cart-qty">
          <button class="cqty-btn" data-caction="dec" data-id="${item.id}" aria-label="Decrease">−</button>
          <span class="cqty-val">${qty}</span>
          <button class="cqty-btn" data-caction="inc" data-id="${item.id}" aria-label="Increase">+</button>
        </div>
        <button class="cart-remove-btn" data-caction="remove" data-id="${item.id}" aria-label="Remove">✕</button>
      </div>
    </div>`;
  }).join('');

  const wrapper = document.createElement('div');
  wrapper.innerHTML = html;
  dom.cartItems.innerHTML = '';
  dom.cartItems.appendChild(wrapper);
}

dom.cartItems.addEventListener('click', e => {
  const btn = e.target.closest('[data-caction]');
  if (!btn) return;
  const id     = parseInt(btn.dataset.id);
  const action = btn.dataset.caction;
  if (action === 'inc')    { state.cart[id] = (state.cart[id]||0) + 1; updateCartUI(); }
  if (action === 'dec')    { state.cart[id] = (state.cart[id]||1) - 1; if(state.cart[id]<=0) delete state.cart[id]; updateCartUI(); }
  if (action === 'remove') removeFromCart(id);
});

/* ── Cart Open/Close ── */
dom.cartToggle.addEventListener('click', openCart);
dom.cartClose.addEventListener('click', closeCart);
dom.cartBackdrop.addEventListener('click', closeCart);
function openCart()  { dom.cartSidebar.classList.add('open');    dom.cartBackdrop.classList.add('open');    document.body.style.overflow = 'hidden'; }
function closeCart() { dom.cartSidebar.classList.remove('open'); dom.cartBackdrop.classList.remove('open'); document.body.style.overflow = ''; }

/* ─── Checkout ─── */
dom.checkoutBtn.addEventListener('click', () => {
  if (getCartCount() === 0) { showToast('Your cart is empty!', 'error'); return; }
  closeCart();
  populateOrderModal();
  openModal(dom.orderBackdrop, dom.orderModal);
});

function populateOrderModal() {
  const entries = Object.entries(state.cart).filter(([,qty]) => qty > 0);
  dom.orderSummary.innerHTML = entries.map(([id, qty]) => {
    const item = state.foods.find(f => f.id === parseInt(id));
    if (!item) return '';
    return `<div class="order-summary-item">
      <span><strong>${item.name}</strong> × ${qty}</span>
      <span>${fmt(item.price * qty)}</span>
    </div>`;
  }).join('') + `<div class="order-summary-item" style="border-top:1px solid var(--border);margin-top:4px;padding-top:8px;">
    <strong>Total</strong><strong style="color:var(--orange)">${fmt(state.orderTotal)}</strong>
  </div>`;
  dom.orderTotalVal.textContent = fmt(state.orderTotal);
}

/* ── Order Modal Close ── */
dom.orderClose.addEventListener('click', () => closeModal(dom.orderBackdrop, dom.orderModal));
dom.orderBackdrop.addEventListener('click', () => closeModal(dom.orderBackdrop, dom.orderModal));

/* ── Payment Option Selection ── */
document.querySelectorAll('.payment-option input').forEach(radio => {
  radio.addEventListener('change', () => {
    document.querySelectorAll('.payment-option').forEach(el => el.classList.remove('selected'));
    radio.closest('.payment-option').classList.add('selected');
  });
});

/* ── Order Form Submit → POST to API ── */
dom.orderForm.addEventListener('submit', async e => {
  e.preventDefault();
  if (!validateOrderForm()) return;

  const btn = dom.orderForm.querySelector('#place-order-btn');
  btn.disabled = true;
  btn.textContent = '⏳ Placing Order...';

  const name    = dom.custName.value.trim();
  const phone   = dom.custPhone.value.trim();
  const address = dom.custAddress.value.trim();
  const payment = document.querySelector('input[name="payment"]:checked').value;

  // Build items array for the API
  const items = Object.entries(state.cart)
    .filter(([,qty]) => qty > 0)
    .map(([id, qty]) => ({ food_id: parseInt(id), quantity: qty }));

  try {
    const res = await apiFetch('/orders', {
      method: 'POST',
      body: JSON.stringify({ customer_name: name, phone, address, payment_method: payment, items }),
    });

    closeModal(dom.orderBackdrop, dom.orderModal);
    showConfirmation(res.data, name, phone, address, payment);
  } catch (err) {
    showToast(`Order failed: ${err.message}`, 'error');
    console.error(err);
  } finally {
    btn.disabled = false;
    btn.textContent = '🚀 Place Order';
  }
});

function validateOrderForm() {
  let valid = true;
  clearFormErrors('order-form');
  if (!dom.custName.value.trim())    { showFieldError(dom.custName,    'Name is required'); valid = false; }
  if (!dom.custPhone.value.trim() || !/^[+\d\s]{7,15}$/.test(dom.custPhone.value.trim()))
    { showFieldError(dom.custPhone, 'Enter a valid phone number'); valid = false; }
  if (!dom.custAddress.value.trim() || dom.custAddress.value.trim().length < 10)
    { showFieldError(dom.custAddress, 'Please enter a complete address'); valid = false; }
  return valid;
}

function showFieldError(input, msg) {
  input.classList.add('error');
  const err = document.createElement('p');
  err.className = 'field-error';
  err.textContent = msg;
  input.parentElement.appendChild(err);
}
function clearFormErrors(formId) {
  const form = document.getElementById(formId);
  form.querySelectorAll('.error').forEach(el => el.classList.remove('error'));
  form.querySelectorAll('.field-error').forEach(el => el.remove());
}

function showConfirmation(order, name, phone, address, payment) {
  const payLabels = { cod:'Cash on Delivery', upi:'UPI / GPay', card:'Card Payment' };

  dom.orderIdDisplay.textContent = order.order_id;
  dom.confirmDetails.innerHTML = `
    <div><strong>Name:</strong> ${name}</div>
    <div><strong>Phone:</strong> ${phone}</div>
    <div><strong>Address:</strong> ${address}</div>
    <div><strong>Payment:</strong> ${payLabels[payment] || payment}</div>
    <div><strong>Amount:</strong> ${fmt(order.total)}</div>
  `;

  // Reset tracker
  ['step-confirmed','step-preparing','step-delivery','step-delivered'].forEach(id => $(id)?.classList.remove('active'));
  $('step-confirmed')?.classList.add('active');

  openModal(dom.confirmBackdrop, dom.confirmModal);
  showToast('Order placed successfully! 🎉', 'success');

  // Simulate tracker progress
  const steps = ['step-preparing','step-delivery','step-delivered'];
  steps.forEach((id, i) => setTimeout(() => $(id)?.classList.add('active'), (i+1)*2500));

  // Clear cart & form
  state.cart = {};
  updateCartUI();
  renderFoodGrid();
  dom.orderForm.reset();
  document.querySelectorAll('.payment-option').forEach(el => el.classList.remove('selected'));
  $('pay-cod-label')?.classList.add('selected');
}

dom.confirmClose.addEventListener('click', () => closeModal(dom.confirmBackdrop, dom.confirmModal));
dom.confirmBackdrop.addEventListener('click', () => closeModal(dom.confirmBackdrop, dom.confirmModal));

/* ════════════════════════════════════════════
   REVIEWS — load from API
   ════════════════════════════════════════════ */
async function loadReviews() {
  try {
    const res = await apiFetch('/reviews');
    state.reviews = res.data;
    renderReviews();
  } catch (err) {
    console.error('Failed to load reviews:', err.message);
  }
}

function renderReviews() {
  dom.reviewsGrid.innerHTML = state.reviews.map((r, i) => `
    <div class="review-card" style="animation-delay:${i*0.06}s">
      <div class="review-header">
        <div class="review-avatar">${r.reviewer_name[0].toUpperCase()}</div>
        <div class="review-meta">
          <div class="review-name">${r.reviewer_name} ${r.isNew ? '<span class="new-badge">NEW</span>' : ''}</div>
          <div class="review-date">${r.formatted_date || r.date || 'Recently'}</div>
        </div>
      </div>
      <div class="review-stars">${'★'.repeat(r.rating)}${'☆'.repeat(5-r.rating)}</div>
      <p class="review-text">"${r.comment}"</p>
    </div>
  `).join('');
}

/* Star Rating Widget */
dom.starRating.addEventListener('click', e => {
  const star = e.target.closest('.star');
  if (!star) return;
  state.selectedRating = parseInt(star.dataset.val);
  updateStars();
});
dom.starRating.addEventListener('mouseover', e => {
  const star = e.target.closest('.star');
  if (!star) return;
  const val = parseInt(star.dataset.val);
  dom.starRating.querySelectorAll('.star').forEach(s =>
    s.classList.toggle('filled', parseInt(s.dataset.val) <= val)
  );
});
dom.starRating.addEventListener('mouseleave', updateStars);

function updateStars() {
  dom.starRating.querySelectorAll('.star').forEach(s =>
    s.classList.toggle('filled', parseInt(s.dataset.val) <= state.selectedRating)
  );
}

/* Review Submit → POST to API */
dom.reviewForm.addEventListener('submit', async e => {
  e.preventDefault();
  const name    = dom.reviewerName.value.trim();
  const comment = dom.reviewerComment.value.trim();
  const rating  = state.selectedRating;
  clearFormErrors('review-form');
  let valid = true;

  if (!name)    { showFieldError(dom.reviewerName,    'Please enter your name'); valid = false; }
  if (!comment) { showFieldError(dom.reviewerComment, 'Please write a review');  valid = false; }
  if (!rating)  { showToast('Please select a star rating!', 'error'); valid = false; }
  if (!valid) return;

  const btn = dom.reviewForm.querySelector('#submit-review-btn');
  btn.disabled = true;
  btn.textContent = '⏳ Posting...';

  try {
    const res = await apiFetch('/reviews', {
      method: 'POST',
      body: JSON.stringify({ reviewer_name: name, rating, comment }),
    });
    // Prepend new review
    state.reviews.unshift({ ...res.data, isNew: true, formatted_date: 'Just now' });
    renderReviews();
    dom.reviewForm.reset();
    state.selectedRating = 0;
    updateStars();
    showToast('Thank you for your review! ✨', 'success');
  } catch (err) {
    showToast(`Failed to submit review: ${err.message}`, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Post Review ✨';
  }
});

/* ════════════════════════════════════════════
   INIT
   ════════════════════════════════════════════ */
async function init() {
  updateCartUI();
  
  // Auth state check
  const userStr = localStorage.getItem('qb_user');
  if (userStr) {
    try {
      state.user = JSON.parse(userStr);
      if (dom.authBtn && dom.userBtn) {
        dom.authBtn.classList.add('hidden');
        dom.userBtn.classList.remove('hidden');
        dom.userBtn.textContent = `Hi, ${state.user.name.split(' ')[0]}`;
        
        // Add logout handler
        dom.userBtn.addEventListener('click', (e) => {
          e.preventDefault();
          if (confirm('Are you sure you want to log out?')) {
            localStorage.removeItem('qb_user');
            window.location.reload();
          }
        });
      }
      
      // Pre-fill forms if they exist
      if (dom.custName) dom.custName.value = state.user.name;
      if (dom.reviewerName) dom.reviewerName.value = state.user.name;
    } catch(e) {}
  }
  
  await Promise.all([ loadFoods(), loadReviews() ]);
}
init();
