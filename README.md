# Woodveil Café

This repository contains the preserved Woodveil Café menu and a Netlify-hosted ordering backend.

## Local development

```bash
npm install
npm run dev
```

Copy `.env.example` to `.env` and configure the services you want to enable.

## Environment variables

- `STAFF_PASSWORD`: required to log in to `/admin`.
- `RESEND_API_KEY`, `NOTIFICATION_FROM`, `NOTIFICATION_EMAIL`: secure email notifications.
- `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_RECIPIENT`: WhatsApp Cloud API notifications.
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`: secure UPI/card gateway verification.

The direct UPI payment intent uses `aryanuu185@oksbi`. It keeps payment status as `Pending`; it is marked `Paid` only after a verified Razorpay signature or webhook. Configure the Razorpay webhook URL as:

```text
https://your-site.netlify.app/webhooks/razorpay
```

## Staff dashboard

Open `/admin`, enter `STAFF_PASSWORD`, and accept, reject, or move orders through Preparing, Ready, and Completed.

## Data

Orders are stored in Netlify Blobs. Menu items and photographs in `public/menu.json` and `public/img` preserve the existing live menu.