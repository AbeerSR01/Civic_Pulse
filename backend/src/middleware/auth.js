/**
 * auth.js
 *
 * Express JWT Authentication Verification Middleware.
 * Loads authoritative user profile + role-specific metadata (employeeId / adminId) from DB.
 */

import jwt from "jsonwebtoken";
import User from "../models/User.js";
import DepartmentEmployee from "../models/DepartmentEmployee.js";
import CityAdministrator from "../models/CityAdministrator.js";
import { ApiError } from "../utils/apiError.js";
import { ROLES, sanitizeUser } from "../utils/rbac.js";

const JWT_SECRET = process.env.JWT_SECRET || "civic_pulse_jwt_secret_key_sih2025_secure_token";
const TOKEN_EXPIRY = process.env.JWT_EXPIRES_IN || "24h";

export function generateToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      id: user.id,
      tv: user.tokenVersion || 0,
    },
    JWT_SECRET,
    { expiresIn: TOKEN_EXPIRY }
  );
}

/**
 * Attach non-sensitive role-specific identifiers (employeeId / designation / adminId)
 */
export async function enrichSafeUser(user) {
  const safe = sanitizeUser(user);
  if (!safe) return null;

  if (safe.role === ROLES.DEPARTMENT_STAFF) {
    const emp = await DepartmentEmployee.findByUserId(safe.id);
    if (emp) {
      safe.employeeId = emp.employeeId;
      safe.designation = emp.designation;
      safe.registrationStatus = emp.registrationStatus;
    }
  } else if (safe.role === ROLES.CITY_ADMIN) {
    const adm = await CityAdministrator.findByUserId(safe.id, false);
    if (adm) {
      safe.adminId = adm.adminId;
      safe.accountStatus = adm.accountStatus;
    }
  }

  return safe;
}

export async function verifyToken(req, res, next) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new ApiError(401, "Authentication required. Please log in to continue.");
    }

    const token = authHeader.split(" ")[1];
    if (!token) {
      throw new ApiError(401, "Authentication token is missing.");
    }

    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch (err) {
      throw new ApiError(401, `Invalid or expired authentication session: ${err.message}`);
    }

    const userId = decoded.sub || decoded.id;
    const user = await User.findById(userId);
    if (!user) {
      throw new ApiError(401, "Account belonging to this session no longer exists.");
    }

    if (user.isActive === false) {
      throw new ApiError(403, "This account has been deactivated. Please contact city administration.");
    }

    const tokenTv = Number(decoded.tv || 0);
    const dbTv = Number(user.tokenVersion || 0);
    if (tokenTv !== dbTv) {
      throw new ApiError(401, "Session has been invalidated. Please log in again.");
    }

    req.user = await enrichSafeUser(user);
    next();
  } catch (error) {
    if (error instanceof ApiError) {
      return next(error);
    }
    console.error("🔒 [Auth Middleware Error]:", error.message);
    return next(new ApiError(401, "Authentication failed."));
  }
}

export async function optionalAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    req.user = null;
    return next();
  }
  return verifyToken(req, res, next);
}
