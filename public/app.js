const app = document.querySelector("#app");
const money = value => `₹${Number(value).toLocaleString("en-IN")}`;

let menu = null;
let cart = JSON.parse(localStorage.getItem("woodveil-cart") || "[]");
let search = "";

const saveCart = () => localStorage.setItem("woodveil-cart", JSON.stringify(cart));
const cartCount = () => cart.reduce((sum, line) => sum + line.quantity, 0);
const cartTotal = () => cart.reduce((sum, line) => sum + line.price * line.quantity, 0);
const slug = value => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

async function loadMenu() {
  if (!menu) menu = await fetch("/menu.json").then(r => r.json());
  return menu;
}

function header() {
  return `<header class="site-header dark shell"><a class="brand" href="/"><img src="/img/logo.png" alt=""><span>Woodveil Café</span></a>
  <nav class="nav"><a href="/menu">Menu</a><a href="/order">Track order</a><a href="/account">Account</a><button class="cart-button" type="button" data-open-cart>Cart (${cartCount()})</button></nav></header>
  <nav class="mobile-bar"><a href="/">Home</a><a href="/menu">Menu</a><a href="/order">Track</a><button type="button" data-open-cart>Cart</button></nav>`;
}

async function renderMenu() {
  await loadMenu();
  const table = new URLSearchParams(location.search).get("table");
  const query = search.toLowerCase();
  app.innerHTML = header() + `<main><div class="menu-hero dark"><div class="shell"><p>${table ? `You're at table ${table}` : "Takeaway, or scan your table"}</p><h1>The menu</h1>
  <div class="menu-toolbar"><input id="menu-search" type="search" value="${search}" placeholder="Search paneer, momos, coffee"></div></div></div>
  ${query ? "" : `<section class="specialties"><div class="shell"><p class="eyebrow">Wood-fired favourites</p><h2>Our specialty pizzas</h2><div class="specialty-grid">${[
    ["casa-margherita","Casa Margherita","Our classic tomato, mozzarella and basil pizza"],
    ["paneer-tikka-pizza","Paneer Tikka Pizza","Smoky paneer, capsicum and onion"],
    ["chicken-tikka-pizza","Chicken Tikka Pizza","Tender chicken tikka with mozzarella"]
  ].map(([id,name,detail])=>{const item=menu.items.find(i=>i.id===id);return `<article class="specialty-card"><img src="/img/${item.photo}.jpg" alt="${name}"><div><span>House favourite</span><h3>${name}</h3><p>${detail}</p><div class="specialty-buy"><strong>${money(item.price)}</strong><button type="button" data-add="${item.id}" aria-label="Add ${name}">Add</button></div></div></article>`}).join("")}</div></div></section>`}
  <nav class="category-nav"><div class="shell">${menu.categories.map(c => `<a href="#${c.id}" onclick="document.querySelector('#${c.id}')?.scrollIntoView()">${c.name}</a>`).join("")}</div></nav>
  <div class="menu-content">${menu.categories.map(category => {
    const items = menu.items.filter(i => i.categoryId === category.id && (!query || `${i.name} ${i.ingredients.join(" ")}`.toLowerCase().includes(query)));
    if (!items.length) return "";
    return `<section class="category" id="${category.id}"><h2>${category.name}</h2><p class="category-subtitle">${category.blurb}</p><div class="item-grid">${items.map(item => `<article class="item-card">${item.photo ? `<img src="/img/${item.photo}.jpg" alt="${item.name}" loading="lazy">` : ""}
      <div class="item-info"><span class="diet-dot ${item.diet === "nonveg" ? "nonveg" : ""}" title="${item.diet}"></span><span class="item-name">${item.name}</span><strong>${money(item.price)}</strong><button class="add-button" type="button" data-add="${item.id}" aria-label="Add ${item.name}">+</button></div></article>`).join("")}</div></section>`;
  }).join("")}</div></main>`;
  document.querySelector("#menu-search")?.addEventListener("input", event => { search = event.target.value; renderMenu(); });
  bindCartButtons();
}

function bindCartButtons() {
  document.querySelectorAll("[data-open-cart]").forEach(button => button.onclick = openCart);
  document.querySelectorAll("[data-add]").forEach(button => button.onclick = () => {
    const item = menu.items.find(i => i.id === button.dataset.add);
    const line = cart.find(i => i.id === item.id);
    if (line) line.quantity = Math.min(20, line.quantity + 1);
    else cart.push({ id:item.id, name:item.name, price:item.price, quantity:1 });
    saveCart();
    toast(`${item.name} added to your cart`);
    const cartLabel = document.querySelector(".cart-button");
    if (cartLabel) cartLabel.textContent = `Cart (${cartCount()})`;
  });
}

function toast(message) {
  const old = document.querySelector(".toast");
  if (old) old.remove();
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = message;
  document.body.append(el);
  setTimeout(() => el.remove(), 2400);
}

function openCart() {
  if (document.querySelector(".modal-backdrop")) closeCart();
  const backdrop = document.createElement("div");
  backdrop.className = "modal-backdrop";
  backdrop.innerHTML = `<div class="drawer"><div class="drawer-header"><h2>Your cart</h2><button type="button" style="margin-left:auto" data-close-cart>Close</button></div>
  <div class="drawer-body">${cart.length ? `<div>${cart.map(line => `<div class="line-row"><div><strong>${line.name}</strong></div><div class="qty"><button data-qty="${line.id}" data-change="-1">−</button><span>${line.quantity}</span><button data-qty="${line.id}" data-change="1">+</button></div></div>`).join("")}</div>` : `<p>Nothing here yet.</p>`}</div>
  <div class="drawer-footer">${cart.length ? `<div style="display:flex;justify-content:space-between;margin-bottom:12px"><strong>Subtotal</strong><strong>${money(cartTotal())}</strong></div><button class="primary" type="button" data-checkout>Go to checkout</button>` : `<button class="primary" type="button" data-browse>Browse menu</button>`}</div></div>`;
  document.body.append(backdrop);
  backdrop.querySelector("[data-close-cart]").onclick = closeCart;
  backdrop.querySelector("[data-browse]")?.addEventListener("click", () => { closeCart(); history.pushState({}, "", "/menu"); route(); });
  backdrop.querySelector("[data-checkout]")?.addEventListener("click", () => openCheckout(backdrop));
  backdrop.querySelectorAll("[data-qty]").forEach(button => button.onclick = () => {
    const line = cart.find(i => i.id === button.dataset.qty);
    line.quantity += Number(button.dataset.change);
    if (line.quantity < 1) cart = cart.filter(i => i.id !== line.id);
    saveCart();
    openCart();
  });
}
function closeCart() { document.querySelector(".modal-backdrop")?.remove(); }

function openCheckout(backdrop) {
  backdrop.querySelector(".drawer").innerHTML = `<div class="drawer-header"><h2>Checkout</h2><button type="button" style="margin-left:auto" data-close-cart>Close</button></div>
  <form id="checkout-form" class="drawer" style="height:auto"><div class="drawer-body"><div class="form-grid">
  <div class="field"><label for="customer">Your name</label><input id="customer" name="customer" autocomplete="name" required minlength="2"></div>
  <div class="field"><label for="mobile">Mobile number</label><input id="mobile" name="mobile" autocomplete="tel" inputmode="tel" required></div>
  <div class="field"><label for="email">Email (optional)</label><input id="email" name="email" autocomplete="email" type="email"></div>
  <fieldset><legend><strong>Order type</strong></legend><div class="choice-row"><button class="choice selected" type="button" data-eat="dine-in">Dine in</button><button class="choice" type="button" data-eat="takeaway">Takeaway</button><button class="choice" type="button" data-eat="delivery">Delivery</button></div></fieldset>
  <div class="field" id="table-field"><label for="table">Table number</label><input id="table" name="table" placeholder="T03" required></div>
  <div class="field" id="address-field" style="display:none"><label for="address">Delivery address</label><textarea id="address" name="address" rows="2"></textarea></div>
  <div class="field"><label for="notes">Special instructions (optional)</label><textarea id="notes" name="notes" maxlength="300" rows="3"></textarea></div>
  <div class="field"><label for="coupon">Discount coupon</label><div style="display:flex;gap:8px"><input id="coupon" name="coupon" placeholder="WOODVEIL10"><button id="apply-coupon" class="secondary" type="button" style="width:auto;margin:0;padding:0 14px">Apply</button></div></div>
  <fieldset><legend><strong>Payment</strong></legend><label class="payment-box" style="display:block"><input type="radio" name="payment" value="upi" checked> Pay with UPI</label><label class="payment-box" style="display:block"><input type="radio" name="payment" value="counter"> Pay at Counter</label></fieldset>
  </div></div><div class="drawer-footer"><div style="display:flex;justify-content:space-between;margin-bottom:12px"><strong>To pay</strong><strong>${money(cartTotal())}</strong></div><button class="primary" type="submit">Place order</button></div></form>`;
  backdrop.querySelector("[data-close-cart]").onclick = closeCart;
  let eat = "dine-in";
  backdrop.querySelectorAll("[data-eat]").forEach(button => button.onclick = () => {
    backdrop.querySelectorAll("[data-eat]").forEach(b => b.classList.remove("selected"));
    button.classList.add("selected"); eat = button.dataset.eat;
    document.querySelector("#table-field").style.display = eat === "dine-in" ? "block" : "none";
    document.querySelector("#table").required = eat === "dine-in";
    document.querySelector("#address-field").style.display = eat === "delivery" ? "block" : "none";
    document.querySelector("#address").required = eat === "delivery";
  });
  let couponDiscount = 0;
  backdrop.querySelector("#apply-coupon").onclick = async () => {
    const code = backdrop.querySelector("#coupon").value;
    try {
      const response = await fetch("/coupons/validate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({code,subtotal:cartTotal()})});
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Invalid coupon");
      couponDiscount = data.discount;
      toast(`Coupon applied: ₹${couponDiscount} off`);
    } catch (error) { couponDiscount = 0; toast(error.message); }
  };
  backdrop.querySelector("#checkout-form").onsubmit = async event => {
    event.preventDefault();
    const submit = event.currentTarget.querySelector("button[type=submit]");
    submit.disabled = true; submit.textContent = "Placing order...";
    const form = new FormData(event.currentTarget);
    const mobile = String(form.get("mobile")).replace(/[\s-]/g, "").replace(/^(\+?91|0)/, "");
    const idempotency = localStorage.getItem("woodveil-last-key") || crypto.randomUUID();
    localStorage.setItem("woodveil-last-key", idempotency);
    try {
      const response = await fetch("/api/orders", { method:"POST", headers:{"Content-Type":"application/json","Idempotency-Key":idempotency}, body:JSON.stringify({
        customer:String(form.get("customer")).trim(), mobile, email:String(form.get("email") || "").trim(),
        type:eat, table:eat === "dine-in" ? String(form.get("table")).trim().toUpperCase() : null,
        address:eat === "delivery" ? String(form.get("address")).trim() : null,
        coupon:String(form.get("coupon") || "").trim(), couponDiscount,
        notes:String(form.get("notes") || "").trim(), paymentMethod:String(form.get("payment")),
        lines:cart.map(line => ({itemId:line.id, quantity:line.quantity}))
      })});
      const order = await response.json();
      if (!response.ok) throw new Error(order.error || "Could not place order");
      cart = []; saveCart(); localStorage.removeItem("woodveil-last-key"); closeCart();
      localStorage.setItem("woodveil-last-order", order.number);
      if (order.paymentMethod === "upi") renderPayment(order);
      else { history.pushState({}, "", `/order?number=${encodeURIComponent(order.number)}`); route(); }
    } catch (error) { alert(error.message); submit.disabled=false; submit.textContent="Place order"; }
  };
}

async function renderPayment(order) {
  const intent = `upi://pay?pa=aryanuu185%40oksbi&pn=${encodeURIComponent("Woodveil Cafe")}&am=${order.total.toFixed(2)}&cu=INR&tn=${encodeURIComponent(order.number)}`;
  const qr = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(intent)}`;
  app.innerHTML = header() + `<main class="track-card"><p>Order <strong>${order.number}</strong></p><h1>Pay ₹${order.total.toFixed(2)}</h1>
  <div class="payment-box"><strong>UPI ID</strong><br><code id="upi-id">aryanuu185@oksbi</code><button id="copy-upi" class="secondary" type="button" style="margin-top:8px">Copy UPI ID</button><br><small>Payment status: Pending until verified</small></div>
  <img class="upi-qr" src="${qr}" alt="UPI payment QR for ${order.number}" />
  <div class="upi-app-grid"><a href="${intent}">Google Pay</a><a href="${intent}">PhonePe</a><a href="${intent}">Paytm</a><a href="${intent}">Other UPI</a></div>
  <form id="payment-reference" class="form-grid" style="margin-top:16px"><div class="field"><label>UPI reference / transaction number</label><input name="reference" required minlength="6" placeholder="Enter UTR or transaction ID"></div><button class="primary" type="submit">Submit for verification</button></form>
  <button class="secondary" id="pay-gateway" type="button">Pay securely in browser</button>
  <a class="secondary" style="display:grid;place-content:center;text-decoration:none" href="/order?number=${encodeURIComponent(order.number)}">Continue to tracking</a></main>`;
  bindCartButtons();
  document.querySelector("#copy-upi").onclick=async()=>{await navigator.clipboard.writeText("aryanuu185@oksbi");toast("UPI ID copied");};
  document.querySelector("#payment-reference").onsubmit=async event=>{event.preventDefault();const reference=new FormData(event.currentTarget).get("reference");const response=await fetch("/api/payments/manual-submit",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({orderNumber:order.number,reference,method:"upi"})});const data=await response.json();if(!response.ok)return toast(data.error||"Could not submit payment");toast("Payment submitted for verification");history.pushState({}, "", `/order?number=${encodeURIComponent(order.number)}&payment=Submitted`);route();};
  document.querySelector("#pay-gateway").onclick = async () => {
    try {
      const response = await fetch("/api/payment/razorpay-order", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({orderNumber:order.number})});
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Secure gateway unavailable");
      await loadScript("https://checkout.razorpay.com/v1/checkout.js");
      const checkout = new Razorpay({key:data.keyId,amount:data.amount,currency:"INR",name:"Woodveil Café",description:order.number,order_id:data.gatewayOrderId,
        prefill:{name:order.customer,mobile:order.mobile,email:order.email || ""},
        handler:async payment => {
          const verify = await fetch("/api/payment/razorpay-verify",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({orderNumber:order.number,...payment})});
          const result = await verify.json();
          if (!verify.ok) throw new Error(result.error || "Payment verification failed");
          history.pushState({}, "", `/order?number=${encodeURIComponent(order.number)}`); route();
        },
        theme:{color:"#1f5037"}});
      checkout.open();
    } catch (error) { toast(error.message); }
  };
}

function loadScript(src) {
  return new Promise((resolve,reject) => { if (document.querySelector(`script[src="${src}"]`)) return resolve(); const script=document.createElement("script"); script.src=src;script.onload=resolve;script.onerror=reject;document.head.append(script); });
}

async function renderTracking() {
  const number = new URLSearchParams(location.search).get("number") || localStorage.getItem("woodveil-last-order");
  app.innerHTML = header() + `<main><div class="track-card"><h1>Track order</h1>${number ? "" : `<form id="track-form"><div class="field"><label>Order number</label><input name="number" required placeholder="WV-..."></div><button class="primary" type="submit" style="margin-top:12px">Find order</button></form>`}<div id="track-result"></div></div></main>`;
  bindCartButtons();
  document.querySelector("#track-form")?.addEventListener("submit", event => { event.preventDefault(); const n=new FormData(event.currentTarget).get("number"); history.pushState({}, "", `/order?number=${encodeURIComponent(n)}`); renderTracking(); });
  if (number) pollTracking(number);
}

async function pollTracking(number) {
  const result = document.querySelector("#track-result");
  let readySeen = false;
  const poll = async () => {
    try {
      const response = await fetch(`/api/orders/track/${encodeURIComponent(number)}`);
      const order = await response.json();
      if (!response.ok) throw new Error(order.error || "Order not found");
      const steps = ["received","accepted","preparing","ready","completed"];
      const labels = {received:"Received",accepted:"Accepted",preparing:"Preparing",ready:"Ready for pickup",completed:"Completed",rejected:"Rejected"};
      const current = order.status === "rejected" ? -1 : steps.indexOf(order.status);
      result.innerHTML = `<h2>${order.number}</h2><p>${labels[order.status] || order.status}</p><p><strong>Payment:</strong> ${order.paymentStatus}</p><div class="status-list">${steps.map((step,i)=>`<div class="status-step ${i<=current?'done':''}"><span class="status-dot"></span><div><strong>${labels[step]}</strong></div></div>`).join("")}${order.status==="rejected"?'<div class="status-step done"><span class="status-dot"></span><strong>Rejected</strong></div>':''}</div><p>Customer: ${escapeHtml(order.customer)}</p>`;
      if (order.status === "ready" && !readySeen) { readySeen=true; toast("Your order is ready for pickup"); playBell(); }
      if (["completed","rejected"].includes(order.status)) clearInterval(timer);
    } catch (error) { result.innerHTML = `<p>${escapeHtml(error.message)}</p>`; }
  };
  await poll();
  const timer = setInterval(poll, 3000);
}

function playBell() {
  try {
    const context = new AudioContext();
    [0,0.18].forEach(delay => { const osc=context.createOscillator(), gain=context.createGain(); osc.frequency.value=880;gain.gain.value=.12;osc.connect(gain).connect(context.destination);osc.start(context.currentTime+delay);osc.stop(context.currentTime+delay+.12); });
  } catch {}
}

async function renderAdmin() {
  app.innerHTML = header().replace('<a href="/menu">Menu</a>', '<a href="/menu">Menu</a><a href="/staff">Staff</a><a href="/kitchen">Kitchen</a><a href="/pos">POS</a><a href="/admin">Admin</a>') + `<main class="admin-grid"><div class="track-card" id="admin-login"><h1>Staff login</h1><form id="staff-login" class="form-grid"><div class="field"><label>Password</label><input type="password" name="password" required></div><button class="primary" type="submit">Login</button></form></div><div id="admin-content"></div></main>`;
  bindCartButtons();
  document.querySelector("#staff-login").onsubmit = async event => {
    event.preventDefault();
    const password = new FormData(event.currentTarget).get("password");
    const response = await fetch("/api/admin/login",{method:"POST",headers:{Authorization:`Bearer ${password}`}});
    if (!response.ok) return alert("Invalid staff password");
    document.querySelector("#admin-login").remove();
    pollAdmin();
  };
}

async function pollAdmin() {
  const content=document.querySelector("#admin-content");
  const load=async()=>{try{
    const response=await fetch("/api/admin/overview");
    if(response.status===401) throw new Error("Please login again");
    const data=await response.json();
    content.innerHTML=`<div class="dashboard-head"><div><p class="eyebrow">Management</p><h1>Woodveil control room</h1></div><a class="secondary dashboard-link" href="/api/admin/report" download>Export CSV</a></div>
      <div class="metric-grid"><article><span>Total revenue</span><strong>${money(data.totalRevenue)}</strong></article><article><span>Today's sales</span><strong>${money(data.dailyRevenue)}</strong></article><article><span>Orders</span><strong>${data.totalOrders}</strong></article><article><span>Pending</span><strong>${data.pendingOrders}</strong></article></div>
      <div class="dashboard-tabs"><button class="selected" data-tab="orders">Orders</button><button data-tab="payments">Payments</button><button data-tab="coupons">Coupons</button><button data-tab="inventory">Inventory</button><button data-tab="employees">Employees</button></div>
      <section data-panel="orders">${data.orders.map(order=>`<article class="order-card"><header><div><strong>${order.number}</strong><br>${escapeHtml(order.customer)} · ${order.mobile}</div><div>${order.status}<br><small>${order.paymentStatus}</small></div></header><p>${order.type==="dine-in"?`Table ${order.table}`:order.type==="delivery"?`Delivery · ${escapeHtml(order.address||"")}`:"Takeaway"} · ${escapeHtml(order.notes||"")}</p><ul>${order.lines.map(line=>`<li>${line.quantity} × ${escapeHtml(line.name)} — ${money(line.total)}</li>`).join("")}</ul><strong>Total ${money(order.total)}</strong><div class="order-actions">${["accepted","rejected","preparing","ready","completed"].map(status=>`<button data-status="${status}" data-number="${order.number}">${status[0].toUpperCase()+status.slice(1)}</button>`).join("")}</div></article>`).join("")||"<p>No orders yet.</p>"}</section>
      <section data-panel="payments" hidden>${data.orders.map(order=>`<article class="order-card"><strong>${order.number}</strong> · ${order.paymentMethod || "UPI"} · ${order.paymentStatus}<br><small>Reference: ${escapeHtml(order.paymentReference||"-")}</small><div class="order-actions"><button data-payment="verify" data-number="${order.number}">Verify</button><button data-payment="fail" data-number="${order.number}">Failed</button><button data-payment="refund" data-number="${order.number}">Refund</button></div></article>`).join("")}</section>
      <section data-panel="coupons" hidden><form id="coupon-form" class="form-grid"><div class="field"><label>Code</label><input name="code" required placeholder="WOODVEIL10"></div><div class="field"><label>Type</label><select name="type"><option value="percent">Percent</option><option value="fixed">Fixed amount</option></select></div><div class="field"><label>Value</label><input name="value" type="number" min="1" required></div><button class="primary" type="submit">Save coupon</button></form>${data.coupons.map(c=>`<p><strong>${escapeHtml(c.code)}</strong> — ${c.value}${c.type==="percent"?"%":" INR"} · ${c.active?"Active":"Disabled"}</p>`).join("")}</section>
      <section data-panel="inventory" hidden><form id="inventory-form" class="form-grid"><div class="field"><label>Item</label><input name="name" required></div><div class="field"><label>Quantity</label><input name="quantity" type="number" min="0" required></div><div class="field"><label>Unit</label><input name="unit" placeholder="kg / litres"></div><div class="field"><label>Low-stock alert</label><input name="lowStock" type="number" min="0" value="5"></div><button class="primary" type="submit">Save stock</button></form>${data.inventory.map(row=>`<p>${escapeHtml(row.name)}: <strong>${row.quantity} ${escapeHtml(row.unit)}</strong>${row.quantity<=row.lowStock?" · LOW STOCK":""}</p>`).join("")}</section>
      <section data-panel="employees" hidden><form id="employee-form" class="form-grid"><div class="field"><label>Name</label><input name="name" required></div><div class="field"><label>Role</label><select name="role"><option>Super Admin</option><option>Manager</option><option>Cashier</option><option>Kitchen Staff</option><option>General Staff</option></select></div><div class="field"><label>Password</label><input name="password" type="password" required></div><button class="primary" type="submit">Create employee</button></form>${data.employees.map(employee=>`<p><strong>${escapeHtml(employee.name)}</strong> — ${escapeHtml(employee.role)} · ${employee.active?"Active":"Disabled"}</p>`).join("")}</section>`;
    content.querySelectorAll("[data-tab]").forEach(tab=>tab.onclick=()=>{content.querySelectorAll("[data-tab]").forEach(t=>t.classList.remove("selected"));tab.classList.add("selected");content.querySelectorAll("[data-panel]").forEach(p=>p.hidden=p.dataset.panel!==tab.dataset.tab);});
    bindAdminActions(content,load);
  }catch(error){content.innerHTML=`<p>${escapeHtml(error.message)}</p>`;}};
  await load(); setInterval(load,3000);
}

function bindAdminActions(content,load){
  content.querySelectorAll("[data-status]").forEach(button=>button.onclick=async()=>{await fetch(`/api/admin/orders/${encodeURIComponent(button.dataset.number)}/status`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({status:button.dataset.status})});load();});
  content.querySelectorAll("[data-payment]").forEach(button=>button.onclick=async()=>{await fetch(`/api/admin/payments/${encodeURIComponent(button.dataset.number)}/${button.dataset.payment}`,{method:"POST"});load();});
  content.querySelector("#coupon-form")?.addEventListener("submit",async event=>{event.preventDefault();const form=new FormData(event.currentTarget);await fetch("/api/admin/coupons",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({code:form.get("code"),type:form.get("type"),value:Number(form.get("value"))})});load();});
  content.querySelector("#inventory-form")?.addEventListener("submit",async event=>{event.preventDefault();const form=new FormData(event.currentTarget);await fetch("/api/admin/inventory",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:form.get("name"),quantity:Number(form.get("quantity")),unit:form.get("unit"),lowStock:Number(form.get("lowStock"))})});load();});
  content.querySelector("#employee-form")?.addEventListener("submit",async event=>{event.preventDefault();const form=new FormData(event.currentTarget);await fetch("/api/admin/employees",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:form.get("name"),role:form.get("role"),password:form.get("password")})});load();});
}

async function renderStaff(){
  app.innerHTML=header()+`<main class="admin-grid"><h1>Staff orders</h1><div class="field" style="max-width:420px"><input id="staff-search" type="search" placeholder="Search order, customer or mobile"></div><div id="staff-orders"></div></main>`;
  bindCartButtons();
  const load=async()=>{const response=await fetch("/api/admin/orders");if(response.status===401)return app.innerHTML=header()+`<main class="track-card"><h1>Staff login required</h1><p>Open <a href="/admin">the secure admin login</a>.</p></main>`;const orders=await response.json();const query=(document.querySelector("#staff-search")?.value||"").toLowerCase();const filtered=orders.filter(order=>`${order.number} ${order.customer} ${order.mobile}`.toLowerCase().includes(query))
  ;document.querySelector("#staff-orders").innerHTML=filtered.map(order=>`<article class="order-card"><header><strong>${order.number}</strong><span>${order.status} · ${order.paymentStatus}</span></header><p>${escapeHtml(order.customer)} · ${order.mobile}</p><ul>${order.lines.map(line=>`<li>${line.quantity} × ${escapeHtml(line.name)}</li>`).join("")}</ul><div class="order-actions">${["accepted","rejected","preparing","ready","completed"].map(status=>`<button data-status="${status}" data-number="${order.number}">${status}</button>`).join("")}<button onclick="window.print()">Print bill</button></div></article>`).join("")||"<p>No matching orders.</p>";document.querySelectorAll("[data-status]").forEach(button=>button.onclick=async()=>{await fetch(`/api/admin/orders/${encodeURIComponent(button.dataset.number)}/status`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({status:button.dataset.status})});load();});};
  document.querySelector("#staff-search").oninput=load;await load();setInterval(load,3000);
}

async function renderKitchen(){
  app.innerHTML=header()+`<main class="admin-grid"><h1>Kitchen display</h1><div id="kitchen-orders" class="item-grid"></div></main>`;
  bindCartButtons();
  const load=async()=>{const response=await fetch("/api/admin/orders");if(response.status===401)return app.innerHTML=header()+`<main class="track-card"><h1>Kitchen login required</h1><p>Open <a href="/admin">staff login</a>.</p></main>`;const orders=(await response.json()).filter(order=>!["rejected","completed"].includes(order.status));document.querySelector("#kitchen-orders").innerHTML=orders.map(order=>`<article class="order-card kitchen-${order.status}"><header><strong>${order.number}</strong><span>${order.status}</span></header><p>${order.type==="dine-in"?`Table ${order.table}`:order.type}</p><ul>${order.lines.map(line=>`<li><strong>${line.quantity} × ${escapeHtml(line.name)}</strong></li>`).join("")}</ul>${order.notes?`<p><strong>Instructions:</strong> ${escapeHtml(order.notes)}</p>`:""}<div class="order-actions"><button data-status="accepted" data-number="${order.number}">Accept</button><button data-status="preparing" data-number="${order.number}">Preparing</button><button data-status="ready" data-number="${order.number}">Ready</button></div></article>`).join("")||"<p>No kitchen orders.</p>";document.querySelectorAll("[data-status]").forEach(button=>button.onclick=async()=>{await fetch(`/api/admin/orders/${encodeURIComponent(button.dataset.number)}/status`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({status:button.dataset.status})});load();});};
  await load();setInterval(load,3000);
}

async function renderAccount(){
  const account=JSON.parse(localStorage.getItem("woodveil-account")||"null");
  app.innerHTML=header()+`<main class="track-card"><h1>${account?"My account":"Customer account"}</h1>${account?`<p>Welcome, <strong>${escapeHtml(account.name)}</strong></p><button id="logout-account" class="secondary" type="button">Logout</button>`:`<form id="account-form" class="form-grid"><div class="field"><label>Name</label><input name="name" required minlength="2"></div><div class="field"><label>Mobile</label><input name="mobile" required inputmode="tel"></div><button class="primary" type="submit">Register / login</button></form>`}<h2>Recent order</h2><p id="account-last">${localStorage.getItem("woodveil-last-order")||"No order placed yet"}</p></main>`;
  bindCartButtons();
  document.querySelector("#account-form")?.addEventListener("submit",event=>{event.preventDefault();const form=new FormData(event.currentTarget);localStorage.setItem("woodveil-account",JSON.stringify({name:String(form.get("name")).trim(),mobile:String(form.get("mobile")).replace(/\D/g,"").slice(-10)}));renderAccount();});
  document.querySelector("#logout-account")?.addEventListener("click",()=>{localStorage.removeItem("woodveil-account");renderAccount();});
}

async function renderPos(){
  await loadMenu();
  let posCart=[];
  app.innerHTML=header()+`<main class="admin-grid"><div class="dashboard-head"><div><p class="eyebrow">Counter</p><h1>Point of Sale</h1></div><strong id="pos-invoice">WV-POS-${Date.now().toString().slice(-6)}</strong></div><div class="pos-grid"><section class="pos-menu">${menu.items.map(item=>`<button class="pos-item" data-pos="${item.id}" ${item.available?"":"disabled"}><strong>${escapeHtml(item.name)}</strong><span>${money(item.price)}</span></button>`).join("")}</section><aside class="track-card pos-bill"><h2>Current bill</h2><div id="pos-lines"></div><div class="field"><label>Coupon</label><input id="pos-coupon" placeholder="Optional"></div><div class="field"><label>GST</label><select id="pos-gst"><option value="0">No GST</option><option value="5">5%</option><option value="18">18%</option></select></div><strong id="pos-total"></strong><div class="choice-row" style="margin-top:12px"><button class="choice selected" data-pos-payment="cash">Cash</button><button class="choice" data-pos-payment="upi">UPI</button></div><button id="pos-create" class="primary" style="margin-top:12px">Create invoice</button></aside></div></main>`;
  let payment="cash";
  const refresh=()=>{const subtotal=posCart.reduce((sum,line)=>sum+line.price*line.quantity,0);const gst=Math.round(subtotal*Number(document.querySelector("#pos-gst").value)/100);document.querySelector("#pos-lines").innerHTML=posCart.map(line=>`<div class="line-row"><strong>${escapeHtml(line.name)} × ${line.quantity}</strong><div class="qty"><button data-pos-minus="${line.id}">−</button><button data-pos-plus="${line.id}">+</button></div></div>`).join("")||"<p>Bill is empty.</p>";document.querySelector("#pos-total").textContent=`Subtotal ${money(subtotal)} · GST ${money(gst)} · Total ${money(subtotal+gst)}`;document.querySelectorAll("[data-pos-minus]").forEach(b=>b.onclick=()=>{const line=posCart.find(x=>x.id===b.dataset.posMinus);line.quantity--;if(line.quantity<=0)posCart=posCart.filter(x=>x.id!==line.id);refresh();});document.querySelectorAll("[data-pos-plus]").forEach(b=>b.onclick=()=>{const line=posCart.find(x=>x.id===b.dataset.posPlus);line.quantity++;refresh();});};
  document.querySelectorAll("[data-pos]").forEach(button=>button.onclick=()=>{const item=menu.items.find(x=>x.id===button.dataset.pos);const line=posCart.find(x=>x.id===item.id);if(line)line.quantity++;else posCart.push({id:item.id,name:item.name,price:item.price,quantity:1});refresh();});
  document.querySelectorAll("[data-pos-payment]").forEach(button=>button.onclick=()=>{document.querySelectorAll("[data-pos-payment]").forEach(b=>b.classList.remove("selected"));button.classList.add("selected");payment=button.dataset.posPayment;});
  document.querySelector("#pos-gst").onchange=refresh;
  document.querySelector("#pos-create").onclick=async()=>{if(!posCart.length)return toast("Add at least one item");  const response=await fetch("/api/orders",{method:"POST",headers:{"Content-Type":"application/json","Idempotency-Key":crypto.randomUUID()},body:JSON.stringify({customer:"POS Customer",mobile:"9999999999",type:"takeaway",paymentMethod:payment==="cash"?"counter":"upi",gstRate:Number(document.querySelector("#pos-gst").value),coupon:String(document.querySelector("#pos-coupon").value||"").trim(),lines:posCart.map(line=>({itemId:line.id,quantity:line.quantity}))})});const order=await response.json();if(!response.ok)return toast(order.error||"Could not create invoice");toast(`Invoice ${order.number} created`);posCart=[];refresh();if(payment==="cash")window.print();};
  refresh();
}

function escapeHtml(value) { const el=document.createElement("div"); el.textContent=String(value); return el.innerHTML; }

async function route() {
  const path = location.pathname.replace(/\/+$/,"") || "/";
  if (path === "/menu") return renderMenu();
  if (path === "/order") return renderTracking();
  if (path === "/admin") return renderAdmin();
  if (path === "/staff") return renderStaff();
  if (path === "/kitchen") return renderKitchen();
  if (path === "/pos") return renderPos();
  if (path === "/account") return renderAccount();
  app.innerHTML = header() + `<main><section class="menu-hero dark"><div class="shell"><p>Woodveil Café</p><h1>Made fresh. Served warmly.</h1><a class="cart-button" href="/menu" style="display:inline-block;text-decoration:none;margin-top:12px">Browse menu</a></div></section><section class="specialties"><div class="shell"><p class="eyebrow">Wood-fired favourites</p><h2>Our specialty pizzas</h2><div class="specialty-grid">${[
    ["casa-margherita","Casa Margherita","Our classic tomato, mozzarella and basil pizza"],
    ["paneer-tikka-pizza","Paneer Tikka Pizza","Smoky paneer, capsicum and onion"],
    ["chicken-tikka-pizza","Chicken Tikka Pizza","Tender chicken tikka with mozzarella"]
  ].map(([id,name,detail])=>{const item=menu?.items?.find(i=>i.id===id)||{photo:id,price:id==="casa-margherita"?200:id==="paneer-tikka-pizza"?260:280};return `<article class="specialty-card"><img src="/img/${item.photo}.jpg" alt="${name}"><div><span>House favourite</span><h3>${name}</h3><p>${detail}</p><div class="specialty-buy"><strong>${money(item.price)}</strong><a class="cart-button" href="/menu" style="text-decoration:none;padding:10px 16px">View menu</a></div></div></article>`}).join("")}</div></div></section></main>`;
  bindCartButtons();
}

window.addEventListener("popstate", route);
document.addEventListener("click", event => {
  const link = event.target.closest("a[href^='/']");
  if (link && !link.hasAttribute("download") && !event.ctrlKey && !event.metaKey) { event.preventDefault(); history.pushState({}, "", link.getAttribute("href")); route(); }
});
route();
