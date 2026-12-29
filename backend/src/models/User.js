/**
 * User.js
 *
 * PostgreSQL User Model & Database Helper with strict RBAC support.
 */

import { query } from "../config/db.js";
import { normalizePhoneNumber } from "../utils/rbac.js";

const PUBLIC_USER_COLS = `
  id, name, email, role, department,
  phone_number AS "phoneNumber",
  normalized_phone AS "normalizedPhone",
  avatar_url AS "avatarUrl",
  is_super_admin AS "isSuperAdmin",
  is_active AS "isActive",
  token_version AS "tokenVersion",
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`;

export const User = {
  /**
   * Create a new user in PostgreSQL
   */
  async create({
    name,
    email,
    passwordHash,
    role = "CITIZEN",
    department = null,
    phoneNumber = null,
    avatarUrl = null,
    isSuperAdmin = false,
    isActive = true,
  }) {
    const normalizedPhone = normalizePhoneNumber(phoneNumber);
    const text = `
      INSERT INTO users (name, email, password_hash, role, department, phone_number, normalized_phone, avatar_url, is_super_admin, is_active)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING ${PUBLIC_USER_COLS}
    `;
    const values = [
      name.trim(),
      email.toLowerCase().trim(),
      passwordHash,
      role,
      department,
      phoneNumber ? phoneNumber.trim() : null,
      normalizedPhone,
      avatarUrl,
      Boolean(isSuperAdmin),
      Boolean(isActive),
    ];
    const res = await query(text, values);
    return res.rows[0];
  },

  /**
   * Find user by email (includes passwordHash for authentication)
   */
  async findByEmail(email) {
    if (!email) return null;
    const text = `
      SELECT id, name, email, password_hash AS "passwordHash", role, department,
             phone_number AS "phoneNumber", normalized_phone AS "normalizedPhone",
             avatar_url AS "avatarUrl", is_super_admin AS "isSuperAdmin",
             is_active AS "isActive", token_version AS "tokenVersion",
             created_at AS "createdAt", updated_at AS "updatedAt"
      FROM users
      WHERE LOWER(email) = LOWER($1)
      LIMIT 1
    `;
    const res = await query(text, [email.trim()]);
    return res.rows[0] || null;
  },

  /**
   * Find user by mobile number (includes passwordHash for authentication)
   */
  async findByPhone(phoneNumber) {
    const normalized = normalizePhoneNumber(phoneNumber);
    if (!normalized) return null;
    const text = `
      SELECT id, name, email, password_hash AS "passwordHash", role, department,
             phone_number AS "phoneNumber", normalized_phone AS "normalizedPhone",
             avatar_url AS "avatarUrl", is_super_admin AS "isSuperAdmin",
             is_active AS "isActive", token_version AS "tokenVersion",
             created_at AS "createdAt", updated_at AS "updatedAt"
      FROM users
      WHERE normalized_phone = $1
      LIMIT 1
    `;
    const res = await query(text, [normalized]);
    return res.rows[0] || null;
  },

  /**
   * Find user by email OR mobile number (includes passwordHash for authentication)
   */
  async findByIdentifier(identifier) {
    if (!identifier || typeof identifier !== "string") return null;
    const trimmed = identifier.trim();
    if (trimmed.includes("@")) {
      return this.findByEmail(trimmed);
    }
    return this.findByPhone(trimmed);
  },

  /**
   * Find user by ID (includes tokenVersion & isActive for session verification, excludes passwordHash)
   */
  async findById(id) {
    const text = `
      SELECT ${PUBLIC_USER_COLS}
      FROM users
      WHERE id = $1
      LIMIT 1
    `;
    const res = await query(text, [id]);
    return res.rows[0] || null;
  },

  /**
   * List all users with optional role/department filters (admin management only)
   */
  async findAll({ role = null, department = null } = {}) {
    const conditions = [];
    const values = [];
    let idx = 1;

    if (role && role !== "all") {
      conditions.push(`role = $${idx++}`);
      values.push(role);
    }
    if (department && department !== "all") {
      conditions.push(`LOWER(department) = LOWER($${idx++})`);
      values.push(department);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const text = `
      SELECT id, name, email, role, department,
             phone_number AS "phoneNumber", avatar_url AS "avatarUrl",
             is_super_admin AS "isSuperAdmin", is_active AS "isActive",
             created_at AS "createdAt", updated_at AS "updatedAt"
      FROM users
      ${whereClause}
      ORDER BY role ASC, id ASC
    `;
    const res = await query(text, values);
    return res.rows;
  },

  /**
   * Find users by role
   */
  async findByRole(role) {
    return this.findAll({ role });
  },

  /**
   * Increment token_version to revoke all existing JWT sessions for a user (logout / password reset)
   */
  async incrementTokenVersion(userId) {
    const text = `
      UPDATE users
      SET token_version = COALESCE(token_version, 0) + 1, updated_at = CURRENT_TIMESTAMP
      WHERE id = $1
      RETURNING id, token_version AS "tokenVersion"
    `;
    const res = await query(text, [userId]);
    return res.rows[0] || null;
  },

  /**
   * Update user password hash and revoke all existing sessions
   */
  async updatePassword(userId, newPasswordHash) {
    const text = `
      UPDATE users
      SET password_hash = $1,
          token_version = COALESCE(token_version, 0) + 1,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = $2
      RETURNING id, email
    `;
    const res = await query(text, [newPasswordHash, userId]);
    return res.rows[0] || null;
  },

  /**
   * Admin update for department staff (department & isActive ONLY — never modifies role)
   */
  async updateStaff(userId, { department = undefined, isActive = undefined }) {
    const updates = [];
    const values = [];
    let idx = 1;

    if (department !== undefined) {
      updates.push(`department = $${idx++}`);
      values.push(department);
    }
    if (isActive !== undefined) {
      updates.push(`is_active = $${idx++}`);
      values.push(Boolean(isActive));
      if (!isActive) {
        updates.push(`token_version = COALESCE(token_version, 0) + 1`);
      }
    }

    if (updates.length === 0) return this.findById(userId);

    updates.push(`updated_at = CURRENT_TIMESTAMP`);
    values.push(userId);

    const text = `
      UPDATE users
      SET ${updates.join(", ")}
      WHERE id = $${idx}
      RETURNING id, name, email, role, department,
                phone_number AS "phoneNumber", avatar_url AS "avatarUrl",
                is_super_admin AS "isSuperAdmin", is_active AS "isActive",
                created_at AS "createdAt", updated_at AS "updatedAt"
    `;
    const res = await query(text, values);
    return res.rows[0] || null;
  },

  /**
   * Count user complaints by status
   */
  async getUserStats(userId) {
    const text = `
      SELECT
        COUNT(*)::int AS "totalSubmitted",
        COUNT(CASE WHEN status = 'Resolved' THEN 1 END)::int AS "resolvedCount",
        COUNT(CASE WHEN status IN ('Reported', 'Pending', 'Assigned', 'In Progress', 'Pending Verification') THEN 1 END)::int AS "pendingCount"
      FROM complaints
      WHERE reported_by = $1
    `;
    const res = await query(text, [userId]);
    return res.rows[0] || { totalSubmitted: 0, resolvedCount: 0, pendingCount: 0 };
  },

  /**
   * Clean all users (for seed script)
   */
  async deleteAll() {
    return query("DELETE FROM users");
  },
};

export default User;
