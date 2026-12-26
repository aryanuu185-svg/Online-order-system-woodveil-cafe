import { getStore } from "@netlify/blobs";
import { readFileSync } from "node:fs";
import crypto from "node:crypto";

const menu = JSON.parse(readFileSync(new URL("../public/menu.json", import.meta.url), "utf8"));
const itemMap = new Map(menu.items.map(item => [item.id, item]));

function json(status, body, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers },
  });
}

function store() {
  return getStore("woodveil-cafe");
}

async function getOrder(number) {
  return (await store().get(`order:${number}`, { type: "json" })) || null;
}

async function saveOrder(order) {
  await store().setJSON(`order:${order.number}`, order);
  await store().setJSON(`idempotency:${order.idempotency}`, order.number);
}

function randomToken(length = 3) {
  return crypto.randomBytes(length).toString("hex").toUpperCase();
}

function nextOrderNumber() {
  return `WV-${new Date().getFullYear().toString().slice(-2)}-${randomToken(4)}`;
}

function hmac(value, secret) {
  return crypto.createHmac("sha256", secret).update(value).digest("hex");
}

function staffAuthenticated(request) {
  if (!process.env.STAFF_PASSWORD) return false;
  const cookie = request.headers.get("cookie") || "";
  const match = cookie.match(/(?:^|;\s*)woodveil_staff=([^;]+)/);
  if (!match) return false;
  const [signature, timestamp] = decodeURIComponent(match[1]).split(".");
  if (!signature || !timestamp) return false;
  if (Date.now() - Number(timestamp) > 12 * 60 * 60 * 1000) return false;
  const expected = hmac(timestamp, process.env.STAFF_PASSWORD);
  if (signature.length !== expected.length) return false;
  return crypto.timingSafeEqual(
    Buffer.from(signature),
    Buffer.from(expected),
  );
}

function validateOrder(body) {
  const customer = String(body.customer || "").trim();
  const mobile = String(body.mobile || "").replace(/[\s-]/g, "").replace(/^(\+?91|0)/, "");
  if (customer.length < 2 || customer.length > 60) throw new Error("Enter a valid customer name");
  if (!/^[6-9]\d{9}$/.test(mobile)) throw new Error("Enter a valid 10-digit mobile number");
  const email = String(body.email || "").trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email address");
  if (!["dine-in", "takeaway", "delivery"].includes(body.type)) throw new Error("Choose dine-in, takeaway or delivery");
  if (body.type === "dine-in" && !/^T[0-9]{1,2}$/i.test(String(body.table || "").trim())) throw new Error("Enter a valid table number");
  if (body.type === "delivery" && String(body.address || "").trim().length < 8) throw new Error("Enter a valid delivery address");
  if (!["upi", "counter"].includes(body.paymentMethod)) throw new Error("Choose a payment method");
  if (!Array.isArray(body.lines) || body.lines.length === 0) throw new Error("Cart is empty");

  const lines = body.lines.map(line => {
    const item = itemMap.get(String(line.itemId));
    const quantity = Number(line.quantity);
    if (!item || !item.available || !Number.isInteger(quantity) || quantity < 1 || quantity > 20) throw new Error("Cart contains an invalid item");
    return { itemId:item.id, name:item.name, quantity, price:item.price, total:item.price * quantity };
  });
  const total = lines.reduce((sum, line) => sum + line.total, 0);
  const couponDiscount = Math.min(Math.max(Number(body.couponDiscount || 0),0),total);
  const gstRate = [0,5,18].includes(Number(body.gstRate)) ? Number(body.gstRate) : 0;
  const discountedSubtotal = Math.max(0,total - couponDiscount);
  const gst = Math.round(discountedSubtotal * gstRate / 100);
  const discountedTotal = discountedSubtotal + gst;
  return {
    customer,
    mobile,
    email,
    type: body.type,
    table: body.type === "dine-in" ? `T${String(body.table).replace(/^\D*/, "").padStart(2, "0")}` : null,
    address: body.type === "delivery" ? String(body.address).trim().slice(0,300) : null,
    notes: String(body.notes || "").trim().slice(0, 300),
    coupon: String(body.coupon || "").trim().slice(0,30).toUpperCase(),
    couponDiscount,
    paymentMethod: body.paymentMethod,
    lines,
    subtotal: total,
    gstRate,
    gst,
    total: discountedTotal,
  };
}

