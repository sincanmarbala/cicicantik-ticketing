# Eventora Ticketing (Node.js + Express + MySQL)

Dark modern event ticketing starter: event listing, customer registration/login, orders, QRIS proof upload, admin event management, payment review, digital QR tickets and check-in API.

## Prerequisites
- Node.js 18+
- MySQL 8+
- npm

## Setup
1. Create database/schema:
   ```bash
   mysql -u root -p < database/schema.sql
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Copy `.env.example` to `.env`; configure database and JWT secret. Set admin credentials.
4. Replace `public/assets/qris-placeholder.svg` with your real QRIS merchant code/image, or set `QRIS_IMAGE_URL` to the payment provider image URL.
5. Start:
   ```bash
   npm run dev
   ```
6. Open http://localhost:3000. Admin credentials come from `.env` (seeded on first startup).

## QRIS payment flow
This starter uses a static merchant QRIS image and manual proof submission. Admin approves/rejects payment in the admin panel. It is **not** a dynamic QRIS integration and does not confirm settlement automatically. For production dynamic payments, integrate a licensed Indonesian payment gateway (for example Midtrans, Xendit, or another provider) and verify webhook signatures server-side.

## Main API
- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- `GET /api/events`, `GET /api/events/:id`
- `POST /api/orders` (auth)
- `POST /api/orders/:id/payment-proof` (auth multipart field `proof`)
- `GET /api/orders/mine/list` (auth)
- `GET /api/orders/:id/tickets` (auth, paid orders)
- Admin auth required:
  - `GET /api/admin/stats`
  - `GET/POST /api/admin/events`
  - `PUT/DELETE /api/admin/events/:id` (delete archives)
  - `POST /api/admin/events/:id/ticket-types`
  - `GET /api/admin/orders`
  - `PATCH /api/admin/orders/:id/status`
  - `POST /api/admin/check-in` JSON `{ "ticket_code": "..." }`

## Production checklist
- Use HTTPS, a strong random `JWT_SECRET`, and rotate default admin credentials.
- Use managed secrets; don't commit `.env`.
- Add email confirmations and password reset.
- Integrate gateway payment API and signed webhook handling; never trust client status.
- Add order expiration job that releases ticket inventory, idempotency keys, audit logs and transactional stock reservation.
- Use object storage for receipts and images; scan uploads and restrict access to payment proofs.
- Configure CORS to exact site origin, request logging, monitoring, backups, and security headers (Helmet).
- Add admin user management and granular permissions.
- Confirm legal, tax, event organizer and consumer-protection requirements before launch.

## Notes
This is a working starter scaffold, not a production-certified payment platform. QR ticket codes are generated uniquely; entry check-in API only accepts tickets from paid orders.
