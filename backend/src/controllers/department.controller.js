/**
 * department.controller.js
 *
 * Municipal Department Controller with strict RBAC management.
 */

import Department from "../models/Department.js";
import { ApiResponse } from "../utils/apiResponse.js";
import { ApiError } from "../utils/apiError.js";
import { ROLES } from "../utils/rbac.js";

/**
 * @route   GET /api/departments
 * @desc    Get departments with workload stats.
 *          CITY_ADMIN sees all departments; DEPARTMENT_STAFF sees only their own.
 * @access  Private (CITY_ADMIN, DEPARTMENT_STAFF)
 */
export async function getDepartmentsHandler(req, res, next) {
  try {
    let departmentStats = await Department.getWorkloadStats();

    if (req.user.role === ROLES.DEPARTMENT_STAFF) {
      departmentStats = departmentStats.filter(
        (d) => (d.name || "").toLowerCase() === (req.user.department || "").toLowerCase()
      );
    }

    return res.status(200).json(
      new ApiResponse(200, departmentStats, "Departments and workload statistics retrieved successfully")
    );
  } catch (error) {
    next(error);
  }
}

/**
 * @route   POST /api/departments
 * @desc    Create a new municipal department
 * @access  Private (CITY_ADMIN only)
 */
export async function createDepartmentHandler(req, res, next) {
  try {
    const { name, code, description = "", contactEmail = null, assignedCategories = [] } = req.body;

    if (!name || name.trim().length < 2) {
      throw new ApiError(400, "Department name is required.");
    }
    const finalCode = (code || name.trim().replace(/\s+/g, "_")).toUpperCase();

    const existing = await Department.findByName(name.trim());
    if (existing) {
      throw new ApiError(409, `Department '${name}' already exists.`);
    }

    const categories = Array.isArray(assignedCategories)
      ? assignedCategories
      : typeof assignedCategories === "string" && assignedCategories.trim()
      ? assignedCategories.split(",").map((c) => c.trim().toLowerCase()).filter(Boolean)
      : [];

    const dept = await Department.create({
      name: name.trim(),
      code: finalCode,
      description: description.trim(),
      contactEmail: contactEmail ? contactEmail.trim() : null,
      assignedCategories: categories,
    });

    return res.status(201).json(
      new ApiResponse(201, dept, `Department '${dept.name}' created successfully.`)
    );
  } catch (error) {
    next(error);
  }
}

/**
 * @route   PATCH /api/departments/:id
 * @desc    Update a municipal department
 * @access  Private (CITY_ADMIN only)
 */
export async function updateDepartmentHandler(req, res, next) {
  try {
    const { id } = req.params;
    const { description, contactEmail, assignedCategories, isActive } = req.body;

    const existing = await Department.findById(Number(id));
    if (!existing) {
      throw new ApiError(404, `Department with ID '${id}' not found.`);
    }

    const updated = await Department.update(existing.id, {
      description,
      contactEmail,
      assignedCategories,
      isActive,
    });

    return res.status(200).json(
      new ApiResponse(200, updated, "Department updated successfully.")
    );
  } catch (error) {
    next(error);
  }
}
