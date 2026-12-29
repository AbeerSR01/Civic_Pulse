/**
 * admin.controller.js
 *
 * Privileged Administration Controller (CITY_ADMIN / Super Admin only).
 * Manages:
 * - Users, Department Staff & City Admin listing (with employeeId / adminId)
 * - Pre-approved Employee Registry (City Admin maintains approved Employee IDs)
 * - One-Time Special Admin Registration Keys (Super Admin generates hashed single-use keys)
 * - Security & Registration Audit Logs
 */

import bcrypt from "bcryptjs";
import User from "../models/User.js";
import Department from "../models/Department.js";
import EmployeeRegistry from "../models/EmployeeRegistry.js";
import DepartmentEmployee from "../models/DepartmentEmployee.js";
import CityAdministrator from "../models/CityAdministrator.js";
import AdminRegistrationKey, { generateSecureRegistrationKey } from "../models/AdminRegistrationKey.js";
import AuditLog from "../models/AuditLog.js";
import { ApiResponse } from "../utils/apiResponse.js";
import { ApiError } from "../utils/apiError.js";
import { ROLES, isValidEmail, isValidPhoneNumber, sanitizeUser } from "../utils/rbac.js";

function getClientIp(req) {
  return String(req.ip || req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "unknown");
}

export async function listUsersHandler(req, res, next) {
  try {
    const { role, department } = req.query;
    const users = await User.findAll({ role, department });

    const enriched = await Promise.all(
      users.map(async (u) => {
        const safe = sanitizeUser(u);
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
      })
    );

    return res.status(200).json(new ApiResponse(200, enriched, "Users retrieved successfully."));
  } catch (error) {
    next(error);
  }
}

export async function listEmployeeRegistryHandler(req, res, next) {
  try {
    const { department } = req.query;
    const entries = await EmployeeRegistry.findAll({ departmentName: department });
    return res.status(200).json(new ApiResponse(200, entries, "Employee registry retrieved successfully."));
  } catch (error) {
    next(error);
  }
}

export async function addEmployeeRegistryHandler(req, res, next) {
  try {
    const { employeeId, department, designation, expectedName = null } = req.body;
    const normalizedEmpId = employeeId ? String(employeeId).trim().toUpperCase() : "";

    if (!normalizedEmpId || normalizedEmpId.length < 4) {
      throw new ApiError(400, "A valid Employee ID is required (minimum 4 characters).");
    }
    if (!department || !department.trim()) {
      throw new ApiError(400, "Department is required.");
    }
    if (!designation || designation.trim().length < 2) {
      throw new ApiError(400, "Designation is required.");
    }

    const deptRecord = await Department.findByName(department.trim());
    if (!deptRecord) {
      throw new ApiError(400, `Department '${department}' does not exist.`);
    }

    const existing = await EmployeeRegistry.findByEmployeeId(normalizedEmpId);
    if (existing) {
      throw new ApiError(409, `Employee ID '${normalizedEmpId}' is already in the registry.`);
    }

    const created = await EmployeeRegistry.create({
      employeeId: normalizedEmpId,
      departmentId: deptRecord.id,
      departmentName: deptRecord.name,
      designation: designation.trim(),
      expectedName: expectedName ? String(expectedName).trim() : null,
      createdBy: req.user.id,
    });

    await AuditLog.record({
      eventType: "REGISTRY_EMPLOYEE_ADDED",
      actorUserId: req.user.id,
      identifier: normalizedEmpId,
      role: ROLES.DEPARTMENT_STAFF,
      success: true,
      ipAddress: getClientIp(req),
      details: `Pre-approved Employee ID ${normalizedEmpId} added for ${deptRecord.name} (${designation.trim()}).`,
    });

    return res.status(201).json(
      new ApiResponse(201, created, `Employee ID '${normalizedEmpId}' added to approved registry.`)
    );
  } catch (error) {
    next(error);
  }
}

