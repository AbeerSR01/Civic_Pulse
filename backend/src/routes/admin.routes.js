/**
 * admin.routes.js
 *
 * Privileged City Administration Routes (CITY_ADMIN / Super Admin only).
 */

import express from "express";
import {
  listUsersHandler,
  listEmployeeRegistryHandler,
  addEmployeeRegistryHandler,
  createDepartmentStaffHandler,
  updateDepartmentStaffHandler,
  listAdminRegistrationKeysHandler,
  generateAdminRegistrationKeyHandler,
  createCityAdminHandler,
  getAuditLogsHandler,
} from "../controllers/admin.controller.js";
import { verifyToken } from "../middleware/auth.js";
import { requireRole, requireSuperAdmin } from "../middleware/roles.js";
import { ROLES } from "../utils/rbac.js";

const router = express.Router();

router.use(verifyToken, requireRole(ROLES.CITY_ADMIN));

router.get("/users", listUsersHandler);

// Pre-approved Employee ID Registry
router.get("/employee-registry", listEmployeeRegistryHandler);
router.post("/employee-registry", addEmployeeRegistryHandler);

// Department Staff Management
router.post("/staff", createDepartmentStaffHandler);
router.patch("/staff/:id", updateDepartmentStaffHandler);

// One-Time Special Admin Registration Keys (Super Admin only for generation)
router.get("/registration-keys", requireSuperAdmin, listAdminRegistrationKeysHandler);
router.post("/registration-keys", requireSuperAdmin, generateAdminRegistrationKeyHandler);

// Direct City Admin Creation (Super Admin only)
router.post("/admins", requireSuperAdmin, createCityAdminHandler);

// Security & Registration Audit Logs
router.get("/audit-logs", getAuditLogsHandler);

export default router;
