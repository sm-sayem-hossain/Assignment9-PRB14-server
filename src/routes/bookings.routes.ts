import { Router } from "express";
import { ObjectId, type Document } from "mongodb";
import { z } from "zod";
import { bookingsCollection, servicesCollection } from "../config/db.js";
import { requireRole, verifyAuth } from "../middleware/auth.js";

const router = Router();

const createBookingSchema = z.object({
  serviceId: z.string().min(1),
  eventDate: z.string().min(1),
  eventLocation: z.string().trim().min(2).max(200),
  message: z.string().trim().max(1500).optional().default(""),
});

function serializeBooking(doc: Document) {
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

// Authenticated Customer (or non-owner Vendor; never Admin): Submit booking request
router.post("/api/bookings", verifyAuth, async (req, res, next) => {
  try {
    if (req.user!.role === "admin") {
      res.status(403).json({
        message: "Administrators cannot submit customer booking requests.",
      });
      return;
    }

    const parsed = createBookingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        message: parsed.error.issues[0]?.message || "Invalid booking request.",
      });
      return;
    }

    const { serviceId, eventDate, eventLocation, message } = parsed.data;
    const service = await servicesCollection().findOne(buildIdFilter(serviceId));

    if (!service || service.status !== "approved" || service.isActive === false) {
      res.status(404).json({
        message: "This service is unavailable for booking.",
      });
      return;
    }

    if (service.vendorId === req.user!._id) {
      res.status(403).json({
        message: "Vendors cannot book their own services.",
      });
      return;
    }

    // Prevent duplicate active booking for same service + customer + eventDate
    const existingActive = await bookingsCollection().findOne({
      serviceId: String(service._id),
      customerId: req.user!._id,
      eventDate,
      status: { $in: ["Pending", "Accepted"] },
    });

    if (existingActive) {
      res.status(409).json({
        message:
          "You already have an active booking request for this service on that date.",
      });
      return;
    }

    const newBooking = {
      serviceId: String(service._id),
      vendorId: String(service.vendorId),
      customerId: req.user!._id,
      serviceName: String(service.serviceName),
      serviceImage: Array.isArray(service.images) ? service.images[0] : undefined,
      serviceCategory: String(service.category),
      servicePrice: Number(service.price),
      vendorName: String(service.vendorBusinessName || service.vendorName || ""),
      customerName: req.user!.name,
      customerEmail: req.user!.email,
      eventDate,
      eventLocation,
      message,
      status: "Pending",
      createdAt: new Date(),
    };

    const result = await bookingsCollection().insertOne(newBooking);
    res.status(201).json({
      booking: serializeBooking({ ...newBooking, _id: result.insertedId }),
    });
  } catch (err) {
    next(err);
  }
});

// Customer: View own booking requests
router.get(
  "/api/bookings/customer",
  verifyAuth,
  requireRole("customer"),
  async (req, res, next) => {
    try {
      const docs = await bookingsCollection()
        .find({ customerId: req.user!._id })
        .sort({ createdAt: -1 })
        .toArray();
      res.json({ bookings: docs.map(serializeBooking) });
    } catch (err) {
      next(err);
    }
  }
);

// Customer: Cancel own pending booking
router.patch(
  "/api/bookings/:id/cancel",
  verifyAuth,
  requireRole("customer"),
  async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const booking = await bookingsCollection().findOne(buildIdFilter(id));
      if (!booking) {
        res.status(404).json({ message: "Booking not found." });
        return;
      }
      if (booking.customerId !== req.user!._id) {
        res.status(403).json({
          message: "You cannot cancel another customer's booking.",
        });
        return;
      }
      if (booking.status !== "Pending") {
        res.status(400).json({
          message: "Only pending booking requests can be cancelled.",
        });
        return;
      }

      const updated = await bookingsCollection().findOneAndUpdate(
        buildIdFilter(id),
        { $set: { status: "Cancelled", updatedAt: new Date() } },
        { returnDocument: "after" }
      );
      res.json({ booking: updated ? serializeBooking(updated) : null });
    } catch (err) {
      next(err);
    }
  }
);

// Vendor: View booking requests for vendor's services
router.get(
  "/api/bookings/vendor",
  verifyAuth,
  requireRole("vendor"),
  async (req, res, next) => {
    try {
      const docs = await bookingsCollection()
        .find({ vendorId: req.user!._id })
        .sort({ createdAt: -1 })
        .toArray();
      res.json({ bookings: docs.map(serializeBooking) });
    } catch (err) {
      next(err);
    }
  }
);

// Vendor: Accept or Reject pending booking request
router.patch(
  "/api/bookings/:id/status",
  verifyAuth,
  requireRole("vendor"),
  async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const decision = req.body?.status;
      if (decision !== "Accepted" && decision !== "Rejected") {
        res.status(400).json({
          message: "Status must be Accepted or Rejected.",
        });
        return;
      }

      const booking = await bookingsCollection().findOne(buildIdFilter(id));
      if (!booking) {
        res.status(404).json({ message: "Booking request not found." });
        return;
      }
      if (booking.vendorId !== req.user!._id) {
        res.status(403).json({
          message: "You cannot modify another vendor's booking request.",
        });
        return;
      }
      if (booking.status !== "Pending") {
        res.status(400).json({
          message: "This booking request has already been processed.",
        });
        return;
      }

      const updated = await bookingsCollection().findOneAndUpdate(
        buildIdFilter(id),
        { $set: { status: decision, updatedAt: new Date() } },
        { returnDocument: "after" }
      );
      res.json({ booking: updated ? serializeBooking(updated) : null });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