function orderText(order) {
  const lines = order.lines.map(line => `- ${line.name} × ${line.quantity} — ₹${line.total}`).join("\n");
  return [
    `NEW WOODVEIL CAFÉ ORDER ${order.number}`,
    `Time: ${order.createdAt}`,
    `Customer: ${order.customer}`,
    `Phone: ${order.mobile}`,
    `Order type: ${order.type === "dine-in" ? `Dine-in table ${order.table}` : "Takeaway"}`,
    "", "Items:", lines,
    "", `Subtotal: ₹${order.subtotal}`,
    `Total: ₹${order.total}`,
    `Payment method: ${order.paymentMethod === "upi" ? "UPI" : "Pay at Counter"}`,
    `Payment status: ${order.paymentStatus}`,
  ].join("\n");
}

async function sendNotifications(order) {
  const text = orderText(order);
  const errors = [];

  if (process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_ACCESS_TOKEN) {
    try {
      const recipient = process.env.WHATSAPP_RECIPIENT || "919769555969";
      const version = process.env.WHATSAPP_API_VERSION || "v23.0";
      await fetch(`https://graph.facebook.com/${version}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({ messaging_product:"whatsapp", to:recipient, type:"text", text:{body:text} }),
      }).then(async response => { if (!response.ok) throw new Error(await response.text()); });
    } catch (error) { errors.push(`WhatsApp: ${error.message}`); }
  }

  if (process.env.RESEND_API_KEY) {
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method:"POST",
        headers:{ Authorization:`Bearer ${process.env.RESEND_API_KEY}`, "Content-Type":"application/json" },
        body:JSON.stringify({
          from: process.env.NOTIFICATION_FROM || "Woodveil Café <onboarding@resend.dev>",
          to:[process.env.NOTIFICATION_EMAIL || "aryanuu185@gmail.com"],
          subject:`New order ${order.number}`,
          text,
          html:`<pre>${text.replace(/&/g,"&amp;").replace(/</g,"&lt;")}</pre>`,
        }),
      });
      if (!response.ok) throw new Error(await response.text());
    } catch (error) { errors.push(`Email: ${error.message}`); }
  }
  if (errors.length) console.error(errors.join("; "));
}

async function createRazorpayOrder(order) {
  if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) throw new Error("Secure Razorpay gateway is not configured");
  const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");
  const response = await fetch("https://api.razorpay.com/v1/orders", {
    method:"POST",
    headers:{ Authorization:`Basic ${auth}`, "Content-Type":"application/json" },
    body:JSON.stringify({ amount:Math.round(order.total * 100), currency:"INR", receipt:order.number, notes:{orderNumber:order.number} }),
  });
  if (!response.ok) throw new Error(`Razorpay order creation failed: ${await response.text()}`);
  const gatewayOrder = await response.json();
  order.gatewayOrderId = gatewayOrder.id;
  await saveOrder(order);
  return { keyId:process.env.RAZORPAY_KEY_ID, gatewayOrderId:gatewayOrder.id, amount:gatewayOrder.amount };
}

export default async request => {
  const url = new URL(request.url);
  const parts = url.pathname.split("/").filter(Boolean);
  const apiIndex = parts.indexOf("api");
  const path = apiIndex >= 0 ? "/" + parts.slice(apiIndex + 1).join("/") : url.pathname;
  const method = request.method;

  if (path === "/orders" && method === "POST") {
    try {
      const body = await request.json();
      const idempotency = String(request.headers.get("Idempotency-Key") || body.idempotency || "").slice(0, 100);
      if (!idempotency) return json(400, { error:"Missing idempotency key" });
      const existingNumber = await store().get(`idempotency:${idempotency}`, { type:"json" });
      if (existingNumber) {
        const existing = await getOrder(existingNumber);
        if (existing) return json(200, existing);
      }
      const validated = validateOrder(body);
      if (validated.coupon) {
        const coupons = (await store().get("coupons", {type:"json"})) || [];
        const coupon = coupons.find(row => row.active && row.code === validated.coupon);
        if (!coupon) validated.coupon = "";
        else {
          const discount = coupon.type === "fixed" ? coupon.value : Math.round(validated.subtotal * coupon.value / 100);
          validated.couponDiscount = Math.min(discount,validated.subtotal);
          const net = Math.max(0,validated.subtotal-validated.couponDiscount);
          validated.gst = Math.round(net * (validated.gstRate || 0) / 100);
          validated.total = net + validated.gst;
        }
      } else validated.couponDiscount = 0;
      const order = { number:nextOrderNumber(), ...validated, status:"received", paymentStatus:"Pending", createdAt:new Date().toISOString(), idempotency };
      await saveOrder(order);
      await sendNotifications(order);
      return json(201, order);
    } catch (error) { return json(400, { error:error.message }); }
  }

  if (path.startsWith("/orders/track/") && method === "GET") {
    const number = decodeURIComponent(path.split("/").pop());
    const order = await getOrder(number);
    if (!order) return json(404, { error:"Order not found" });
    return json(200, {
      number:order.number, customer:order.customer, status:order.status, paymentStatus:order.paymentStatus,
      type:order.type, table:order.table, createdAt:order.createdAt,
    });
  }

  if (path === "/payment/razorpay-order" && method === "POST") {
    try {
      const { orderNumber } = await request.json();
      const order = await getOrder(orderNumber);
      if (!order) return json(404,{error:"Order not found"});
      if (order.paymentStatus === "Paid") return json(200,{paid:true});
      return json(200, await createRazorpayOrder(order));
    } catch (error) { return json(400,{error:error.message}); }
  }

  if (path === "/payment/razorpay-verify" && method === "POST") {
    try {
      const body = await request.json();
      const order = await getOrder(body.orderNumber);
      if (!order) return json(404,{error:"Order not found"});
      if (!process.env.RAZORPAY_KEY_SECRET) return json(503,{error:"Payment gateway is not configured"});
      const signatureInput = `${body.razorpay_order_id}|${body.razorpay_payment_id}`;
      const expected = crypto.createHmac("sha256", process.env.RAZORPAY_KEY_SECRET).update(signatureInput).digest("hex");
      if (!body.razorpay_signature || body.razorpay_signature.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(body.razorpay_signature))) return json(400,{error:"Payment signature verification failed"});
      order.paymentStatus = "Paid";
      order.paymentReference = body.razorpay_payment_id;
      order.gatewayOrderId = body.razorpay_order_id;
      await saveOrder(order);
      await sendNotifications(order);
      return json(200,{paymentStatus:"Paid"});
    } catch (error) { return json(400,{error:error.message}); }
  }

  if (path === "/admin/login" && method === "POST") {
    const password = request.headers.get("authorization")?.replace(/^Bearer\s+/i,"") || "";
    if (!process.env.STAFF_PASSWORD || password !== process.env.STAFF_PASSWORD) return json(401,{error:"Invalid password"});
    const timestamp = String(Date.now());
    const signature = hmac(timestamp, process.env.STAFF_PASSWORD);
    const cookie = `woodveil_staff=${encodeURIComponent(`${signature}.${timestamp}`)}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=43200`;
    return json(200,{ok:true},{"Set-Cookie":cookie});
  }

  if (path === "/admin/orders" && method === "GET") {
    if (!staffAuthenticated(request)) return json(401,{error:"Unauthorized"});
    const { blobs } = await store().list({prefix:"order:"});
    const orders = [];
    for (const blob of blobs) {
      const order = await getOrder(blob.key.replace(/^order:/,""));
      if (order) orders.push(order);
    }
    orders.sort((a,b) => b.createdAt.localeCompare(a.createdAt));
    return json(200,orders);
  }

  const statusMatch = path.match(/^\/admin\/orders\/([^/]+)\/status$/);
  if (statusMatch && method === "PATCH") {
    if (!staffAuthenticated(request)) return json(401,{error:"Unauthorized"});
    const number = decodeURIComponent(statusMatch[1]);
    const order = await getOrder(number);
    if (!order) return json(404,{error:"Order not found"});
    const { status } = await request.json();
    if (!["accepted","rejected","preparing","ready","completed"].includes(status)) return json(400,{error:"Invalid status"});
    if (order.status === "completed" || order.status === "rejected") return json(400,{error:"Final order status cannot be changed"});
    order.status = status;
    if (status === "completed") {
      const inventory = (await store().get("inventory", {type:"json"})) || [];
      for (const line of order.lines || []) {
        const item = itemMap.get(line.itemId);
        if (!item) continue;
        const ingredients = item.categoryId === "cold-coffee" || item.categoryId === "hot-drinks" || item.categoryId === "milkshakes"
          ? ["Milk","Sugar"]
          : item.categoryId === "pizza" ? ["Pizza base"] : [];
        for (const ingredient of ingredients) {
          const stock = inventory.find(row => row.name?.toLowerCase() === ingredient.toLowerCase());
          if (stock) stock.quantity = Math.max(0,Number(stock.quantity||0)-Number(line.quantity||1));
        }
      }
      await store().setJSON("inventory",inventory);
    }
    await saveOrder(order);
    return json(200,order);
  }

  if (path === "/admin/overview" && method === "GET") {
    if (!staffAuthenticated(request)) return json(401,{error:"Unauthorized"});
    const { blobs } = await store().list({prefix:"order:"});
    const orders = [];
    for (const blob of blobs) {
      const order = await getOrder(blob.key.replace(/^order:/,""));
      if (order) orders.push(order);
    }
    const paid = orders.filter(order => ["Paid","Verified"].includes(order.paymentStatus));
    const totalRevenue = paid.reduce((sum, order) => sum + Number(order.total || 0), 0);
    const today = new Date().toISOString().slice(0,10);
    const dailyRevenue = paid.filter(order => order.createdAt?.slice(0,10) === today).reduce((sum, order) => sum + Number(order.total || 0), 0);
    const inventory = (await store().get("inventory", {type:"json"})) || [];
    const coupons = (await store().get("coupons", {type:"json"})) || [];
    const employees = (await store().get("employees", {type:"json"})) || [];
    return json(200,{
      totalRevenue,dailyRevenue,totalOrders:orders.length,pendingOrders:orders.filter(order => !["completed","rejected"].includes(order.status)).length,
      completedOrders:orders.filter(order => order.status === "completed").length,orders,inventory,coupons,employees,
    });
  }

  if (path === "/admin/inventory" && method === "POST") {
    if (!staffAuthenticated(request)) return json(401,{error:"Unauthorized"});
    const body = await request.json();
    const inventory = (await store().get("inventory", {type:"json"})) || [];
    const index = inventory.findIndex(row => row.id === body.id);
    if (index >= 0) inventory[index] = {...inventory[index], ...body};
    else inventory.push({id:body.id || crypto.randomUUID(),name:String(body.name||""),unit:String(body.unit||"units"),quantity:Number(body.quantity||0),lowStock:Number(body.lowStock||5)});
    await store().setJSON("inventory",inventory);
    return json(200,{inventory});
  }

  if (path === "/admin/coupons" && method === "POST") {
    if (!staffAuthenticated(request)) return json(401,{error:"Unauthorized"});
    const body = await request.json();
    const coupons = (await store().get("coupons", {type:"json"})) || [];
    const coupon = {code:String(body.code||"").trim().toUpperCase(),type:body.type==="fixed"?"fixed":"percent",value:Number(body.value||0),active:body.active!==false};
    const index = coupons.findIndex(row => row.code === coupon.code);
    if (index >= 0) coupons[index] = coupon; else coupons.push(coupon);
    await store().setJSON("coupons",coupons);
    return json(200,{coupons});
  }

  if (path === "/coupons/validate" && method === "POST") {
    const {code,subtotal} = await request.json();
    const coupons = (await store().get("coupons", {type:"json"})) || [];
    const coupon = coupons.find(row => row.active && row.code === String(code||"").trim().toUpper());
    if (!coupon) return json(404,{error:"Invalid coupon"});
    const discount = coupon.type === "fixed" ? coupon.value : Math.round(Number(subtotal||0) * coupon.value / 100);
    return json(200,{code:coupon.code,discount:Math.min(discount,Number(subtotal||0))});
  }

  if (path === "/admin/employees" && method === "POST") {
    if (!staffAuthenticated(request)) return json(401,{error:"Unauthorized"});
    const body = await request.json();
    const employees = (await store().get("employees", {type:"json"})) || [];
    const employee = {id:crypto.randomUUID(),name:String(body.name||""),role:String(body.role||"General Staff"),active:body.active!==false,password:String(body.password||""),activity:[]};
    employees.push(employee);
    await store().setJSON("employees",employees);
    return json(200,{employee:{...employee,password:undefined}});
  }

  if (path === "/payments/manual-submit" && method === "POST") {
    const {orderNumber,reference,method} = await request.json();
    const order = await getOrder(orderNumber);
    if (!order) return json(404,{error:"Order not found"});
    if (!reference) return json(400,{error:"Payment reference is required"});
    order.paymentStatus = "Submitted";
    order.paymentReference = String(reference).slice(0,100);
    order.paymentMethod = method || "upi";
    await saveOrder(order);
    return json(200,{paymentStatus:"Submitted"});
  }

  if (path.startsWith("/admin/payments/") && method === "POST") {
    if (!staffAuthenticated(request)) return json(401,{error:"Unauthorized"});
    const parts = path.split("/");
    const number = decodeURIComponent(parts[3]);
    const action = parts[4];
    const order = await getOrder(number);
    if (!order) return json(404,{error:"Order not found"});
    if (action === "verify") order.paymentStatus = "Verified";
    else if (action === "fail") order.paymentStatus = "Failed";
    else if (action === "refund") order.paymentStatus = "Refunded";
    else return json(400,{error:"Invalid payment action"});
    await saveOrder(order);
    return json(200,order);
  }

  if (path === "/admin/menu" && method === "PATCH") {
    if (!staffAuthenticated(request)) return json(401,{error:"Unauthorized"});
    const {itemId,changes} = await request.json();
    const customMenu = (await store().get("menu-overrides", {type:"json"})) || {};
    customMenu[itemId] = {...(customMenu[itemId]||{}),...changes};
    await store().setJSON("menu-overrides",customMenu);
    return json(200,{ok:true});
  }

  if (path === "/admin/report" && method === "GET") {
    if (!staffAuthenticated(request)) return json(401,{error:"Unauthorized"});
    const { blobs } = await store().list({prefix:"order:"});
    const orders = [];
    for (const blob of blobs) {
      const order = await getOrder(blob.key.replace(/^order:/,""));
      if (order) orders.push(order);
    }
    const rows = [["Order","Date","Customer","Mobile","Type","Status","Payment","Total"],...orders.map(order => [order.number,order.createdAt,order.customer,order.mobile,order.type,order.status,order.paymentStatus,order.total])];
    const csv = rows.map(row => row.map(value => `"${String(value??"").replace(/"/g,'""')}"`).join(",")).join("\n");
    return new Response(csv,{headers:{"Content-Type":"text/csv","Content-Disposition":"attachment; filename=woodveil-sales.csv"}});
  }

  return json(404,{error:"Not found"});
}
