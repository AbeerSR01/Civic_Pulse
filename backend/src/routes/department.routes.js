/**
 * department.routes.js
 *
 * Department Routes with strict RBAC protection.
 */

import express from "express";
import {
  getDepartmentsHandler,
  createDepartmentHandler,
  updateDepartmentHandler,
} from "../controllers/department.controller.js";
import { verifyToken } from "../middleware/auth.js";
import { requireRole } from "../middleware/roles.js";
import { ROLES } from "../utils/rbac.js";

const router = express.Router();

router.use(verifyToken);

// GET /api/departments - CITY_ADMIN sees all, DEPARTMENT_STAFF sees only own
router.get("/", requireRole(ROLES.CITY_ADMIN, ROLES.DEPARTMENT_STAFF), getDepartmentsHandler);

// POST /api/departments - CITY_ADMIN creates a new department
router.post("/", requireRole(ROLES.CITY_ADMIN), createDepartmentHandler);

// PATCH /api/departments/:id - CITY_ADMIN updates department
router.patch("/:id", requireRole(ROLES.CITY_ADMIN), updateDepartmentHandler);

export default router;
