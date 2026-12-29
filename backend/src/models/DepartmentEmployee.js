/**
 * DepartmentEmployee.js
 *
 * Links registered DEPARTMENT_STAFF user accounts to their unique Employee ID,
 * department, and designation.
 */

import { query } from "../config/db.js";

export const DepartmentEmployee = {
  async create({ employeeId, userId, departmentId = null, designation, registrationStatus = "VERIFIED" }) {
    const res = await query(
      `INSERT INTO department_employees (employee_id, user_id, department_id, designation, registration_status)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, employee_id AS "employeeId", user_id AS "userId", department_id AS "departmentId",
                 designation, registration_status AS "registrationStatus", created_at AS "createdAt"`,
      [employeeId.trim().toUpperCase(), Number(userId), departmentId, designation.trim(), registrationStatus]
    );
    return res.rows[0];
  },

  async findByEmployeeId(employeeId) {
    if (!employeeId) return null;
    const res = await query(
      `SELECT id, employee_id AS "employeeId", user_id AS "userId", department_id AS "departmentId",
              designation, registration_status AS "registrationStatus", created_at AS "createdAt"
       FROM department_employees
       WHERE UPPER(employee_id) = UPPER($1)
       LIMIT 1`,
      [String(employeeId).trim()]
    );
    return res.rows[0] || null;
  },

  async findByUserId(userId) {
    const res = await query(
      `SELECT id, employee_id AS "employeeId", user_id AS "userId", department_id AS "departmentId",
              designation, registration_status AS "registrationStatus", created_at AS "createdAt"
       FROM department_employees
       WHERE user_id = $1
       LIMIT 1`,
      [Number(userId)]
    );
    return res.rows[0] || null;
  },

  async updateDepartment(userId, departmentId) {
    const res = await query(
      `UPDATE department_employees
       SET department_id = $1, updated_at = CURRENT_TIMESTAMP
       WHERE user_id = $2
       RETURNING id, employee_id AS "employeeId", department_id AS "departmentId"`,
      [departmentId, Number(userId)]
    );
    return res.rows[0] || null;
  },

  async deleteAll() {
    return query("DELETE FROM department_employees");
  },
};

export default DepartmentEmployee;
