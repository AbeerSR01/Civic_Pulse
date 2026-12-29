/**
 * EmployeeRegistry.js
 *
 * Pre-approved Department Employee Registry maintained by City Administration.
 * Only Employee IDs listed here (and matching the selected department) may register
 * via the Department Staff Portal.
 */

import { query } from "../config/db.js";

export const EmployeeRegistry = {
  async create({ employeeId, departmentId = null, departmentName, designation, expectedName = null, createdBy = null }) {
    const res = await query(
      `INSERT INTO employee_registry (employee_id, department_id, department_name, designation, expected_name, created_by)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, employee_id AS "employeeId", department_id AS "departmentId",
                 department_name AS "departmentName", designation, expected_name AS "expectedName",
                 is_claimed AS "isClaimed", claimed_by_user_id AS "claimedByUserId",
                 created_by AS "createdBy", created_at AS "createdAt", claimed_at AS "claimedAt"`,
      [
        employeeId.trim().toUpperCase(),
        departmentId,
        departmentName.trim(),
        designation.trim(),
        expectedName ? expectedName.trim() : null,
        createdBy,
      ]
    );
    return res.rows[0];
  },

  async findByEmployeeId(employeeId) {
    if (!employeeId) return null;
    const res = await query(
      `SELECT id, employee_id AS "employeeId", department_id AS "departmentId",
              department_name AS "departmentName", designation, expected_name AS "expectedName",
              is_claimed AS "isClaimed", claimed_by_user_id AS "claimedByUserId",
              created_by AS "createdBy", created_at AS "createdAt", claimed_at AS "claimedAt"
       FROM employee_registry
       WHERE UPPER(employee_id) = UPPER($1)
       LIMIT 1`,
      [String(employeeId).trim()]
    );
    return res.rows[0] || null;
  },

  async findAll({ departmentName = null } = {}) {
    const hasFilter = departmentName && departmentName !== "all";
    const res = await query(
      `SELECT id, employee_id AS "employeeId", department_id AS "departmentId",
              department_name AS "departmentName", designation, expected_name AS "expectedName",
              is_claimed AS "isClaimed", claimed_by_user_id AS "claimedByUserId",
              created_by AS "createdBy", created_at AS "createdAt", claimed_at AS "claimedAt"
       FROM employee_registry
       ${hasFilter ? "WHERE LOWER(department_name) = LOWER($1)" : ""}
       ORDER BY created_at DESC, id DESC`,
      hasFilter ? [departmentName] : []
    );
    return res.rows;
  },

  async markClaimed(employeeId, userId) {
    const res = await query(
      `UPDATE employee_registry
       SET is_claimed = TRUE, claimed_by_user_id = $1, claimed_at = CURRENT_TIMESTAMP
       WHERE UPPER(employee_id) = UPPER($2) AND is_claimed = FALSE
       RETURNING id, employee_id AS "employeeId", is_claimed AS "isClaimed", claimed_by_user_id AS "claimedByUserId"`,
      [userId, String(employeeId).trim()]
    );
    return res.rows[0] || null;
  },

  async deleteAll() {
    return query("DELETE FROM employee_registry");
  },
};

export default EmployeeRegistry;
