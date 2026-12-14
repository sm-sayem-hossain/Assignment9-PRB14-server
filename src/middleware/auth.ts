import type { NextFunction, Request, Response } from "express";
import { fromNodeHeaders } from "better-auth/node";
import jwt from "jsonwebtoken";
import { ObjectId, type Document } from "mongodb";
import { usersCollection } from "../config/db.js";
import { env } from "../config/env.js";
import { auth } from "../lib/auth.js";

export type UserRole = "customer" | "vendor" | "admin";

export interface AuthenticatedUser {
  _id: string;
  name: string;
  email: string;
  image?: string;
  role: UserRole;
  isBlocked: boolean;
  businessName?: string;
  phone?: string;
  location?: string;
  bio?: string;
  subscriptionPlan: "free" | "premium";
  subscriptionExpiresAt?: string | null;
  createdAt?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export function serializeUser(doc: Document): AuthenticatedUser {
  return {
    _id: String(doc._id || doc.id),
    name: String(doc.name || ""),
    email: String(doc.email || ""),
    image: doc.image ? String(doc.image) : undefined,
    role: (doc.role as UserRole) || "customer",
    isBlocked: Boolean(doc.isBlocked),
    businessName: doc.businessName ? String(doc.businessName) : undefined,
    phone: doc.phone ? String(doc.phone) : undefined,
    location: doc.location ? String(doc.location) : undefined,
    bio: doc.bio ? String(doc.bio) : undefined,
    subscriptionPlan:
      doc.subscriptionPlan === "premium" ? "premium" : "free",
    subscriptionExpiresAt: doc.subscriptionExpiresAt
      ? String(doc.subscriptionExpiresAt)
      : null,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : undefined,
  };
}

export function signJwtForUser(user: AuthenticatedUser): string {
  return jwt.sign(
    {
      sub: user._id,
      email: user.email,
      role: user.role,
    },
    env.JWT_SECRET,
    { expiresIn: "7d" }
  );
}

export async function findUserByIdOrEmail(
  id: string,
  email?: string
): Promise<Document | null> {
  const users = usersCollection();
  const candidates: Record<string, unknown>[] = [{ id }];
  if (ObjectId.isValid(id)) {
    candidates.push({ _id: new ObjectId(id) });
  } else {
    candidates.push({ _id: id });
  }
  if (email) {
    candidates.push({ email });
  }
  return users.findOne({ $or: candidates });
}

export async function verifyAuth(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const authHeader = req.headers.authorization;
    let resolvedUserDoc: Document | null = null;

    if (authHeader && authHeader.startsWith("Bearer ")) {
      const token = authHeader.slice(7).trim();
      if (!token) {
        res.status(401).json({ message: "Missing authentication token." });
        return;
      }

      try {
        const decoded = jwt.verify(token, env.JWT_SECRET) as {
          sub?: string;
          email?: string;
        };
        if (!decoded?.sub) {
          res.status(401).json({ message: "Invalid token payload." });
          return;
        }
        resolvedUserDoc = await findUserByIdOrEmail(decoded.sub, decoded.email);
      } catch {
        res.status(401).json({ message: "Invalid or expired JWT token." });
        return;
      }
    } else {
      const session = await auth.api.getSession({
        headers: fromNodeHeaders(req.headers),
      });
      if (session?.user?.id) {
        resolvedUserDoc = await findUserByIdOrEmail(
          session.user.id,
          session.user.email
        );
      }
    }

    if (!resolvedUserDoc) {
      res.status(401).json({ message: "Authentication required." });
      return;
    }

    const user = serializeUser(resolvedUserDoc);
    if (user.isBlocked) {
      res
        .status(403)
        .json({ message: "Your account has been suspended by an admin." });
      return;
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required." });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({
        message: "You do not have permission to perform this action.",
      });
      return;
    }
    next();
  };
}
