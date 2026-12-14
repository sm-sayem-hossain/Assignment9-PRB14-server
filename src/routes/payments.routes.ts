import { Router, type Request, type Response } from "express";
import { ObjectId } from "mongodb";
import Stripe from "stripe";
import {
  servicesCollection,
  transactionsCollection,
  usersCollection,
} from "../config/db.js";
import { env } from "../config/env.js";
import { requireRole, verifyAuth } from "../middleware/auth.js";

const router = Router();

function getStripeClient(): Stripe {
  if (!env.STRIPE_SECRET_KEY) {
    throw new Error("Stripe secret key is not configured on the server.");
  }
  return new Stripe(env.STRIPE_SECRET_KEY);
}

function buildUserFilter(vendorId: string): Record<string, unknown> {
  if (ObjectId.isValid(vendorId)) {
    return { $or: [{ _id: new ObjectId(vendorId) }, { _id: vendorId }, { id: vendorId }] };
  }
  return { $or: [{ _id: vendorId }, { id: vendorId }] };
}

// Vendor: Create Stripe Checkout Session for Premium Subscription
router.post(
  "/api/payments/create-checkout-session",
  verifyAuth,
  requireRole("vendor"),
  async (req, res, next) => {
    try {
      if (req.user!.subscriptionPlan === "premium") {
        res.status(400).json({
          message: "Your account already has an active Premium subscription.",
        });
        return;
      }

      const stripe = getStripeClient();
      const session = await stripe.checkout.sessions.create({
        mode: "subscription",
        payment_method_types: ["card"],
        customer_email: req.user!.email,
        line_items: [
          {
            price_data: {
              currency: "usd",
              product_data: {
                name: "WedPlan Premium Vendor Plan",
                description:
                  "Unlimited active wedding services and Featured Vendor status",
              },
              recurring: {
                interval: "month",
              },
              unit_amount: 2900,
            },
            quantity: 1,
          },
        ],
        metadata: {
          vendorId: req.user!._id,
          vendorName: req.user!.businessName || req.user!.name,
          vendorEmail: req.user!.email,
          plan: "premium",
        },
        success_url: `${env.CLIENT_URL}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${env.CLIENT_URL}/payment/cancel`,
      });

      res.json({ url: session.url, sessionId: session.id });
    } catch (err) {
      next(err);
    }
  }
);

// Protected: Verify payment session status from verified database record (never activates Premium directly)
router.get(
  "/api/payments/session/:sessionId",
  verifyAuth,
  requireRole("vendor"),
  async (req, res, next) => {
    try {
      const sessionId = String(req.params.sessionId);
      const tx = await transactionsCollection().findOne({
        stripeSessionId: sessionId,
        vendorId: req.user!._id,
      });

      if (!tx) {
        res.json({
          verified: false,
          status: "pending",
        });
        return;
      }

      res.json({
        verified: tx.status === "paid",
        status: tx.status,
        amount: Number(tx.amount) * 100,
        currency: tx.currency || "USD",
        plan: tx.plan,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Raw-body Stripe Webhook Handler (mounted before express.json() in index.ts)
export async function stripeWebhookHandler(req: Request, res: Response) {
  try {
    const stripe = getStripeClient();
    const signature = req.headers["stripe-signature"];

    if (!signature || typeof signature !== "string" || !env.STRIPE_WEBHOOK_SECRET) {
      res.status(400).send("Missing Stripe webhook signature or secret.");
      return;
    }

    const event = stripe.webhooks.constructEvent(
      req.body as Buffer,
      signature,
      env.STRIPE_WEBHOOK_SECRET
    );

    if (event.type === "checkout.session.completed") {
      const session = event.data.object as Stripe.Checkout.Session;
      const vendorId = session.metadata?.vendorId;
      if (vendorId && session.payment_status === "paid") {
        const expiresAt = new Date(
          Date.now() + 30 * 24 * 60 * 60 * 1000
        ).toISOString();

        await usersCollection().updateOne(buildUserFilter(vendorId), {
          $set: {
            subscriptionPlan: "premium",
            subscriptionExpiresAt: expiresAt,
            stripeSubscriptionId: session.subscription
              ? String(session.subscription)
              : null,
            updatedAt: new Date(),
          },
        });

        await servicesCollection().updateMany(
          { vendorId },
          { $set: { vendorPlan: "premium" } }
        );

        await transactionsCollection().updateOne(
          { stripeSessionId: session.id },
          {
            $setOnInsert: {
              vendorId,
              vendorName: session.metadata?.vendorName || "Vendor",
              vendorEmail: session.metadata?.vendorEmail || "",
              plan: "premium",
              amount: (session.amount_total || 2900) / 100,
              currency: (session.currency || "usd").toUpperCase(),
              stripeSessionId: session.id,
              stripeSubscriptionId: session.subscription
                ? String(session.subscription)
                : null,
              status: "paid",
              createdAt: new Date(),
            },
          },
          { upsert: true }
        );
      }
    } else if (
      event.type === "customer.subscription.deleted" ||
      event.type === "invoice.payment_failed"
    ) {
      const obj = event.data.object as { id?: string; subscription?: string };
      const subId = obj.subscription || obj.id;
      if (subId) {
        const vendor = await usersCollection().findOne({
          stripeSubscriptionId: String(subId),
        });
        if (vendor) {
          const vendorId = String(vendor._id || vendor.id);
          await usersCollection().updateOne(buildUserFilter(vendorId), {
            $set: {
              subscriptionPlan: "free",
              subscriptionExpiresAt: null,
              updatedAt: new Date(),
            },
          });
          await servicesCollection().updateMany(
            { vendorId },
            { $set: { vendorPlan: "free" } }
          );
        }
      }
    }

    res.json({ received: true });
  } catch (err) {
    res
      .status(400)
      .send(
        `Webhook Error: ${err instanceof Error ? err.message : "Invalid payload"}`
      );
  }
}

export default router;
