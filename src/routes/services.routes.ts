import { Router } from "express";
import { ObjectId, type Document, type Sort } from "mongodb";
import { z } from "zod";
import { bookingsCollection, servicesCollection, usersCollection } from "../config/db.js";
import { requireRole, verifyAuth } from "../middleware/auth.js";

const router = Router();

const WEDDING_CATEGORIES = [
  "Photography & Videography",
  "Wedding Venues",
  "Decoration & Florist",
  "Catering Services",
  "Makeup & Styling",
  "Wedding Fashion",
] as const;

const createServiceSchema = z.object({
  serviceName: z.string().trim().min(3).max(160),
  category: z.enum(WEDDING_CATEGORIES),
  description: z.string().trim().min(10).max(4000),
  price: z.number().positive(),
  location: z.string().trim().min(2).max(120),
  images: z.array(z.string().min(1)).min(1, "At least one image is required"),
});

const updateServiceSchema = createServiceSchema.partial();

function serializeService(doc: Document) {
  return {
    ...doc,
    _id: String(doc._id),
    createdAt: doc.createdAt
      ? new Date(doc.createdAt).toISOString()
      : new Date().toISOString(),
  };
}

function buildIdFilter(id: string): Record<string, unknown> {
  if (ObjectId.isValid(id)) {
    return { $or: [{ _id: new ObjectId(id) }, { _id: id }] };
  }
  return { _id: id };
}

// Public: Live platform metrics for homepage hero
router.get("/api/stats", async (_req, res, next) => {
  try {
    const [registeredVendors, approvedServices, totalBookings, serviceVendorIds] =
      await Promise.all([
        usersCollection().countDocuments({
          role: "vendor",
          isBlocked: { $ne: true },
        }),
        servicesCollection().countDocuments({
          status: "approved",
          isActive: { $ne: false },
        }),
        bookingsCollection().countDocuments({}),
        servicesCollection().distinct("vendorId", { status: "approved" }),
      ]);

    const vendors = Math.max(registeredVendors, serviceVendorIds.length);
    res.json({
      vendors,
      services: approvedServices,
      bookings: totalBookings,
    });
  } catch (err) {
    next(err);
  }
});

// Public: Browse approved & active services with search, category, location, and sorting
router.get("/api/services", async (req, res, next) => {
  try {
    const search = String(req.query.search || "").trim();
    const category = String(req.query.category || "").trim();
    const location = String(req.query.location || "").trim();
    const sortParam = String(req.query.sort || "newest");
    const limit = Math.min(Number(req.query.limit) || 50, 100);

    const filter: Record<string, unknown> = {
      status: "approved",
      isActive: { $ne: false },
    };

    if (category && category !== "all") {
      filter.category = category;
    }
    if (location && location !== "all") {
      filter.location = { $regex: location, $options: "i" };
    }
    if (search) {
      filter.$or = [
        { serviceName: { $regex: search, $options: "i" } },
        { description: { $regex: search, $options: "i" } },
        { location: { $regex: search, $options: "i" } },
        { vendorBusinessName: { $regex: search, $options: "i" } },
        { vendorName: { $regex: search, $options: "i" } },
      ];
    }

    let sortSpec: Sort = { createdAt: -1 };
    if (sortParam === "price-asc") {
      sortSpec = { price: 1 };
    } else if (sortParam === "price-desc") {
      sortSpec = { price: -1 };
    }

    const docs = await servicesCollection()
      .find(filter)
      .sort(sortSpec)
      .limit(limit)
      .toArray();

    res.json({ services: docs.map(serializeService) });
  } catch (err) {
    next(err);
  }
});

// Vendor: List own services (all statuses)
router.get(
  "/api/services/vendor",
  verifyAuth,
  requireRole("vendor"),
  async (req, res, next) => {
    try {
      const docs = await servicesCollection()
        .find({ vendorId: req.user!._id })
        .sort({ createdAt: -1 })
        .toArray();

      res.json({ services: docs.map(serializeService) });
    } catch (err) {
      next(err);
    }
  }
);

