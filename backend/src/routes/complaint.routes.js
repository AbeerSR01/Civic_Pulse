/**
 * complaint.routes.js
 *
 * Complaint Endpoints Router with strict RBAC protection.
 */

import express from "express";
import {
  createComplaintHandler,
  getComplaintsHandler,
  getComplaintByIdHandler,
  updateComplaintStatusHandler,
  upvoteComplaintHandler,
  resolveComplaintHandler,
} from "../controllers/complaint.controller.js";
import { verifyToken } from "../middleware/auth.js";
import { requireRole } from "../middleware/roles.js";
import { ROLES } from "../utils/rbac.js";
import {
  upload,
  processComplaintPhoto,
  processResolutionProof,
} from "../middleware/upload.js";

const router = express.Router();

// Every complaint endpoint requires a valid authenticated session
router.use(verifyToken);

// POST /api/complaints - Citizens report new complaints
router.post(
  "/",
  requireRole(ROLES.CITIZEN),
  upload.single("photo"),
  processComplaintPhoto,
  createComplaintHandler
);

// GET /api/complaints - Scoped by role (DEPARTMENT_STAFF strictly sees own dept)
router.get("/", getComplaintsHandler);

// GET /api/complaints/:id - Single complaint (DEPARTMENT_STAFF strictly own dept)
router.get("/:id", getComplaintByIdHandler);

// PATCH /api/complaints/:id/status - Staff updates status OR Citizen verifies own complaint
router.patch(
  "/:id/status",
  requireRole(ROLES.DEPARTMENT_STAFF, ROLES.CITIZEN),
  updateComplaintStatusHandler
);

// POST /api/complaints/:id/upvote - Citizens upvote existing complaints
router.post("/:id/upvote", requireRole(ROLES.CITIZEN), upvoteComplaintHandler);

// POST /api/complaints/:id/resolve - Department staff uploads resolution proof
router.post(
  "/:id/resolve",
  requireRole(ROLES.DEPARTMENT_STAFF),
  upload.single("resolutionProof"),
  processResolutionProof,
  resolveComplaintHandler
);

export default router;
