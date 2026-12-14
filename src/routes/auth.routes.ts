import { Router } from "express";
import { ObjectId } from "mongodb";
import { z } from "zod";
import { usersCollection } from "../config/db.js";
import {
  serializeUser,
  signJwtForUser,
  verifyAuth,
} from "../middleware/auth.js";

const router = Router();

const updateProfileSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  image: z.string().trim().optional(),
  businessName: z.string().trim().max(160).optional(),
  phone: z.string().trim().max(40).optional(),
  location: z.string().trim().max(120).optional(),
  bio: z.string().trim().max(600).optional(),
});

// Exchange Better Auth session or existing JWT for fresh user profile + JWT
router.get("/api/auth/me", verifyAuth, (req, res) => {
  if (!req.user) {
    res.status(401).json({ message: "Unauthorized" });
    return;
  }
  const token = signJwtForUser(req.user);
  res.json({ user: req.user, token });
});

// Update editable profile fields only (never role or subscription status)
router.patch("/api/users/profile", verifyAuth, async (req, res, next) => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Unauthorized" });
      return;
    }

    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        message: parsed.error.issues[0]?.message || "Invalid profile data.",
      });
      return;
    }

    const { name, image, businessName, phone, location, bio } = parsed.data;
    const updateDoc: Record<string, unknown> = {
      name,
      updatedAt: new Date(),
    };

    if (image !== undefined) updateDoc.image = image;
    if (phone !== undefined) updateDoc.phone = phone;
    if (location !== undefined) updateDoc.location = location;
    if (bio !== undefined) updateDoc.bio = bio;
    if (req.user.role === "vendor" && businessName !== undefined) {
      updateDoc.businessName = businessName;
    }

    const filter = ObjectId.isValid(req.user._id)
      ? { _id: new ObjectId(req.user._id) }
      : { $or: [{ id: req.user._id }, { email: req.user.email }] };

    const updated = await usersCollection().findOneAndUpdate(
      filter,
      { $set: updateDoc },
      { returnDocument: "after" }
    );

    if (!updated) {
      res.status(404).json({ message: "User record not found." });
      return;
    }

    res.json({ user: serializeUser(updated) });
  } catch (err) {
    next(err);
  }
});

// Apply selected role (customer/vendor) after Google OAuth signup
router.patch("/api/users/onboarding-role", verifyAuth, async (req, res, next) => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Unauthorized" });
      return;
    }

    if (req.user.role === "admin") {
      res.status(403).json({ message: "Admin role cannot be modified." });
      return;
    }

    const requestedRole = req.body?.role === "vendor" ? "vendor" : "customer";
    const businessName =
      typeof req.body?.businessName === "string" && req.body.businessName.trim()
        ? req.body.businessName.trim()
        : undefined;

    const filter = ObjectId.isValid(req.user._id)
      ? { _id: new ObjectId(req.user._id) }
      : { $or: [{ id: req.user._id }, { email: req.user.email }] };

    const updateFields: Record<string, unknown> = {
      role: requestedRole,
      updatedAt: new Date(),
    };
    if (requestedRole === "vendor" && businessName) {
      updateFields.businessName = businessName;
    }

    const updated = await usersCollection().findOneAndUpdate(
      filter,
      { $set: updateFields },
      { returnDocument: "after" }
    );

    if (!updated) {
      res.status(404).json({ message: "User record not found." });
      return;
    }

    const serialized = serializeUser(updated);
    res.json({ user: serialized, token: signJwtForUser(serialized) });
  } catch (err) {
    next(err);
  }
});

export default router;
