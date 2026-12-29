/**
 * complaint.controller.js
 *
 * Main Complaint Controller for Express + PostgreSQL with strict RBAC enforcement.
 */

import Complaint from "../models/Complaint.js";
import { query } from "../config/db.js";
import { ApiResponse } from "../utils/apiResponse.js";
import { ApiError } from "../utils/apiError.js";
import { ROLES } from "../utils/rbac.js";
import {
  routeDepartmentHook,
  calculatePriorityScoreHook,
  calculateSlaDeadlineHook,
  onComplaintCreatedHook,
  onComplaintStatusChangedHook,
  onComplaintUpvotedHook,
} from "../services/hooks/businessLogicHooks.js";

export const DUPLICATE_COMPLAINT_RADIUS_METERS = 100;

/**
 * Helper to verify department staff can only access complaints assigned to their own department
 */
function assertDepartmentOwnership(user, targetDepartment) {
  if (user.role === ROLES.DEPARTMENT_STAFF) {
    if (!user.department || (targetDepartment || "").toLowerCase() !== user.department.toLowerCase()) {
      throw new ApiError(
        403,
        "Access forbidden. You are only authorized to access complaints assigned to your own department."
      );
    }
  }
}

/**
 * Sanitize reporter email/PII for non-admin, non-owner viewers
 */
function sanitizeComplaintForViewer(complaint, user) {
  if (!complaint) return complaint;
  const isOwner = complaint.reportedBy?.id && Number(complaint.reportedBy.id) === Number(user.id);
  const isAdmin = user.role === ROLES.CITY_ADMIN;

  if (isAdmin || isOwner) {
    return { ...complaint, isOwner: Boolean(isOwner) };
  }

  return {
    ...complaint,
    isOwner: false,
    reportedBy: complaint.reportedBy
      ? {
          id: complaint.reportedBy.id,
          name: complaint.reportedBy.name,
          role: complaint.reportedBy.role,
        }
      : null,
  };
}

/**
 * @route   POST /api/complaints
 * @desc    Submit a new civic complaint (checks for active duplicates within radius)
 * @access  Private (CITIZEN only)
 */
export async function createComplaintHandler(req, res, next) {
  try {
    const {
      title,
      category,
      description,
      location,
      address,
      lat,
      lng,
      photoUrl,
    } = req.body;

    if (!category) throw new ApiError(400, "Category is required (pothole, garbage, streetlight, water, other)");
    if (!description || description.trim().length < 5) {
      throw new ApiError(400, "Description must be at least 5 characters long");
    }

    const finalAddress = address || (typeof location === "string" ? location : location?.address);
    const finalLat = lat !== undefined && lat !== null ? Number(lat) : location?.lat || 23.3441;
    const finalLng = lng !== undefined && lng !== null ? Number(lng) : location?.lng || 85.3096;

    if (!finalAddress) {
      throw new ApiError(400, "Location address is required");
    }

    const existingDuplicate = await Complaint.findActiveDuplicate({
      category,
      lat: finalLat,
      lng: finalLng,
      address: finalAddress,
      radiusMeters: DUPLICATE_COMPLAINT_RADIUS_METERS,
    });

    if (existingDuplicate) {
      return res.status(200).json(
        new ApiResponse(
          200,
          {
            isDuplicate: true,
            duplicateComplaint: sanitizeComplaintForViewer(existingDuplicate, req.user),
          },
          "A matching active complaint already exists in this area."
        )
      );
    }

    const categoryTitleMap = {
      pothole: "Pothole / Road Damage Reported",
      garbage: "Garbage Overflow / Waste Clearance",
      streetlight: "Faulty Streetlight Hazard",
      water: "Water Pipeline Leakage",
      other: "Civic Issue Reported",
    };
    const finalTitle = title || `${categoryTitleMap[category] || "Civic Complaint"} at ${finalAddress.substring(0, 30)}`;

    const assignedDepartment = await routeDepartmentHook({
      category,
      title: finalTitle,
      description,
      location: { address: finalAddress, lat: finalLat, lng: finalLng },
    });

    const slaDeadline = await calculateSlaDeadlineHook({ category, department: assignedDepartment });

    // Authoritative ownership always comes from verified DB user
    const reportedBy = req.user.id;
    const finalCitizenName = req.user.name;

    const initialPriority = await calculatePriorityScoreHook({
      upvotes: [],
      upvoteCount: 0,
      createdAt: new Date(),
    });

    const complaint = await Complaint.create({
      title: finalTitle,
      category,
      description: description.trim(),
      photoUrl: req.body.photoUrl || photoUrl || null,
      address: finalAddress,
      lat: finalLat,
      lng: finalLng,
      status: "Pending",
      department: assignedDepartment,
      reportedBy,
      citizenName: finalCitizenName,
      priorityScore: initialPriority,
      slaDeadline,
    });

    await onComplaintCreatedHook(complaint, req.user);

    return res.status(201).json(
      new ApiResponse(
        201,
        {
          isDuplicate: false,
          ...sanitizeComplaintForViewer(complaint, req.user),
        },
        "Complaint submitted and auto-routed successfully"
      )
    );
  } catch (error) {
    next(error);
  }
}

