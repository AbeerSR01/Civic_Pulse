/**
 * user.controller.js
 *
 * User profile and user-specific complaint controller with strict RBAC authorization.
 */

import User from "../models/User.js";
import Complaint from "../models/Complaint.js";
import { ApiResponse } from "../utils/apiResponse.js";
import { ApiError } from "../utils/apiError.js";
import { ROLES, sanitizeUser } from "../utils/rbac.js";

/**
 * @route   GET /api/users/me
 * @desc    Get currently authenticated user's profile and quick stats
 * @access  Private (Authenticated)
 */
export async function getMeHandler(req, res, next) {
  try {
    if (!req.user) {
      throw new ApiError(401, "Unauthorized: User not found in request context");
    }

    const stats = await User.getUserStats(req.user.id);

    return res.status(200).json(
      new ApiResponse(
        200,
        {
          user: sanitizeUser(req.user),
          stats,
        },
        "User profile retrieved successfully"
      )
    );
  } catch (error) {
    next(error);
  }
}

/**
 * @route   GET /api/users/:id/complaints
 * @desc    Get all complaints reported by a specific user.
 *          Citizens may only access their own; Admins may access any.
 * @access  Private (CITIZEN self or CITY_ADMIN)
 */
export async function getUserComplaintsHandler(req, res, next) {
  try {
    const { id } = req.params;

    let targetUserId = id === "me" ? req.user.id : Number(id);

    if (req.user.role === ROLES.CITIZEN && targetUserId !== Number(req.user.id)) {
      throw new ApiError(403, "Access forbidden. You can only view your own complaint history.");
    }
    if (req.user.role === ROLES.DEPARTMENT_STAFF) {
      throw new ApiError(403, "Access forbidden. Department staff cannot query individual citizen histories.");
    }

    const user = await User.findById(targetUserId);
    if (!user) {
      throw new ApiError(404, `User with ID '${id}' not found`);
    }

    const complaints = await Complaint.findByReportedBy(user.id);

    return res.status(200).json(
      new ApiResponse(
        200,
        complaints,
        `Retrieved ${complaints.length} complaints for user '${user.name}'`,
        { count: complaints.length }
      )
    );
  } catch (error) {
    next(error);
  }
}
