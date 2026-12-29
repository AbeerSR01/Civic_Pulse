/**
 * user.routes.js
 *
 * User Profile & User Complaints Routes (Strictly Authenticated).
 */

import express from "express";
import { getMeHandler, getUserComplaintsHandler } from "../controllers/user.controller.js";
import { verifyToken } from "../middleware/auth.js";

const router = express.Router();

router.use(verifyToken);

// GET /api/users/me - Retrieve current authenticated user's profile and stats
router.get("/me", getMeHandler);

// GET /api/users/:id/complaints - Retrieve complaints reported by user (self or CITY_ADMIN)
router.get("/:id/complaints", getUserComplaintsHandler);

export default router;
