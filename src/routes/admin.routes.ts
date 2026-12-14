import { Router } from "express";
import { ObjectId } from "mongodb";
import {
  servicesCollection,
  subscribersCollection,
  transactionsCollection,
  usersCollection,
} from "../config/db.js";
import { requireRole, serializeUser, verifyAuth } from "../middleware/auth.js";

const router = Router();

router.use("/api/admin", verifyAuth, requireRole("admin"));

function buildIdFilter(id: string): Record<string, unknown> {
  if (ObjectId.isValid(id)) {
    return { $or: [{ _id: new ObjectId(id) }, { _id: id }, { id }] };
  }
  return { $or: [{ _id: id }, { id }] };
}

// Overview metrics
router.get("/api/admin/overview", async (_req, res, next) => {
  try {
    const [
      totalUsers,
      totalVendors,
      totalCustomers,
      totalServices,
      pendingServices,
      totalTransactions,
    ] = await Promise.all([
      usersCollection().countDocuments({}),
      usersCollection().countDocuments({ role: "vendor" }),
      usersCollection().countDocuments({ role: "customer" }),
      servicesCollection().countDocuments({}),
      servicesCollection().countDocuments({ status: "pending" }),
      transactionsCollection().countDocuments({}),
    ]);

    res.json({
      totalUsers,
      totalVendors,
      totalCustomers,
      totalServices,
      pendingServices,
      totalTransactions,
    });
  } catch (err) {
    next(err);
  }
});

// List users
router.get("/api/admin/users", async (req, res, next) => {
  try {
    const search = String(req.query.search || "").trim();
    const role = String(req.query.role || "").trim();

    const filter: Record<string, unknown> = {};
    if (role && role !== "all") {
      filter.role = role;
    }
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
      ];
    }

    const docs = await usersCollection()
      .find(filter)
      .sort({ createdAt: -1 })
      .toArray();
    res.json({ users: docs.map(serializeUser) });
  } catch (err) {
    next(err);
  }
});

// Block / Unblock user
router.patch("/api/admin/users/:id/block", async (req, res, next) => {
  try {
    const id = String(req.params.id);
    if (id === req.user!._id) {
      res.status(400).json({
        message: "You cannot block your own admin account.",
      });
      return;
    }

    const isBlocked = Boolean(req.body?.isBlocked);
    const updated = await usersCollection().findOneAndUpdate(
      buildIdFilter(id),
      { $set: { isBlocked, updatedAt: new Date() } },
      { returnDocument: "after" }
    );

    if (!updated) {
      res.status(404).json({ message: "User not found." });
      return;
    }

    res.json({ user: serializeUser(updated) });
  } catch (err) {
    next(err);
  }
});

// List all services for moderation
router.get("/api/admin/services", async (_req, res, next) => {
  try {
    const docs = await servicesCollection()
      .find({})
      .sort({ createdAt: -1 })
      .toArray();
    res.json({
      services: docs.map((d) => ({
        ...d,
        _id: String(d._id),
        createdAt: d.createdAt ? new Date(d.createdAt).toISOString() : undefined,
      })),
    });
  } catch (err) {
    next(err);
  }
});

// Approve / Reject / Change status of a service
router.patch("/api/admin/services/:id/status", async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const status = req.body?.status;
    if (status !== "pending" && status !== "approved" && status !== "rejected") {
      res.status(400).json({ message: "Invalid service status." });
      return;
    }

    const updated = await servicesCollection().findOneAndUpdate(
      buildIdFilter(id),
      { $set: { status, updatedAt: new Date() } },
      { returnDocument: "after" }
    );

    if (!updated) {
      res.status(404).json({ message: "Service not found." });
      return;
    }

    res.json({ service: { ...updated, _id: String(updated._id) } });
  } catch (err) {
    next(err);
  }
});

// Toggle service availability
router.patch("/api/admin/services/:id/availability", async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const isActive = Boolean(req.body?.isActive);
    const updated = await servicesCollection().findOneAndUpdate(
      buildIdFilter(id),
      { $set: { isActive, updatedAt: new Date() } },
      { returnDocument: "after" }
    );
    if (!updated) {
      res.status(404).json({ message: "Service not found." });
      return;
    }
    res.json({ service: { ...updated, _id: String(updated._id) } });
  } catch (err) {
    next(err);
  }
});

// Delete inappropriate service
router.delete("/api/admin/services/:id", async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const result = await servicesCollection().deleteOne(buildIdFilter(id));
    if (result.deletedCount === 0) {
      res.status(404).json({ message: "Service not found." });
      return;
    }
    res.json({ message: "Service deleted." });
  } catch (err) {
    next(err);
  }
});

// Read-only Transactions Ledger
router.get("/api/admin/transactions", async (_req, res, next) => {
  try {
    const docs = await transactionsCollection()
      .find({})
      .sort({ createdAt: -1 })
      .toArray();
    res.json({
      transactions: docs.map((t) => ({
        ...t,
        _id: String(t._id),
        createdAt: t.createdAt ? new Date(t.createdAt).toISOString() : undefined,
      })),
    });
  } catch (err) {
    next(err);
  }
});

// List newsletter subscribers
router.get("/api/admin/subscribers", async (_req, res, next) => {
  try {
    const docs = await subscribersCollection()
      .find({})
      .sort({ createdAt: -1 })
      .toArray();
    const subscribers = docs.map((doc) => ({
      _id: String(doc._id),
      email: String(doc.email || ""),
      createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : undefined,
    }));
    res.json({ subscribers });
  } catch (err) {
    next(err);
  }
});

export default router;
