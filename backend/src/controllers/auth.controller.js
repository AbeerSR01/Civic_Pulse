/**
 * auth.controller.js
 *
 * Three-Portal Authentication Controller for Civic Pulse (SIH25031):
 * 1. CITIZEN Portal: Public registration + Mobile/Email & Password (+ OTP & Forgot Password)
 * 2. DEPARTMENT_STAFF Portal: Pre-approved Employee ID Registry registration + Employee ID & Password login
 * 3. CITY_ADMIN Portal: One-time Special Admin Registration Key + Admin ID, Password & Admin Login Access Key
 */

import bcrypt from "bcryptjs";
import User from "../models/User.js";
import Department from "../models/Department.js";
import EmployeeRegistry from "../models/EmployeeRegistry.js";
import DepartmentEmployee from "../models/DepartmentEmployee.js";
import CityAdministrator from "../models/CityAdministrator.js";
import AdminRegistrationKey from "../models/AdminRegistrationKey.js";
import AuditLog from "../models/AuditLog.js";
import AuthOtp, { generateSixDigitOtp } from "../models/AuthOtp.js";
import { generateToken, enrichSafeUser } from "../middleware/auth.js";
import { ApiResponse } from "../utils/apiResponse.js";
import { ApiError } from "../utils/apiError.js";
import {
  ROLES,
  PORTAL_TO_ROLE,
  PORTAL_MISMATCH_MESSAGE,
  isValidEmail,
  isValidPhoneNumber,
} from "../utils/rbac.js";

const isDevPreview = process.env.NODE_ENV !== "production";

export const DUPLICATE_EMPLOYEE_ID_MESSAGE =
  "This Employee ID is already registered. Please log in using your existing credentials.";

function getClientIp(req) {
  return String(req.ip || req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "unknown");
}

function assertPortalMatchesRole(portal, userRole) {
  const normalizedPortal = String(portal || "").trim().toLowerCase();
  const expectedRole = PORTAL_TO_ROLE[normalizedPortal];
  if (!expectedRole) {
    throw new ApiError(400, "Invalid portal selection. Choose 'citizen', 'department', or 'admin'.");
  }
  if (userRole !== expectedRole) {
    throw new ApiError(403, PORTAL_MISMATCH_MESSAGE);
  }
}

// ============================================================================
// PUBLIC HELPER: List active department names for Employee Registration UI
// ============================================================================
export async function getPublicDepartmentsHandler(req, res, next) {
  try {
    const depts = await Department.findAll();
    const publicList = depts.map((d) => ({
      id: d.id,
      name: d.name,
      code: d.code,
    }));
    return res.status(200).json(new ApiResponse(200, publicList, "Departments loaded."));
  } catch (error) {
    next(error);
  }
}

// ============================================================================
// 1. CITIZEN PORTAL
// ============================================================================

