/**
 * CityAdministrator.js
 *
 * Stores City Administrator credentials: unique Admin ID + hashed Admin Login Access Key.
 * Never exposes admin_login_key_hash in API responses.
 */

import { query } from "../config/db.js";

export const CityAdministrator = {
  async create({ adminId, userId, adminLoginKeyHash, accountStatus = "ACTIVE" }) {
    const res = await query(
      `INSERT INTO city_administrators (admin_id, user_id, admin_login_key_hash, account_status)
       VALUES ($1, $2, $3, $4)
       RETURNING id, admin_id AS "adminId", user_id AS "userId", account_status AS "accountStatus", created_at AS "createdAt"`,
      [adminId.trim().toUpperCase(), Number(userId), adminLoginKeyHash, accountStatus]
    );
    return res.rows[0];
  },

  async findByAdminId(adminId, includeHash = false) {
    if (!adminId) return null;
    const res = await query(
      `SELECT id, admin_id AS "adminId", user_id AS "userId",
              ${includeHash ? 'admin_login_key_hash AS "adminLoginKeyHash",' : ""}
              account_status AS "accountStatus", created_at AS "createdAt", updated_at AS "updatedAt"
       FROM city_administrators
       WHERE UPPER(admin_id) = UPPER($1)
       LIMIT 1`,
      [String(adminId).trim()]
    );
    return res.rows[0] || null;
  },

  async findByUserId(userId, includeHash = false) {
    const res = await query(
      `SELECT id, admin_id AS "adminId", user_id AS "userId",
              ${includeHash ? 'admin_login_key_hash AS "adminLoginKeyHash",' : ""}
              account_status AS "accountStatus", created_at AS "createdAt", updated_at AS "updatedAt"
       FROM city_administrators
       WHERE user_id = $1
       LIMIT 1`,
      [Number(userId)]
    );
    return res.rows[0] || null;
  },

  async updateLoginKeyHash(userId, newHash) {
    const res = await query(
      `UPDATE city_administrators
       SET admin_login_key_hash = $1, updated_at = CURRENT_TIMESTAMP
       WHERE user_id = $2
       RETURNING id, admin_id AS "adminId", user_id AS "userId"`,
      [newHash, Number(userId)]
    );
    return res.rows[0] || null;
  },

  async deleteAll() {
    return query("DELETE FROM city_administrators");
  },
};

export default CityAdministrator;