export async function createDepartmentStaffHandler(req, res, next) {
  try {
    const { name, employeeId, email, phoneNumber, password, department, designation = "Staff Officer" } = req.body;

    if (!name || name.trim().length < 2) {
      throw new ApiError(400, "Full name is required.");
    }
    if (!email || !isValidEmail(email)) {
      throw new ApiError(400, "A valid email address is required.");
    }
    if (!phoneNumber || !isValidPhoneNumber(phoneNumber)) {
      throw new ApiError(400, "A valid 10-digit mobile number is required.");
    }
    if (!password || password.length < 6) {
      throw new ApiError(400, "Temporary password must be at least 6 characters long.");
    }
    if (!department || !department.trim()) {
      throw new ApiError(400, "Department assignment is required for department staff.");
    }

    const deptRecord = await Department.findByName(department.trim());
    if (!deptRecord) {
      throw new ApiError(400, `Department '${department}' does not exist.`);
    }

    const finalEmpId = (employeeId || `${deptRecord.code.slice(0, 3)}${Date.now().toString().slice(-6)}`).trim().toUpperCase();

    if (await DepartmentEmployee.findByEmployeeId(finalEmpId)) {
      throw new ApiError(409, "This Employee ID is already registered. Please log in using your existing credentials.");
    }
    if (await User.findByEmail(email)) {
      throw new ApiError(409, "An account with this email address already exists.");
    }
    if (await User.findByPhone(phoneNumber)) {
      throw new ApiError(409, "An account with this mobile number already exists.");
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const newStaff = await User.create({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      passwordHash,
      role: ROLES.DEPARTMENT_STAFF,
      department: deptRecord.name,
      phoneNumber: phoneNumber.trim(),
      isSuperAdmin: false,
      isActive: true,
    });

    if (!(await EmployeeRegistry.findByEmployeeId(finalEmpId))) {
      await EmployeeRegistry.create({
        employeeId: finalEmpId,
        departmentId: deptRecord.id,
        departmentName: deptRecord.name,
        designation: designation.trim(),
        expectedName: name.trim(),
        createdBy: req.user.id,
      });
    }
    await EmployeeRegistry.markClaimed(finalEmpId, newStaff.id);

    await DepartmentEmployee.create({
      employeeId: finalEmpId,
      userId: newStaff.id,
      departmentId: deptRecord.id,
      designation: designation.trim(),
      registrationStatus: "VERIFIED",
    });

    await AuditLog.record({
      eventType: "ADMIN_CREATED_STAFF",
      actorUserId: req.user.id,
      targetUserId: newStaff.id,
      identifier: finalEmpId,
      role: ROLES.DEPARTMENT_STAFF,
      success: true,
      ipAddress: getClientIp(req),
      details: `City Admin provisioned staff ${name.trim()} (${finalEmpId}) for ${deptRecord.name}.`,
    });

    return res.status(201).json(
      new ApiResponse(
        201,
        { ...sanitizeUser(newStaff), employeeId: finalEmpId, designation: designation.trim() },
        `Department staff account '${finalEmpId}' created for '${deptRecord.name}'.`
      )
    );
  } catch (error) {
    next(error);
  }
}

export async function updateDepartmentStaffHandler(req, res, next) {
  try {
    const { id } = req.params;
    const { department, isActive } = req.body;

    if (req.body.role !== undefined || req.body.isSuperAdmin !== undefined) {
      throw new ApiError(403, "User roles and super administrator privileges cannot be modified.");
    }

    const target = await User.findById(Number(id));
    if (!target) {
      throw new ApiError(404, `User with ID '${id}' not found.`);
    }

    if (target.role !== ROLES.DEPARTMENT_STAFF) {
      throw new ApiError(403, "Only department staff accounts can be managed via this endpoint.");
    }

    let resolvedDepartment = undefined;
    if (department !== undefined) {
      const deptRecord = await Department.findByName(String(department).trim());
      if (!deptRecord) {
        throw new ApiError(400, `Department '${department}' does not exist.`);
      }
      resolvedDepartment = deptRecord.name;
      await DepartmentEmployee.updateDepartment(target.id, deptRecord.id);
    }

    const updated = await User.updateStaff(target.id, {
      department: resolvedDepartment,
      isActive: isActive !== undefined ? Boolean(isActive) : undefined,
    });

    return res.status(200).json(
      new ApiResponse(200, sanitizeUser(updated), "Department staff account updated successfully.")
    );
  } catch (error) {
    next(error);
  }
}

export async function listAdminRegistrationKeysHandler(req, res, next) {
  try {
    const keys = await AdminRegistrationKey.findAll();
    return res.status(200).json(new ApiResponse(200, keys, "Registration key metadata retrieved."));
  } catch (error) {
    next(error);
  }
}

export async function generateAdminRegistrationKeyHandler(req, res, next) {
  try {
    const { label = "Authorized City Admin Invite", expiresInDays = 7 } = req.body;
    const rawKey = generateSecureRegistrationKey();

    const metadata = await AdminRegistrationKey.create({
      rawKey,
      label: String(label).trim(),
      expiresInDays: Math.min(90, Math.max(1, Number(expiresInDays) || 7)),
      createdBy: req.user.id,
    });

    await AuditLog.record({
      eventType: "ADMIN_REG_KEY_GENERATED",
      actorUserId: req.user.id,
      identifier: `KEY#${metadata.id}`,
      role: ROLES.CITY_ADMIN,
      success: true,
      ipAddress: getClientIp(req),
      details: `One-time registration key generated (expires ${metadata.expiresAt}).`,
    });

    // Return plaintext key ONCE on creation; database stores SHA-256 hash only
    return res.status(201).json(
      new ApiResponse(
        201,
        {
          ...metadata,
          oneTimeKey: rawKey,
        },
        "One-time Special Admin Registration Key generated. Copy it now — it will never be shown again."
      )
    );
  } catch (error) {
    next(error);
  }
}

export async function createCityAdminHandler(req, res, next) {
  try {
    const { name, adminId, email, phoneNumber, password, adminLoginKey } = req.body;

    if (!name || name.trim().length < 2) {
      throw new ApiError(400, "Full name is required.");
    }
    if (!email || !isValidEmail(email)) {
      throw new ApiError(400, "A valid email address is required.");
    }
    if (!phoneNumber || !isValidPhoneNumber(phoneNumber)) {
      throw new ApiError(400, "A valid 10-digit mobile number is required.");
    }
    if (!password || password.length < 6) {
      throw new ApiError(400, "Password must be at least 6 characters long.");
    }
    if (!adminLoginKey || String(adminLoginKey).trim().length < 6) {
      throw new ApiError(400, "An Admin Login Access Key (min 6 chars) is required.");
    }

    const finalAdminId = (adminId || `CITYADMIN${Date.now().toString().slice(-4)}`).trim().toUpperCase();

    if (await CityAdministrator.findByAdminId(finalAdminId)) {
      throw new ApiError(409, `Admin ID '${finalAdminId}' is already registered.`);
    }
    if (await User.findByEmail(email)) {
      throw new ApiError(409, "An account with this email address already exists.");
    }
    if (await User.findByPhone(phoneNumber)) {
      throw new ApiError(409, "An account with this mobile number already exists.");
    }

    const [passwordHash, adminLoginKeyHash] = await Promise.all([
      bcrypt.hash(password, 10),
      bcrypt.hash(String(adminLoginKey).trim(), 10),
    ]);

    const newAdmin = await User.create({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      passwordHash,
      role: ROLES.CITY_ADMIN,
      department: null,
      phoneNumber: phoneNumber.trim(),
      isSuperAdmin: false,
      isActive: true,
    });

    await CityAdministrator.create({
      adminId: finalAdminId,
      userId: newAdmin.id,
      adminLoginKeyHash,
      accountStatus: "ACTIVE",
    });

    await AuditLog.record({
      eventType: "SUPER_ADMIN_CREATED_ADMIN",
      actorUserId: req.user.id,
      targetUserId: newAdmin.id,
      identifier: finalAdminId,
      role: ROLES.CITY_ADMIN,
      success: true,
      ipAddress: getClientIp(req),
      details: `Super Admin provisioned City Admin ${finalAdminId}.`,
    });

    return res.status(201).json(
      new ApiResponse(
        201,
        { ...sanitizeUser(newAdmin), adminId: finalAdminId },
        "City Administrator account created successfully."
      )
    );
  } catch (error) {
    next(error);
  }
}

export async function getAuditLogsHandler(req, res, next) {
  try {
    const logs = await AuditLog.findRecent(req.query.limit || 50);
    return res.status(200).json(new ApiResponse(200, logs, "Audit logs retrieved successfully."));
  } catch (error) {
    next(error);
  }
}