/**
 * @route   GET /api/complaints
 * @desc    Get complaints list strictly scoped to caller's role & department
 * @access  Private (Authenticated)
 */
export async function getComplaintsHandler(req, res, next) {
  try {
    const {
      status,
      category,
      department,
      search,
      sortBy = "createdAt",
      sortOrder = "desc",
      page = 1,
      limit = 50,
    } = req.query;

    let scopedDepartment = department;

    // Enforce strict department isolation for DEPARTMENT_STAFF
    if (req.user.role === ROLES.DEPARTMENT_STAFF) {
      if (!req.user.department) {
        throw new ApiError(403, "No department is assigned to your staff account.");
      }
      if (department && department !== "all" && department.toLowerCase() !== req.user.department.toLowerCase()) {
        throw new ApiError(
          403,
          "Access forbidden. You cannot view complaints assigned to another department."
        );
      }
      scopedDepartment = req.user.department;
    }

    const pageNumber = Math.max(1, parseInt(page, 10));
    const limitNumber = Math.min(100, Math.max(1, parseInt(limit, 10)));
    const offset = (pageNumber - 1) * limitNumber;

    const [complaints, totalCount] = await Promise.all([
      Complaint.findWithFilters({
        status,
        category,
        department: scopedDepartment,
        search,
        sortBy,
        sortOrder,
        limit: limitNumber,
        offset,
      }),
      Complaint.countWithFilters({ status, category, department: scopedDepartment, search }),
    ]);

    const safeComplaints = complaints.map((c) => sanitizeComplaintForViewer(c, req.user));

    return res.status(200).json(
      new ApiResponse(
        200,
        safeComplaints,
        "Complaints retrieved successfully",
        {
          total: totalCount,
          page: pageNumber,
          limit: limitNumber,
          totalPages: Math.ceil(totalCount / limitNumber) || 1,
        }
      )
    );
  } catch (error) {
    next(error);
  }
}

/**
 * @route   GET /api/complaints/:id
 * @desc    Get single complaint by integer ID or ticket ID (enforces dept isolation)
 * @access  Private (Authenticated)
 */
export async function getComplaintByIdHandler(req, res, next) {
  try {
    const { id } = req.params;

    const complaint = await Complaint.findById(id);
    if (!complaint) {
      throw new ApiError(404, `Complaint with ID or Ticket '${id}' not found`);
    }

    assertDepartmentOwnership(req.user, complaint.department);

    return res.status(200).json(
      new ApiResponse(
        200,
        sanitizeComplaintForViewer(complaint, req.user),
        "Complaint details retrieved successfully"
      )
    );
  } catch (error) {
    next(error);
  }
}

/**
 * @route   PATCH /api/complaints/:id/status
 * @desc    Update complaint status (DEPARTMENT_STAFF for own dept, or CITIZEN verifying own complaint)
 * @access  Private (DEPARTMENT_STAFF or CITIZEN)
 */
