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
  <nav class="nav"><a href="/menu">Menu</a><a href="/order">Track order</a><button class="cart-button" type="button" data-open-cart>Cart (${cartCount()})</button></nav></header>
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
  <fieldset><legend><strong>How are you eating?</strong></legend><div class="choice-row"><button class="choice selected" type="button" data-eat="dine-in">Dine in</button><button class="choice" type="button" data-eat="takeaway">Takeaway</button></div></fieldset>
  <div class="field" id="table-field"><label for="table">Table number</label><input id="table" name="table" placeholder="T03" required></div>
  <div class="field"><label for="notes">Special instructions (optional)</label><textarea id="notes" name="notes" maxlength="300" rows="3"></textarea></div>
  <fieldset><legend><strong>Payment</strong></legend><label class="payment-box" style="display:block"><input type="radio" name="payment" value="upi" checked> Pay with UPI</label><label class="payment-box" style="display:block"><input type="radio" name="payment" value="counter"> Pay at Counter</label></fieldset>
  </div></div><div class="drawer-footer"><div style="display:flex;justify-content:space-between;margin-bottom:12px"><strong>To pay</strong><strong>${money(cartTotal())}</strong></div><button class="primary" type="submit">Place order</button></div></form>`;
  backdrop.querySelector("[data-close-cart]").onclick = closeCart;
  let eat = "dine-in";
  backdrop.querySelectorAll("[data-eat]").forEach(button => button.onclick = () => {
    backdrop.querySelectorAll("[data-eat]").forEach(b => b.classList.remove("selected"));
    button.classList.add("selected"); eat = button.dataset.eat;
    document.querySelector("#table-field").style.display = eat === "dine-in" ? "block" : "none";
    document.querySelector("#table").required = eat === "dine-in";
  });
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
  app.innerHTML = header() + `<main class="track-card"><p>Order <strong>${order.number}</strong></p><h1>Pay ₹${order.total.toFixed(2)}</h1>
  <div class="payment-box"><strong>UPI ID</strong><br><code>aryanuu185@oksbi</code><br><small>Payment status: Pending until verified</small></div>
  <a class="primary" style="display:grid;place-content:center;text-decoration:none;margin-top:14px" href="${intent}">Open UPI app</a>
  <button class="secondary" id="pay-gateway" type="button">Pay securely in browser</button>
  <a class="secondary" style="display:grid;place-content:center;text-decoration:none" href="/order?number=${encodeURIComponent(order.number)}">Continue to tracking</a></main>`;
  bindCartButtons();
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
  app.innerHTML = header().replace('<nav class="nav">','<nav class="nav">').replace('<a href="/menu">Menu</a>', '<a href="/menu">Menu</a><a href="/admin">Admin</a>') + `<main class="admin-grid"><div class="track-card" id="admin-login"><h1>Staff login</h1><form id="staff-login" class="form-grid"><div class="field"><label>Password</label><input type="password" name="password" required></div><button class="primary" type="submit">Login</button></form></div><div id="admin-content"></div></main>`;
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
  const load=async()=>{try{const response=await fetch("/api/admin/orders");if(response.status===401) throw new Error("Please login again");const orders=await response.json();content.innerHTML=`<h1>Incoming orders</h1>`+(orders.map(order=>`<article class="order-card"><header><div><strong>${order.number}</strong><br>${escapeHtml(order.customer)} · ${order.mobile}</div><div>${order.status}<br><small>${order.paymentStatus}</small></div></header><p>${order.type==="dine-in"?`Table ${order.table}`:"Takeaway"}</p><ul>${order.lines.map(line=>`<li>${line.quantity} × ${escapeHtml(line.name)} — ${money(line.total)}</li>`).join("")}</ul><strong>Total ${money(order.total)}</strong><div class="order-actions">${["accepted","rejected","preparing","ready","completed"].map(status=>`<button data-status="${status}" data-number="${order.number}">${status[0].toUpperCase()+status.slice(1)}</button>`).join("")}</div></article>`).join("")||"<p>No orders yet.</p>");content.querySelectorAll("[data-status]").forEach(button=>button.onclick=async()=>{const response=await fetch(`/api/admin/orders/${encodeURIComponent(button.dataset.number)}/status`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({status:button.dataset.status})});if(!response.ok)alert("Could not update order");else load();});}catch(error){content.innerHTML=`<p>${escapeHtml(error.message)}</p>`;}};
  await load(); setInterval(load,3000);
}

function escapeHtml(value) { const el=document.createElement("div"); el.textContent=String(value); return el.innerHTML; }

async function route() {
  const path = location.pathname.replace(/\/+$/,"") || "/";
  if (path === "/menu") return renderMenu();
  if (path === "/order") return renderTracking();
  if (path === "/admin") return renderAdmin();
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
