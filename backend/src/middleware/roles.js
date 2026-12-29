/**
 * roles.js
 *
 * Role-Based Access Control (RBAC) Middleware.
 * Strictly enforces database-verified roles on every protected API endpoint.
 */

import { ApiError } from "../utils/apiError.js";
import { ROLES } from "../utils/rbac.js";

/**
 * Restricts route access to specified canonical RBAC roles.
 * Must be placed after `verifyToken` middleware.
 *
 * @param  {...string} allowedRoles - e.g. ROLES.CITY_ADMIN, ROLES.DEPARTMENT_STAFF, ROLES.CITIZEN
 */
export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new ApiError(401, "Authentication required before checking permissions."));
    }

    const userRole = req.user.role;

    if (!allowedRoles.includes(userRole)) {
      return next(
        new ApiError(
          403,
          `Access forbidden. Role '${userRole}' is not authorized to perform this action.`
        )
      );
    }

    next();
  };
}

/**
 * Restricts access strictly to authorized Super Administrators (for creating CITY_ADMIN accounts).
 * Must be placed after `verifyToken` and `requireRole(ROLES.CITY_ADMIN)`.
 */
export function requireSuperAdmin(req, res, next) {
  if (!req.user) {
    return next(new ApiError(401, "Authentication required."));
  }

  if (req.user.role !== ROLES.CITY_ADMIN || req.user.isSuperAdmin !== true) {
    return next(
      new ApiError(
        403,
        "Access forbidden. Only an authorized super administrator can create city administration accounts."
      )
    );
  }

  next();
}
