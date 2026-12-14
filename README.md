# WedPlan — Wedding Planning Platform (Server)

Backend API server for **WedPlan**, built with Express.js, TypeScript, MongoDB, Better Auth, JWT role verification, and Stripe Checkout with verified webhooks.

## Key Features

- **Authentication & Authorization**: Better Auth (Email/Password + Google OAuth) paired with JWT token verification and server-side role middleware (`customer`, `vendor`, `admin`).
- **Service Catalog**: Public search, category/location filtering, and price sorting (`asc`/`desc`), plus Vendor CRUD with Free Plan 3-active-service limits.
- **Booking Workflow**: Duplicate & self-booking prevention, customer cancellation for pending requests, and vendor Accept/Reject processing.
- **Admin Moderation**: User search/filter/block-unblock, service approval/rejection/deletion, and read-only Stripe transaction ledger.
- **Stripe Payments**: Checkout Session creation for Premium upgrades and raw-body Stripe webhook signature verification before activating Premium access.

## Technology Stack

- **Runtime & Framework**: Node.js, Express.js 5, TypeScript
- **Database**: MongoDB (`mongodb` driver)
- **Authentication**: Better Auth + `jsonwebtoken`
- **Payments**: Stripe (`stripe`)
- **Validation**: Zod

## Installation & Local Setup

1. Clone the repository:
   ```bash
   git clone https://github.com/sm-sayem-hossain/Assignment9-PRB14-server.git
   cd Assignment9-PRB14-server
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Copy `.env.example` to `.env` and fill in your MongoDB, Better Auth, Google OAuth, and Stripe credentials.

4. Seed the admin account and initial approved wedding services:
   ```bash
   npm run seed
   ```

5. Start the development server:
   ```bash
   npm run dev
   ```
   The server runs at [http://localhost:5000](http://localhost:5000).

## Links

- **Server Repository**: [Assignment9-PRB14-server](https://github.com/sm-sayem-hossain/Assignment9-PRB14-server)
- **Client Repository**: [Assignment9-PRB14](https://github.com/sm-sayem-hossain/Assignment9-PRB14)
- **Live Website**: [https://assignment9-prb14.vercel.app](https://assignment9-prb14.vercel.app)
- **Live API Server**: [https://assignment9-prb14-server.vercel.app](https://assignment9-prb14-server.vercel.app)
