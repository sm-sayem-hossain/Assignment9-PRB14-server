import { Router } from "express";
import { subscribersCollection } from "../config/db.js";

const router = Router();

router.post("/api/subscribers", async (req, res, next) => {
  try {
    const rawEmail = String(req.body?.email || "")
      .trim()
      .toLowerCase();

    if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      res.status(400).json({ message: "Please enter a valid email address." });
      return;
    }

    const col = subscribersCollection();
    const existing = await col.findOne({ email: rawEmail });
    if (existing) {
      res.status(200).json({
        message: "You are already subscribed to WedPlan.",
        alreadySubscribed: true,
      });
      return;
    }

    await col.insertOne({
      email: rawEmail,
      createdAt: new Date(),
    });

    res.status(201).json({
      message: "You are subscribed to WedPlan seasonal wedding notes.",
      alreadySubscribed: false,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