export async function registerCitizenHandler(req, res, next) {
  try {
    const { name, email, phoneNumber, mobile, password, confirmPassword } = req.body;
    const phone = phoneNumber || mobile;

    if (req.body.role && String(req.body.role).toUpperCase() !== ROLES.CITIZEN) {
      throw new ApiError(
        403,
        "Citizen registration cannot assign elevated roles. Use your designated portal."
      );
    }

    if (!name || name.trim().length < 2) {
      throw new ApiError(400, "Full name is required (at least 2 characters).");
    }
    if (!email || !isValidEmail(email)) {
      throw new ApiError(400, "A valid email address is required.");
    }
    if (!phone || !isValidPhoneNumber(phone)) {
      throw new ApiError(400, "A valid 10-digit mobile number is required.");
    }
    if (!password || password.length < 6) {
      throw new ApiError(400, "Password must be at least 6 characters long.");
    }
    if (confirmPassword !== undefined && password !== confirmPassword) {
      throw new ApiError(400, "Password and Confirm Password do not match.");
    }

    if (await User.findByEmail(email)) {
      throw new ApiError(409, "An account with this email address is already registered.");
    }
    if (await User.findByPhone(phone)) {
      throw new ApiError(409, "An account with this mobile number is already registered.");
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const newUser = await User.create({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      passwordHash,
      role: ROLES.CITIZEN,
      department: null,
      phoneNumber: String(phone).trim(),
      isSuperAdmin: false,
      isActive: true,
    });

    await AuditLog.record({
      eventType: "CITIZEN_REGISTER",
      targetUserId: newUser.id,
      identifier: newUser.email,
      role: ROLES.CITIZEN,
      success: true,
      ipAddress: getClientIp(req),
      details: "Public citizen account registered.",
    });

    const token = generateToken(newUser);
    const safeUser = await enrichSafeUser(newUser);

    return res.status(201).json(
      new ApiResponse(201, { user: safeUser, token }, "Citizen account registered successfully.")
    );
  } catch (error) {
    next(error);
  }
}

export async function loginCitizenHandler(req, res, next) {
  try {
    const rawIdentifier = req.body.identifier || req.body.email || req.body.phoneNumber || req.body.mobile;
    const { password } = req.body;

    if (!rawIdentifier || !password) {
      throw new ApiError(400, "Mobile number or email address and password are required.");
    }

    const user = await User.findByIdentifier(String(rawIdentifier).trim());
    if (!user) {
      await AuditLog.record({
        eventType: "CITIZEN_LOGIN_FAILED",
        identifier: String(rawIdentifier).trim(),
        role: ROLES.CITIZEN,
        success: false,
        ipAddress: getClientIp(req),
        details: "Account not found.",
      });
      throw new ApiError(401, "Invalid credentials. Please check your email/mobile number and password.");
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      await AuditLog.record({
        eventType: "CITIZEN_LOGIN_FAILED",
        targetUserId: user.id,
        identifier: user.email,
        role: user.role,
        success: false,
        ipAddress: getClientIp(req),
        details: "Invalid password.",
      });
      throw new ApiError(401, "Invalid credentials. Please check your email/mobile number and password.");
    }

    if (user.isActive === false) {
      throw new ApiError(403, "This account has been deactivated. Please contact city administration.");
    }

    assertPortalMatchesRole("citizen", user.role);

    const token = generateToken(user);
    const safeUser = await enrichSafeUser(user);

    return res.status(200).json(new ApiResponse(200, { user: safeUser, token }, "Citizen login successful."));
  } catch (error) {
    next(error);
  }
}

// ============================================================================
// 2. DEPARTMENT STAFF PORTAL (Pre-Approved Employee ID Registry)
// ============================================================================

export async function registerDepartmentEmployeeHandler(req, res, next) {
  try {
    const {
      name,
      employeeId,
      department,
      designation,
      phoneNumber,
      mobile,
      email,
      password,
      confirmPassword,
    } = req.body;
    const phone = phoneNumber || mobile;
    const normalizedEmpId = employeeId ? String(employeeId).trim().toUpperCase() : "";

    if (!name || name.trim().length < 2) {
      throw new ApiError(400, "Full name is required.");
    }
    if (!normalizedEmpId || normalizedEmpId.length < 4) {
      throw new ApiError(400, "A valid Employee ID is required (e.g. PWD2026002).");
    }
    if (!department || !department.trim()) {
      throw new ApiError(400, "Department selection is required.");
    }
    if (!designation || designation.trim().length < 2) {
      throw new ApiError(400, "Designation is required.");
    }
    if (!phone || !isValidPhoneNumber(phone)) {
      throw new ApiError(400, "A valid 10-digit registered mobile number is required.");
    }
    if (!email || !isValidEmail(email)) {
      throw new ApiError(400, "A valid official email address is required.");
    }
    if (!password || password.length < 6) {
      throw new ApiError(400, "Password must be at least 6 characters long.");
    }
    if (confirmPassword !== undefined && password !== confirmPassword) {
      throw new ApiError(400, "Password and Confirm Password do not match.");
    }

    // 1. Check duplicate Employee ID FIRST -> exact required message
    const existingEmployee = await DepartmentEmployee.findByEmployeeId(normalizedEmpId);
    if (existingEmployee) {
      await AuditLog.record({
        eventType: "EMPLOYEE_REGISTER_DUPLICATE",
        identifier: normalizedEmpId,
        role: ROLES.DEPARTMENT_STAFF,
        success: false,
        ipAddress: getClientIp(req),
        details: "Attempted duplicate registration with already-registered Employee ID.",
      });
      throw new ApiError(409, DUPLICATE_EMPLOYEE_ID_MESSAGE);
    }

    // 2. Validate Employee ID against Pre-Approved City Administration Registry
    const registryEntry = await EmployeeRegistry.findByEmployeeId(normalizedEmpId);
    if (!registryEntry) {
      await AuditLog.record({
        eventType: "EMPLOYEE_REGISTER_REJECTED",
        identifier: normalizedEmpId,
        role: ROLES.DEPARTMENT_STAFF,
        success: false,
        ipAddress: getClientIp(req),
        details: "Employee ID not found in pre-approved registry.",
      });
      throw new ApiError(
        403,
        "Invalid Employee ID. This ID is not listed in the authorized municipal employee registry. Please contact City Administration."
      );
    }

    if (registryEntry.isClaimed) {
      throw new ApiError(409, DUPLICATE_EMPLOYEE_ID_MESSAGE);
    }

    // 3. Verify Employee ID belongs to the selected department
    const deptRecord = await Department.findByName(department.trim());
    if (!deptRecord) {
      throw new ApiError(400, `Selected department '${department}' does not exist.`);
    }
    if ((registryEntry.departmentName || "").toLowerCase() !== deptRecord.name.toLowerCase()) {
      await AuditLog.record({
        eventType: "EMPLOYEE_REGISTER_DEPT_MISMATCH",
        identifier: normalizedEmpId,
        role: ROLES.DEPARTMENT_STAFF,
        success: false,
        ipAddress: getClientIp(req),
        details: `Registry department '${registryEntry.departmentName}' did not match selected '${deptRecord.name}'.`,
      });
      throw new ApiError(
        403,
        "This Employee ID does not belong to the selected department. Please select your assigned department."
      );
    }

    // 4. Verify unique email & phone
    if (await User.findByEmail(email)) {
      throw new ApiError(409, "An account with this email address is already registered.");
    }
    if (await User.findByPhone(phone)) {
      throw new ApiError(409, "An account with this mobile number is already registered.");
    }

    const passwordHash = await bcrypt.hash(password, 10);

    // 5. Create User with hardcoded DEPARTMENT_STAFF role
    const newUser = await User.create({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      passwordHash,
      role: ROLES.DEPARTMENT_STAFF,
      department: deptRecord.name,
      phoneNumber: String(phone).trim(),
      isSuperAdmin: false,
      isActive: true,
    });

    // 6. Claim registry entry atomically & create department_employees record
    const claimed = await EmployeeRegistry.markClaimed(normalizedEmpId, newUser.id);
    if (!claimed) {
      throw new ApiError(409, DUPLICATE_EMPLOYEE_ID_MESSAGE);
    }

    await DepartmentEmployee.create({
      employeeId: normalizedEmpId,
      userId: newUser.id,
      departmentId: deptRecord.id,
      designation: designation.trim(),
      registrationStatus: "VERIFIED",
    });

    await AuditLog.record({
      eventType: "EMPLOYEE_REGISTER_SUCCESS",
      targetUserId: newUser.id,
      identifier: normalizedEmpId,
      role: ROLES.DEPARTMENT_STAFF,
      success: true,
      ipAddress: getClientIp(req),
      details: `Registered employee ${name.trim()} (${designation.trim()}) under ${deptRecord.name}.`,
    });

    const token = generateToken(newUser);
    const safeUser = await enrichSafeUser(newUser);

    return res.status(201).json(
      new ApiResponse(
        201,
        { user: safeUser, token },
        `Department staff account registered successfully under ${deptRecord.name}.`
      )
    );
  } catch (error) {
    next(error);
  }
}

export async function loginDepartmentEmployeeHandler(req, res, next) {
  try {
    const rawEmpId = req.body.employeeId || req.body.identifier;
    const { password } = req.body;

    if (!rawEmpId || !password) {
      throw new ApiError(400, "Employee ID and password are required.");
    }

    const empId = String(rawEmpId).trim().toUpperCase();
    const empRecord = await DepartmentEmployee.findByEmployeeId(empId);

    if (!empRecord) {
      // Check if user accidentally tried a citizen/admin email/phone in the Department portal
      const otherUser = await User.findByIdentifier(String(rawEmpId).trim());
      if (otherUser && otherUser.role !== ROLES.DEPARTMENT_STAFF) {
        const match = await bcrypt.compare(password, otherUser.passwordHash);
        if (match) {
          throw new ApiError(403, PORTAL_MISMATCH_MESSAGE);
        }
      }
      await AuditLog.record({
        eventType: "EMPLOYEE_LOGIN_FAILED",
        identifier: empId,
        role: ROLES.DEPARTMENT_STAFF,
        success: false,
        ipAddress: getClientIp(req),
        details: "Unknown Employee ID.",
      });
      throw new ApiError(401, "Invalid Employee ID or password.");
    }

    const user = await User.findById(empRecord.userId);
    if (!user) {
      throw new ApiError(401, "Invalid Employee ID or password.");
    }
    const userWithHash = await User.findByEmail(user.email);

    const isMatch = await bcrypt.compare(password, userWithHash.passwordHash);
    if (!isMatch) {
      await AuditLog.record({
        eventType: "EMPLOYEE_LOGIN_FAILED",
        targetUserId: user.id,
        identifier: empId,
        role: ROLES.DEPARTMENT_STAFF,
        success: false,
        ipAddress: getClientIp(req),
        details: "Invalid password.",
      });
      throw new ApiError(401, "Invalid Employee ID or password.");
    }

    if (userWithHash.isActive === false || empRecord.registrationStatus !== "VERIFIED") {
      throw new ApiError(403, "This employee account is suspended or deactivated. Please contact City Administration.");
    }

    assertPortalMatchesRole("department", userWithHash.role);

    await AuditLog.record({
      eventType: "EMPLOYEE_LOGIN_SUCCESS",
      targetUserId: user.id,
      identifier: empId,
      role: ROLES.DEPARTMENT_STAFF,
      success: true,
      ipAddress: getClientIp(req),
      details: `Department staff login (${userWithHash.department}).`,
    });

    const token = generateToken(userWithHash);
    const safeUser = await enrichSafeUser(userWithHash);

    return res.status(200).json(
      new ApiResponse(200, { user: safeUser, token }, "Department staff login successful.")
    );
  } catch (error) {
    next(error);
  }
}

// ============================================================================
// 3. CITY ADMINISTRATION PORTAL (One-Time Reg Key + Admin Login Access Key)
// ============================================================================

export async function verifyAdminRegistrationKeyHandler(req, res, next) {
  try {
    const { registrationKey } = req.body;
    if (!registrationKey || !String(registrationKey).trim()) {
      throw new ApiError(400, "Special Admin Registration Key is required.");
    }

    const result = await AdminRegistrationKey.verifyKeyAvailable(String(registrationKey).trim());
    if (!result || !result.valid) {
      await AuditLog.record({
        eventType: "ADMIN_KEY_VERIFY_FAILED",
        identifier: "REDACTED",
        role: ROLES.CITY_ADMIN,
        success: false,
        ipAddress: getClientIp(req),
        details: result?.reason || "Invalid key verification attempt.",
      });
      throw new ApiError(403, result?.reason || "Invalid Special Admin Registration Key.");
    }

    return res.status(200).json(
      new ApiResponse(
        200,
        { valid: true, label: result.key.label, expiresAt: result.key.expiresAt },
        "Special Admin Registration Key verified. You may complete your administrator registration."
      )
    );
  } catch (error) {
    next(error);
  }
}

export async function registerCityAdminHandler(req, res, next) {
  try {
    const {
      name,
      adminId,
      email,
      phoneNumber,
      mobile,
      password,
      confirmPassword,
      registrationKey,
      adminLoginKey,
      confirmAdminLoginKey,
    } = req.body;
    const phone = phoneNumber || mobile;
    const normalizedAdminId = adminId ? String(adminId).trim().toUpperCase() : "";

    if (!name || name.trim().length < 2) {
      throw new ApiError(400, "Full name is required.");
    }
    if (!normalizedAdminId || normalizedAdminId.length < 4) {
      throw new ApiError(400, "A valid Admin ID is required (e.g. CITYADMIN003).");
    }
    if (!email || !isValidEmail(email)) {
      throw new ApiError(400, "A valid official email address is required.");
    }
    if (!phone || !isValidPhoneNumber(phone)) {
      throw new ApiError(400, "A valid 10-digit mobile number is required.");
    }
    if (!password || password.length < 6) {
      throw new ApiError(400, "Password must be at least 6 characters long.");
    }
    if (confirmPassword !== undefined && password !== confirmPassword) {
      throw new ApiError(400, "Password and Confirm Password do not match.");
    }
    if (!registrationKey || !String(registrationKey).trim()) {
      throw new ApiError(400, "Special Admin Registration Key is required.");
    }
    if (!adminLoginKey || String(adminLoginKey).trim().length < 6) {
      throw new ApiError(400, "Please set an Admin Login Access Key (minimum 6 characters).");
    }
    if (confirmAdminLoginKey !== undefined && adminLoginKey !== confirmAdminLoginKey) {
      throw new ApiError(400, "Admin Login Access Key confirmation does not match.");
    }

    // 1. Validate unique Admin ID, email, mobile
    if (await CityAdministrator.findByAdminId(normalizedAdminId)) {
      throw new ApiError(409, "This Admin ID is already registered. Please log in with your existing credentials.");
    }
    if (await User.findByEmail(email)) {
      throw new ApiError(409, "An account with this official email address is already registered.");
    }
    if (await User.findByPhone(phone)) {
      throw new ApiError(409, "An account with this mobile number is already registered.");
    }

    // 2. Verify Special Admin Registration Key (unused & unexpired)
    const keyCheck = await AdminRegistrationKey.verifyKeyAvailable(String(registrationKey).trim());
    if (!keyCheck || !keyCheck.valid) {
      await AuditLog.record({
        eventType: "ADMIN_REGISTER_KEY_REJECTED",
        identifier: normalizedAdminId,
        role: ROLES.CITY_ADMIN,
        success: false,
        ipAddress: getClientIp(req),
        details: keyCheck?.reason || "Invalid Special Admin Registration Key.",
      });
      throw new ApiError(403, keyCheck?.reason || "Invalid Special Admin Registration Key.");
    }

    // 3. Hash both Password and Admin Login Access Key (never store plaintext)
    const [passwordHash, adminLoginKeyHash] = await Promise.all([
      bcrypt.hash(password, 10),
      bcrypt.hash(String(adminLoginKey).trim(), 10),
    ]);

    // 4. Create user with hardcoded CITY_ADMIN role (isSuperAdmin false by default)
    const newUser = await User.create({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      passwordHash,
      role: ROLES.CITY_ADMIN,
      department: null,
      phoneNumber: String(phone).trim(),
      isSuperAdmin: false,
      isActive: true,
    });

    // 5. Atomically consume the single-use registration key
    const consumedKey = await AdminRegistrationKey.consumeKey(String(registrationKey).trim(), newUser.id);
    if (!consumedKey) {
      await AuditLog.record({
        eventType: "ADMIN_REGISTER_KEY_RACE_BLOCKED",
        targetUserId: newUser.id,
        identifier: normalizedAdminId,
        role: ROLES.CITY_ADMIN,
        success: false,
        ipAddress: getClientIp(req),
        details: "One-time registration key was already consumed by another request.",
      });
      throw new ApiError(403, "This Special Admin Registration Key has already been used.");
    }

    // 6. Store City Administrator credentials record
    await CityAdministrator.create({
      adminId: normalizedAdminId,
      userId: newUser.id,
      adminLoginKeyHash,
      accountStatus: "ACTIVE",
    });

    await AuditLog.record({
      eventType: "ADMIN_REGISTER_SUCCESS",
      targetUserId: newUser.id,
      identifier: normalizedAdminId,
      role: ROLES.CITY_ADMIN,
      success: true,
      ipAddress: getClientIp(req),
      details: `City Administrator registered via one-time key '${consumedKey.label}'.`,
    });

    const token = generateToken(newUser);
    const safeUser = await enrichSafeUser(newUser);

    return res.status(201).json(
      new ApiResponse(
        201,
        { user: safeUser, token },
        "City Administrator account registered successfully. Your one-time registration key is now invalidated."
      )
    );
  } catch (error) {
    next(error);
  }
}

export async function loginCityAdminHandler(req, res, next) {
  try {
    const rawAdminId = req.body.adminId || req.body.identifier;
    const { password, adminLoginKey } = req.body;

    if (!rawAdminId || !password || !adminLoginKey) {
      throw new ApiError(400, "Admin ID, password, and Admin Login Access Key are all required.");
    }

    const adminId = String(rawAdminId).trim().toUpperCase();
    const adminRecord = await CityAdministrator.findByAdminId(adminId, true);

    if (!adminRecord) {
      // Check if a citizen/staff tried logging in via Admin portal
      const otherUser = await User.findByIdentifier(String(rawAdminId).trim());
      if (otherUser && otherUser.role !== ROLES.CITY_ADMIN) {
        const match = await bcrypt.compare(password, otherUser.passwordHash);
        if (match) {
          throw new ApiError(403, PORTAL_MISMATCH_MESSAGE);
        }
      }
      await AuditLog.record({
        eventType: "ADMIN_LOGIN_FAILED",
        identifier: adminId,
        role: ROLES.CITY_ADMIN,
        success: false,
        ipAddress: getClientIp(req),
        details: "Unknown Admin ID.",
      });
      throw new ApiError(401, "Invalid Admin ID, password, or Admin Login Access Key.");
    }

    const userBasic = await User.findById(adminRecord.userId);
    if (!userBasic) {
      throw new ApiError(401, "Invalid Admin ID, password, or Admin Login Access Key.");
    }
    const userWithHash = await User.findByEmail(userBasic.email);

    // Verify BOTH Password AND Admin Login Access Key against bcrypt hashes
    const [passwordOk, loginKeyOk] = await Promise.all([
      bcrypt.compare(password, userWithHash.passwordHash),
      bcrypt.compare(String(adminLoginKey).trim(), adminRecord.adminLoginKeyHash),
    ]);

    if (!passwordOk || !loginKeyOk) {
      await AuditLog.record({
        eventType: "ADMIN_LOGIN_FAILED",
        targetUserId: userBasic.id,
        identifier: adminId,
        role: ROLES.CITY_ADMIN,
        success: false,
        ipAddress: getClientIp(req),
        details: !passwordOk ? "Invalid password." : "Invalid Admin Login Access Key.",
      });
      throw new ApiError(401, "Invalid Admin ID, password, or Admin Login Access Key.");
    }

    if (userWithHash.isActive === false || adminRecord.accountStatus !== "ACTIVE") {
      throw new ApiError(403, "This administrator account is suspended or deactivated.");
    }

    assertPortalMatchesRole("admin", userWithHash.role);

    await AuditLog.record({
      eventType: "ADMIN_LOGIN_SUCCESS",
      targetUserId: userBasic.id,
      identifier: adminId,
      role: ROLES.CITY_ADMIN,
      success: true,
      ipAddress: getClientIp(req),
      details: "Authenticated with Admin ID + Password + Admin Login Access Key.",
    });

    const token = generateToken(userWithHash);
    const safeUser = await enrichSafeUser(userWithHash);

    return res.status(200).json(
      new ApiResponse(200, { user: safeUser, token }, "City Administration login successful.")
    );
  } catch (error) {
    next(error);
  }
}

/**
 * @route   POST /api/auth/admin/rotate-login-key
 * @desc    Securely rotate/reset the authenticated City Administrator's Login Access Key.
 *          Requires current password + current Login Access Key; revokes old JWTs and returns a fresh token.
 */
export async function rotateAdminLoginKeyHandler(req, res, next) {
  try {
    const { currentPassword, currentAdminLoginKey, newAdminLoginKey, confirmNewAdminLoginKey } = req.body;

    if (!currentPassword || !currentAdminLoginKey || !newAdminLoginKey) {
      throw new ApiError(400, "Current password, current login access key, and new login access key are required.");
    }
    if (String(newAdminLoginKey).trim().length < 6) {
      throw new ApiError(400, "New Admin Login Access Key must be at least 6 characters long.");
    }
    if (confirmNewAdminLoginKey !== undefined && newAdminLoginKey !== confirmNewAdminLoginKey) {
      throw new ApiError(400, "New Admin Login Access Key confirmation does not match.");
    }
    if (String(newAdminLoginKey).trim() === String(currentAdminLoginKey).trim()) {
      throw new ApiError(400, "New Admin Login Access Key must differ from the current key.");
    }

    const userWithHash = await User.findByEmail(req.user.email);
    const adminRecord = await CityAdministrator.findByUserId(req.user.id, true);
    if (!userWithHash || !adminRecord) {
      throw new ApiError(404, "City Administrator credentials record not found.");
    }

    const [passwordOk, keyOk] = await Promise.all([
      bcrypt.compare(currentPassword, userWithHash.passwordHash),
      bcrypt.compare(String(currentAdminLoginKey).trim(), adminRecord.adminLoginKeyHash),
    ]);

    if (!passwordOk || !keyOk) {
      await AuditLog.record({
        eventType: "ADMIN_LOGIN_KEY_ROTATE_FAILED",
        actorUserId: req.user.id,
        identifier: adminRecord.adminId,
        role: ROLES.CITY_ADMIN,
        success: false,
        ipAddress: getClientIp(req),
        details: "Verification failed during login key rotation.",
      });
      throw new ApiError(401, "Current password or current Admin Login Access Key is incorrect.");
    }

    const newHash = await bcrypt.hash(String(newAdminLoginKey).trim(), 10);
    await CityAdministrator.updateLoginKeyHash(req.user.id, newHash);
    const versionRes = await User.incrementTokenVersion(req.user.id);

    await AuditLog.record({
      eventType: "ADMIN_LOGIN_KEY_ROTATED",
      actorUserId: req.user.id,
      identifier: adminRecord.adminId,
      role: ROLES.CITY_ADMIN,
      success: true,
      ipAddress: getClientIp(req),
      details: "Admin Login Access Key rotated; prior sessions revoked.",
    });

    const refreshedUser = { ...userWithHash, tokenVersion: versionRes?.tokenVersion ?? (userWithHash.tokenVersion || 0) + 1 };
    const newToken = generateToken(refreshedUser);

    return res.status(200).json(
      new ApiResponse(
        200,
        { token: newToken },
        "Admin Login Access Key rotated successfully. All previous sessions have been invalidated."
      )
    );
  } catch (error) {
    next(error);
  }
}

// ============================================================================
// UNIFIED BACKWARD-COMPATIBLE LOGIN DISPATCHER
// ============================================================================
export async function loginHandler(req, res, next) {
  const portal = String(req.body.portal || "").trim().toLowerCase();
  if (portal === "department") return loginDepartmentEmployeeHandler(req, res, next);
  if (portal === "admin") return loginCityAdminHandler(req, res, next);
  if (portal === "citizen") return loginCitizenHandler(req, res, next);
  return next(new ApiError(400, "Please select a valid login portal ('citizen', 'department', or 'admin')."));
}

// ============================================================================
// OTP LOGIN & FORGOT PASSWORD (Citizen Portal convenience + general recovery)
// ============================================================================
export async function requestOtpLoginHandler(req, res, next) {
  try {
    const { phoneNumber, portal } = req.body;

    if (!phoneNumber || !isValidPhoneNumber(phoneNumber)) {
      throw new ApiError(400, "Please enter a valid 10-digit registered mobile number.");
    }
    if (!portal || !PORTAL_TO_ROLE[String(portal).trim().toLowerCase()]) {
      throw new ApiError(400, "Please select a valid login portal.");
    }
    if (String(portal).trim().toLowerCase() !== "citizen") {
      throw new ApiError(403, "OTP login is only enabled for the Citizen Portal.");
    }

    const user = await User.findByPhone(phoneNumber);
    if (!user) {
      throw new ApiError(404, "No account found registered with this mobile number.");
    }
    if (user.isActive === false) {
      throw new ApiError(403, "This account has been deactivated.");
    }
    assertPortalMatchesRole(portal, user.role);

    const otpCode = generateSixDigitOtp();
    await AuthOtp.create({
      userId: user.id,
      purpose: "LOGIN_OTP",
      target: user.normalizedPhone || phoneNumber,
      code: otpCode,
      ttlMinutes: 5,
    });

    console.log(`📱 [Auth OTP] Login OTP for ${user.email}: ${otpCode}`);

    return res.status(200).json(
      new ApiResponse(
        200,
        {
          expiresInSeconds: 300,
          maskedPhone: user.phoneNumber,
          ...(isDevPreview ? { devOtp: otpCode } : {}),
        },
        "A 6-digit OTP has been sent to your registered mobile number."
      )
    );
  } catch (error) {
    next(error);
  }
}

export async function verifyOtpLoginHandler(req, res, next) {
  try {
    const { phoneNumber, otp, portal } = req.body;

    if (!phoneNumber || !isValidPhoneNumber(phoneNumber)) {
      throw new ApiError(400, "A valid registered mobile number is required.");
    }
    if (!otp || String(otp).trim().length !== 6) {
      throw new ApiError(400, "Please enter the 6-digit OTP code.");
    }
    if (String(portal || "").trim().toLowerCase() !== "citizen") {
      throw new ApiError(403, "OTP login is only enabled for the Citizen Portal.");
    }

    const user = await User.findByPhone(phoneNumber);
    if (!user) {
      throw new ApiError(401, "Invalid mobile number or verification code.");
    }
    if (user.isActive === false) {
      throw new ApiError(403, "This account has been deactivated.");
    }
    assertPortalMatchesRole(portal, user.role);

    const result = await AuthOtp.verifyAndConsume({
      userId: user.id,
      purpose: "LOGIN_OTP",
      code: String(otp).trim(),
    });
    if (!result.valid) {
      throw new ApiError(401, result.reason);
    }

    const token = generateToken(user);
    const safeUser = await enrichSafeUser(user);
    return res.status(200).json(new ApiResponse(200, { user: safeUser, token }, "OTP verified. Login successful."));
  } catch (error) {
    next(error);
  }
}

export async function forgotPasswordHandler(req, res, next) {
  try {
    const identifier = req.body.identifier || req.body.email || req.body.phoneNumber;
    if (!identifier || !String(identifier).trim()) {
      throw new ApiError(400, "Please provide your registered email address or mobile number.");
    }

    const user = await User.findByIdentifier(String(identifier).trim());
    if (!user) {
      return res.status(200).json(
        new ApiResponse(
          200,
          { expiresInSeconds: 600 },
          "If an account matches that email or mobile number, a 6-digit password reset code has been sent."
        )
      );
    }

    const resetOtp = generateSixDigitOtp();
    await AuthOtp.create({
      userId: user.id,
      purpose: "PASSWORD_RESET",
      target: String(identifier).trim(),
      code: resetOtp,
      ttlMinutes: 10,
    });

    console.log(`🔑 [Password Reset OTP] Code for ${user.email}: ${resetOtp}`);

    return res.status(200).json(
      new ApiResponse(
        200,
        {
          expiresInSeconds: 600,
          ...(isDevPreview ? { devOtp: resetOtp } : {}),
        },
        "If an account matches that email or mobile number, a 6-digit password reset code has been sent."
      )
    );
  } catch (error) {
    next(error);
  }
}

export async function resetPasswordHandler(req, res, next) {
  try {
    const identifier = req.body.identifier || req.body.email || req.body.phoneNumber;
    const { otp, newPassword } = req.body;

    if (!identifier || !String(identifier).trim()) {
      throw new ApiError(400, "Email address or mobile number is required.");
    }
    if (!otp || String(otp).trim().length !== 6) {
      throw new ApiError(400, "A valid 6-digit reset code is required.");
    }
    if (!newPassword || newPassword.length < 6) {
      throw new ApiError(400, "New password must be at least 6 characters long.");
    }

    const user = await User.findByIdentifier(String(identifier).trim());
    if (!user) {
      throw new ApiError(400, "Invalid verification code or account identifier.");
    }

    const result = await AuthOtp.verifyAndConsume({
      userId: user.id,
      purpose: "PASSWORD_RESET",
      code: String(otp).trim(),
    });
    if (!result.valid) {
      throw new ApiError(400, result.reason);
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await User.updatePassword(user.id, passwordHash);

    await AuditLog.record({
      eventType: "PASSWORD_RESET",
      targetUserId: user.id,
      identifier: user.email,
      role: user.role,
      success: true,
      ipAddress: getClientIp(req),
      details: "Password reset via verified OTP; previous sessions revoked.",
    });

    return res.status(200).json(
      new ApiResponse(200, null, "Password reset successfully. Please log in with your new password.")
    );
  } catch (error) {
    next(error);
  }
}

export async function logoutHandler(req, res, next) {
  try {
    if (req.user?.id) {
      await User.incrementTokenVersion(req.user.id);
    }
    return res.status(200).json(new ApiResponse(200, null, "Logged out successfully. Session invalidated."));
  } catch (error) {
    next(error);
  }
}

export async function verifyAuthHandler(req, res, next) {
  try {
    if (!req.user) {
      throw new ApiError(401, "Authentication token verification failed.");
    }
    return res.status(200).json(new ApiResponse(200, { user: req.user }, "Session verified."));
  } catch (error) {
    next(error);
  }
}