export async function updateComplaintStatusHandler(req, res, next) {
  try {
    const { id } = req.params;
    const { status, remarks, resolutionProofUrl, resolutionPhotoUrl, isResolved } = req.body;

    const existing = await Complaint.findById(id);
    if (!existing) {
      throw new ApiError(404, `Complaint with ID '${id}' not found`);
    }

    const previousStatus = existing.status;
    let targetStatus = status;

    if (req.user.role === ROLES.CITIZEN) {
      // Citizens may ONLY verify or reopen their OWN complaint when it is Pending Verification
      const isOwner = existing.reportedBy?.id && Number(existing.reportedBy.id) === Number(req.user.id);
      if (!isOwner) {
        throw new ApiError(403, "Access forbidden. You can only verify resolution of your own reported complaints.");
      }
      if (existing.status !== "Pending Verification") {
        throw new ApiError(403, "Only complaints awaiting verification can be verified or reopened by a citizen.");
      }
      if (isResolved !== undefined) {
        targetStatus = isResolved ? "Resolved" : "Pending";
      }
      if (!["Resolved", "Pending"].includes(targetStatus)) {
        throw new ApiError(403, "Citizens can only confirm resolution ('Resolved') or reopen ('Pending').");
      }
    } else if (req.user.role === ROLES.DEPARTMENT_STAFF) {
      assertDepartmentOwnership(req.user, existing.department);
      const staffAllowed = ["Reported", "Pending", "Assigned", "In Progress", "Pending Verification", "Resolved"];
      if (!targetStatus || !staffAllowed.includes(targetStatus)) {
        throw new ApiError(400, `Invalid status. Allowed values: [${staffAllowed.join(", ")}]`);
      }
    } else {
      throw new ApiError(403, `Role '${req.user.role}' is not authorized to change complaint status.`);
    }

    const finalResolutionUrl =
      resolutionProofUrl ||
      resolutionPhotoUrl ||
      req.body.photoUrl ||
      existing.resolutionProofUrl ||
      existing.resolutionPhotoUrl;

    if ((targetStatus === "Resolved" || targetStatus === "Pending Verification") && !finalResolutionUrl) {
      throw new ApiError(400, "Resolution proof photo is required when marking a complaint as fixed or resolved.");
    }

    const complaintDbId = existing._id || existing.dbId || existing.id;

    await Complaint.updateStatus(complaintDbId, {
      status: targetStatus,
      remarks:
        remarks ||
        (req.user.role === ROLES.CITIZEN
          ? targetStatus === "Resolved"
            ? "Citizen verified resolution on the ground."
            : "Citizen reopened complaint — issue not resolved satisfactorily."
          : null),
      officerName: req.user.name,
      changedBy: req.user.id,
      resolutionProofUrl: finalResolutionUrl,
    });

    if (previousStatus === "Pending Verification" && targetStatus === "Pending") {
      await query(
        "UPDATE complaints SET reopen_count = COALESCE(reopen_count, 0) + 1, updated_at = CURRENT_TIMESTAMP WHERE id = $1",
        [complaintDbId]
      );
    }

    const refreshed = await Complaint.findById(complaintDbId);
    await onComplaintStatusChangedHook(refreshed, previousStatus, targetStatus, req.user);

    return res.status(200).json(
      new ApiResponse(
        200,
        sanitizeComplaintForViewer(refreshed, req.user),
        `Complaint status updated to '${targetStatus}' successfully`
      )
    );
  } catch (error) {
    next(error);
  }
}

/**
 * @route   POST /api/complaints/:id/upvote
 * @desc    Upvote a complaint (strictly uses authenticated req.user.id)
 * @access  Private (CITIZEN only)
 */
export async function upvoteComplaintHandler(req, res, next) {
  try {
    const { id } = req.params;

    const existing = await Complaint.findById(id);
    if (!existing) {
      throw new ApiError(404, `Complaint with ID '${id}' not found`);
    }

    // Never trust client-supplied userId/email/header — always use verified DB user ID
    const userId = req.user.id;
    const complaintDbId = existing._id || existing.dbId || existing.id;
    const result = await Complaint.addUpvote(complaintDbId, userId);

    if (result.alreadyUpvoted) {
      throw new ApiError(409, "You have already upvoted this complaint.");
    }

    await onComplaintUpvotedHook(result.complaint, req.user);

    const refreshed = await Complaint.findById(complaintDbId);

    return res.status(200).json(
      new ApiResponse(
        200,
        {
          id: refreshed.id,
          ticketId: refreshed.ticketId,
          upvoteCount: refreshed.upvoteCount,
          upvotes: refreshed.upvotes,
          priorityScore: refreshed.priorityScore,
          upvoteUserIds: refreshed.upvoteUserIds,
        },
        "Complaint upvoted successfully"
      )
    );
  } catch (error) {
    next(error);
  }
}

/**
 * @route   POST /api/complaints/:id/resolve
 * @desc    Upload resolution proof photo & mark resolved (DEPARTMENT_STAFF own dept only)
 * @access  Private (DEPARTMENT_STAFF only)
 */
export async function resolveComplaintHandler(req, res, next) {
  try {
    const { id } = req.params;
    const { remarks } = req.body;
    const resolutionProofUrl = req.body.resolutionProofUrl || req.body.photoUrl;

    if (!resolutionProofUrl) {
      throw new ApiError(400, "A resolution proof photo is required to mark a complaint as Resolved.");
    }

    const existing = await Complaint.findById(id);
    if (!existing) {
      throw new ApiError(404, `Complaint with ID '${id}' not found`);
    }

    assertDepartmentOwnership(req.user, existing.department);

    const previousStatus = existing.status;
    const complaintDbId = existing._id || existing.dbId || existing.id;

    const resolvedComplaint = await Complaint.updateStatus(complaintDbId, {
      status: "Pending Verification",
      remarks: remarks || "Issue resolved with attached proof of work. Awaiting citizen verification.",
      officerName: req.user.name,
      changedBy: req.user.id,
      resolutionProofUrl,
    });

    await onComplaintStatusChangedHook(resolvedComplaint, previousStatus, "Pending Verification", req.user);

    return res.status(200).json(
      new ApiResponse(200, resolvedComplaint, "Resolution proof uploaded and submitted for citizen verification")
    );
  } catch (error) {
    next(error);
  }
}
