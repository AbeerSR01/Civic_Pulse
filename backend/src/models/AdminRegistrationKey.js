/**
 * AdminRegistrationKey.js
 *
 * One-time Special Admin Registration Key model.
 * Keys are stored ONLY as SHA-256 hashes (never plaintext) and consumed atomically on use.
 */

import crypto from "crypto";
import { query } from "../config/db.js";

export function hashRegistrationKey(rawKey) {
  return crypto.createHash("sha256").update(String(rawKey).trim()).digest("hex");
}

export function generateSecureRegistrationKey() {
  const randomPart = crypto.randomBytes(12).toString("hex").toUpperCase();
  return `CPADMIN-${randomPart.slice(0, 6)}-${randomPart.slice(6, 12)}-${randomPart.slice(12, 18)}`;
}

export const AdminRegistrationKey = {
  async create({ rawKey, label = "Authorized Admin Registration Key", expiresInDays = 7, createdBy = null }) {
    const keyHash = hashRegistrationKey(rawKey);
    const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);

    const res = await query(
      `INSERT INTO admin_registration_keys (key_hash, label, is_used, expires_at, created_by)
       VALUES ($1, $2, FALSE, $3, $4)
       RETURNING id, label, is_used AS "isUsed", expires_at AS "expiresAt", created_at AS "createdAt"`,
      [keyHash, label.trim(), expiresAt, createdBy]
    );
    return res.rows[0];
  },

  /**
   * Check whether a raw key is currently valid, unused, and unexpired (without consuming it)
   */
  async verifyKeyAvailable(rawKey) {
    if (!rawKey || !String(rawKey).trim()) return null;
    const keyHash = hashRegistrationKey(rawKey);
    const res = await query(
      `SELECT id, label, is_used AS "isUsed", expires_at AS "expiresAt"
       FROM admin_registration_keys
       WHERE key_hash = $1
       LIMIT 1`,
      [keyHash]
    );
    const record = res.rows[0];
    if (!record) return { valid: false, reason: "Invalid Special Admin Registration Key." };
    if (record.isUsed) return { valid: false, reason: "This Admin Registration Key has already been used." };
    if (new Date(record.expiresAt).getTime() < Date.now()) {
      return { valid: false, reason: "This Admin Registration Key has expired." };
    }
    return { valid: true, key: record };
  },

  /**
   * Atomically consume a one-time registration key so concurrent requests cannot reuse it
   */
  async consumeKey(rawKey, userId) {
    const keyHash = hashRegistrationKey(rawKey);
    const res = await query(
      `UPDATE admin_registration_keys
       SET is_used = TRUE, used_by = $1, used_at = CURRENT_TIMESTAMP
       WHERE key_hash = $2 AND is_used = FALSE AND expires_at > CURRENT_TIMESTAMP
       RETURNING id, label, is_used AS "isUsed", used_by AS "usedBy", used_at AS "usedAt"`,
      [Number(userId), keyHash]
    );
    return res.rows[0] || null;
  },

  /**
   * List key metadata (NEVER returns key_hash)
   */
  async findAll() {
    const res = await query(
      `SELECT id, label, is_used AS "isUsed", expires_at AS "expiresAt",
              created_by AS "createdBy", used_by AS "usedBy", used_at AS "usedAt",
              created_at AS "createdAt"
       FROM admin_registration_keys
       ORDER BY created_at DESC, id DESC`
    );
    return res.rows;
  },

  async deleteAll() {
    return query("DELETE FROM admin_registration_keys");
  },
};

export default AdminRegistrationKey;