// Protected: Get single service details (requires authentication)
router.get("/api/services/:id", verifyAuth, async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const doc = await servicesCollection().findOne(buildIdFilter(id));
    if (!doc) {
      res.status(404).json({ message: "Service not found." });
      return;
    }

    const isOwner = doc.vendorId === req.user!._id;
    const isAdmin = req.user!.role === "admin";
    if (!isOwner && !isAdmin && (doc.status !== "approved" || doc.isActive === false)) {
      res.status(404).json({ message: "Service is not available." });
      return;
    }

    res.json({ service: serializeService(doc) });
  } catch (err) {
    next(err);
  }
});

// Vendor: Create service (enforces Free Plan max 3 active services)
router.post(
  "/api/services",
  verifyAuth,
  requireRole("vendor"),
  async (req, res, next) => {
    try {
      const parsed = createServiceSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          message: parsed.error.issues[0]?.message || "Invalid service fields.",
        });
        return;
      }

      if (req.user!.subscriptionPlan !== "premium") {
        const activeCount = await servicesCollection().countDocuments({
          vendorId: req.user!._id,
          status: { $ne: "rejected" },
          isActive: { $ne: false },
        });
        if (activeCount >= 3) {
          res.status(403).json({
            message:
              "Free plan allows up to 3 active services. Upgrade to Premium for unlimited services.",
          });
          return;
        }
      }

      const newDoc = {
        ...parsed.data,
        vendorId: req.user!._id,
        vendorName: req.user!.name,
        vendorBusinessName: req.user!.businessName || req.user!.name,
        vendorPlan: req.user!.subscriptionPlan,
        status: "pending",
        isActive: true,
        createdAt: new Date(),
      };

      const result = await servicesCollection().insertOne(newDoc);
      res.status(201).json({
        service: serializeService({ ...newDoc, _id: result.insertedId }),
      });
    } catch (err) {
      next(err);
    }
  }
);

// Vendor: Update own service
router.patch(
  "/api/services/:id",
  verifyAuth,
  requireRole("vendor"),
  async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const existing = await servicesCollection().findOne(buildIdFilter(id));
      if (!existing) {
        res.status(404).json({ message: "Service not found." });
        return;
      }
      if (existing.vendorId !== req.user!._id) {
        res.status(403).json({
          message: "You can only update your own wedding services.",
        });
        return;
      }

      const parsed = updateServiceSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          message: parsed.error.issues[0]?.message || "Invalid update payload.",
        });
        return;
      }

      const updated = await servicesCollection().findOneAndUpdate(
        buildIdFilter(id),
        { $set: { ...parsed.data, updatedAt: new Date() } },
        { returnDocument: "after" }
      );

      res.json({ service: updated ? serializeService(updated) : null });
    } catch (err) {
      next(err);
    }
  }
);

// Vendor: Toggle availability
router.patch(
  "/api/services/:id/availability",
  verifyAuth,
  requireRole("vendor"),
  async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const existing = await servicesCollection().findOne(buildIdFilter(id));
      if (!existing) {
        res.status(404).json({ message: "Service not found." });
        return;
      }
      if (existing.vendorId !== req.user!._id) {
        res.status(403).json({ message: "Forbidden." });
        return;
      }

      const isActive = Boolean(req.body?.isActive);
      const updated = await servicesCollection().findOneAndUpdate(
        buildIdFilter(id),
        { $set: { isActive, updatedAt: new Date() } },
        { returnDocument: "after" }
      );

      res.json({ service: updated ? serializeService(updated) : null });
    } catch (err) {
      next(err);
    }
  }
);

// Vendor: Delete own service
router.delete(
  "/api/services/:id",
  verifyAuth,
  requireRole("vendor"),
  async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const existing = await servicesCollection().findOne(buildIdFilter(id));
      if (!existing) {
        res.status(404).json({ message: "Service not found." });
        return;
      }
      if (existing.vendorId !== req.user!._id) {
        res.status(403).json({ message: "Forbidden." });
        return;
      }

      await servicesCollection().deleteOne(buildIdFilter(id));
      res.json({ message: "Service deleted." });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
