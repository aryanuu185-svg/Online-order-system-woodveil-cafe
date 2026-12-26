import { getStore } from "@netlify/blobs";
import crypto from "node:crypto";

export default async request => {
  if (request.method !== "POST") return new Response("Method not allowed", { status:405 });
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return new Response("Webhook secret not configured", { status:503 });
  const raw = await request.text();
  const signature = request.headers.get("x-razorpay-signature") || "";
  const expected = crypto.createHmac("sha256", secret).update(raw).digest("hex");
  if (signature.length !== expected.length) return new Response("Invalid signature", { status:400 });
  if (!crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature))) return new Response("Invalid signature", { status:400 });

  const event = JSON.parse(raw);
  if (event.event !== "payment.captured") return new Response("Ignored", { status:200 });
  const payment = event.payload?.payment?.entity;
  const orderNumber = payment?.notes?.orderNumber;
  if (!orderNumber) return new Response("Missing order reference", { status:400 });
  const store = getStore("woodveil-cafe");
  const order = await store.get(`order:${orderNumber}`, { type:"json" });
  if (!order) return new Response("Order not found", { status:404 });
  if (payment.status === "captured") {
    order.paymentStatus = "Paid";
    order.paymentReference = payment.id;
    await store.setJSON(`order:${orderNumber}`, order);
  }
  return new Response("OK", { status:200 });
}
