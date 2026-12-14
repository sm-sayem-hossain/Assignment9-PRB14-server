# WedPlan: Wedding Planning Platform (Server)

Backend API server for WedPlan, built with Express.js, TypeScript, MongoDB, Better Auth, JWT role verification, and Stripe Checkout with verified webhooks.

## Important Features

* **Authentication and Authorization**: Better Auth (Email, Password, and Google OAuth) paired with JWT token verification and server side role middleware for Customer, Vendor, and Admin access.
* **Service Catalog API**: Public search, category and location filtering, and price sorting, alongside Vendor CRUD operations and Free plan limits of up to 3 active services.
* **Booking Workflow API**: Duplicate and self booking prevention, customer cancellation for pending requests, and vendor Accept or Reject status transitions.
* **Admin Moderation API**: User search, filtering, and block controls, service approval and rejection workflows, and a read only Stripe transaction ledger.
* **Stripe Payments and Webhooks**: Checkout Session creation for Premium upgrades and raw body Stripe webhook signature verification before activating Premium access.

## Technology Stack

* **Runtime and Framework**: Node.js, Express.js 5, TypeScript
* **Database**: MongoDB
* **Authentication**: Better Auth and JSON Web Tokens
* **Payments**: Stripe
* **Validation**: Zod

## Installation Instructions

1. Clone the server repository:
   ```bash
   git clone https://github.com/sm-sayem-hossain/Assignment9-PRB14-server.git
   cd Assignment9-PRB14-server
   ```

2. Install project dependencies:
   ```bash
   npm install
   ```

3. Create a `.env` file in the root directory based on `.env.example` and configure your MongoDB URI, Better Auth secret, JWT secret, Google OAuth credentials, and Stripe keys.

## How to Run Locally

1. Seed the admin account and initial approved wedding services:
   ```bash
   npm run seed
   ```

2. Start the development server:
   ```bash
   npm run dev
   ```

3. The API server will listen on your configured port (default `http://localhost:5000` or `http://localhost:5001`).

## Live Website and Repositories

* **Live Website**: [https://assignment9-prb14.vercel.app](https://assignment9-prb14.vercel.app)
* **Live API Server**: [https://assignment9-prb14-server.vercel.app](https://assignment9-prb14-server.vercel.app)
* **Server Repository**: [https://github.com/sm-sayem-hossain/Assignment9-PRB14-server](https://github.com/sm-sayem-hossain/Assignment9-PRB14-server)
* **Client Repository**: [https://github.com/sm-sayem-hossain/Assignment9-PRB14](https://github.com/sm-sayem-hossain/Assignment9-PRB14)
