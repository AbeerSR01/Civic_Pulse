/**
 * auth.routes.js
 *
 * Three-Portal Authentication Routes with rate limiting & strict RBAC.
 */

import express from "express";
import {
  getPublicDepartmentsHandler,
  registerCitizenHandler,
  loginCitizenHandler,
  registerDepartmentEmployeeHandler,
  loginDepartmentEmployeeHandler,
  verifyAdminRegistrationKeyHandler,
  registerCityAdminHandler,
  loginCityAdminHandler,
  rotateAdminLoginKeyHandler,
  loginHandler,
  requestOtpLoginHandler,
  verifyOtpLoginHandler,
  forgotPasswordHandler,
  resetPasswordHandler,
  logoutHandler,
  verifyAuthHandler,
} from "../controllers/auth.controller.js";
import { verifyToken } from "../middleware/auth.js";
import { requireRole } from "../middleware/roles.js";
import {
  loginRateLimiter,
  registerRateLimiter,
  keyVerifyRateLimiter,
} from "../middleware/rateLimit.js";
import { ROLES } from "../utils/rbac.js";

const router = express.Router();

// Public list of department names for employee registration dropdown
router.get("/departments-public", getPublicDepartmentsHandler);

// ---- 1. CITIZEN PORTAL ----
router.post("/register", registerRateLimiter, registerCitizenHandler);
router.post("/citizen/register", registerRateLimiter, registerCitizenHandler);
router.post("/citizen/login", loginRateLimiter, loginCitizenHandler);

// ---- 2. DEPARTMENT STAFF PORTAL ----
router.post("/department/register", registerRateLimiter, registerDepartmentEmployeeHandler);
router.post("/department/login", loginRateLimiter, loginDepartmentEmployeeHandler);

// ---- 3. CITY ADMINISTRATION PORTAL ----
router.post("/admin/verify-key", keyVerifyRateLimiter, verifyAdminRegistrationKeyHandler);
router.post("/admin/register", registerRateLimiter, registerCityAdminHandler);
router.post("/admin/login", loginRateLimiter, loginCityAdminHandler);
router.post(
  "/admin/rotate-login-key",
  verifyToken,
  requireRole(ROLES.CITY_ADMIN),
  rotateAdminLoginKeyHandler
);

// ---- Shared / Backward-Compatible Auth Endpoints ----
router.post("/login", loginRateLimiter, loginHandler);
router.post("/otp/request", loginRateLimiter, requestOtpLoginHandler);
router.post("/otp/verify", loginRateLimiter, verifyOtpLoginHandler);
router.post("/forgot-password", loginRateLimiter, forgotPasswordHandler);
router.post("/reset-password", loginRateLimiter, resetPasswordHandler);
router.post("/logout", verifyToken, logoutHandler);
router.post("/verify", verifyToken, verifyAuthHandler);
router.get("/me", verifyToken, verifyAuthHandler);

export default router;
