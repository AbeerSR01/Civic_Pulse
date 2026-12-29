/**
 * AuditLog.js
 *
 * Security & Registration Audit Log model for employee/admin registrations,
 * credential rotations, key generation, and privileged authentication events.
 */

import { query } from "../config/db.js";

export const AuditLog = {
  async record({
    eventType,
    actorUserId = null,
    targetUserId = null,
    identifier = null,
    role = null,
    success = true,
    ipAddress = null,
    details = null,
  }) {
    try {
      const res = await query(
        `INSERT INTO auth_audit_logs (event_type, actor_user_id, target_user_id, identifier, role, success, ip_address, details)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id, event_type AS "eventType", success, created_at AS "createdAt"`,
        [eventType, actorUserId, targetUserId, identifier, role, Boolean(success), ipAddress, details]
      );
      return res.rows[0];
    } catch (err) {
      console.error("📝 [AuditLog Error]:", err.message);
      return null;
    }
  },

  async findRecent(limit = 50) {
    const res = await query(
      `SELECT id, event_type AS "eventType", actor_user_id AS "actorUserId",
              target_user_id AS "targetUserId", identifier, role, success,
              ip_address AS "ipAddress", details, created_at AS "createdAt"
       FROM auth_audit_logs
       ORDER BY created_at DESC, id DESC
       LIMIT $1`,
      [Math.min(200, Math.max(1, Number(limit) || 50))]
    );
    return res.rows;
  },

  async deleteAll() {
    return query("DELETE FROM auth_audit_logs");
  },
};

export default AuditLog;
