/**
 * rbac.js
 *
 * Shared Role-Based Access Control (RBAC) constants and identifier helpers.
 */

export const ROLES = {
  CITIZEN: "CITIZEN",
  DEPARTMENT_STAFF: "DEPARTMENT_STAFF",
  CITY_ADMIN: "CITY_ADMIN",
};

export const ALLOWED_ROLES = Object.values(ROLES);

export const PORTAL_TO_ROLE = {
  citizen: ROLES.CITIZEN,
  department: ROLES.DEPARTMENT_STAFF,
  admin: ROLES.CITY_ADMIN,
};

export const ROLE_TO_PORTAL = {
  [ROLES.CITIZEN]: "citizen",
  [ROLES.DEPARTMENT_STAFF]: "department",
  [ROLES.CITY_ADMIN]: "admin",
};

export const PORTAL_MISMATCH_MESSAGE =
  "You are not authorized to access this portal. Please select the portal associated with your registered account.";

/**
 * Normalize a phone number to its core digits for consistent lookup and uniqueness.
 * For 10+ digit Indian/international numbers starting with country code 91,
 * keeps the trailing 10 digits so "+91 98765 43210" and "9876543210" match.
 */
export function normalizePhoneNumber(rawPhone) {
  if (!rawPhone || typeof rawPhone !== "string") return null;
  const digits = rawPhone.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  return digits;
}

/**
 * Validate whether an input string looks like a valid mobile number (10-15 digits).
 */
export function isValidPhoneNumber(rawPhone) {
  const digits = rawPhone ? String(rawPhone).replace(/\D/g, "") : "";
  return digits.length >= 10 && digits.length <= 15;
}

/**
 * Validate basic email format.
 */
export function isValidEmail(email) {
  if (!email || typeof email !== "string") return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/**
 * Map legacy lowercase roles (if encountered during migration) to canonical RBAC roles.
 */
export function normalizeRole(role) {
  if (!role) return null;
  const upper = String(role).trim().toUpperCase();
  if (upper === "CITIZEN") return ROLES.CITIZEN;
  if (upper === "DEPARTMENT" || upper === "DEPARTMENT_STAFF") return ROLES.DEPARTMENT_STAFF;
  if (upper === "ADMIN" || upper === "CITY_ADMIN") return ROLES.CITY_ADMIN;
  return upper;
}

/**
 * Strip sensitive internal fields before returning a user record to clients.
 */
export function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, password_hash, tokenVersion, token_version, ...safe } = user;
  return safe;
}
