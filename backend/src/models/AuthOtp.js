/**
 * AuthOtp.js
 *
 * Model for securely storing hashed, single-use, expiring OTP and password-reset codes.
 */

import crypto from "crypto";
import { query } from "../config/db.js";

const MAX_ATTEMPTS = 5;

export function generateSixDigitOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtpCode(code) {
  return crypto.createHash("sha256").update(String(code).trim()).digest("hex");
}

export const AuthOtp = {
  /**
   * Create a new OTP record (invalidating any previous unused OTPs for same user & purpose)
   */
  async create({ userId, purpose, target, code, ttlMinutes = 5 }) {
    await query(
      `UPDATE auth_otps SET consumed_at = CURRENT_TIMESTAMP
       WHERE user_id = $1 AND purpose = $2 AND consumed_at IS NULL`,
      [userId, purpose]
    );

    const codeHash = hashOtpCode(code);
    const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);

    const res = await query(
      `INSERT INTO auth_otps (user_id, purpose, target, code_hash, expires_at)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, user_id AS "userId", purpose, target, expires_at AS "expiresAt"`,
      [userId, purpose, target, codeHash, expiresAt]
    );
    return res.rows[0];
  },

  /**
   * Verify and consume an OTP code securely
   */
  async verifyAndConsume({ userId, purpose, code }) {
    const res = await query(
      `SELECT id, user_id AS "userId", purpose, code_hash AS "codeHash",
              attempts, expires_at AS "expiresAt", consumed_at AS "consumedAt"
       FROM auth_otps
       WHERE user_id = $1 AND purpose = $2 AND consumed_at IS NULL
       ORDER BY created_at DESC
       LIMIT 1`,
      [userId, purpose]
    );

    const record = res.rows[0];
    if (!record) {
      return { valid: false, reason: "No active verification code found. Please request a new one." };
    }

    if (new Date(record.expiresAt).getTime() < Date.now()) {
      await query(`UPDATE auth_otps SET consumed_at = CURRENT_TIMESTAMP WHERE id = $1`, [record.id]);
      return { valid: false, reason: "Verification code has expired. Please request a new one." };
    }

    if ((record.attempts || 0) >= MAX_ATTEMPTS) {
      await query(`UPDATE auth_otps SET consumed_at = CURRENT_TIMESTAMP WHERE id = $1`, [record.id]);
      return { valid: false, reason: "Too many invalid attempts. Please request a new code." };
    }

    const expectedBuf = Buffer.from(record.codeHash, "hex");
    const providedBuf = Buffer.from(hashOtpCode(code), "hex");
    const matches =
      expectedBuf.length === providedBuf.length &&
      crypto.timingSafeEqual(expectedBuf, providedBuf);

    if (!matches) {
      await query(`UPDATE auth_otps SET attempts = COALESCE(attempts, 0) + 1 WHERE id = $1`, [record.id]);
      return { valid: false, reason: "Invalid verification code." };
    }

    await query(`UPDATE auth_otps SET consumed_at = CURRENT_TIMESTAMP WHERE id = $1`, [record.id]);
    return { valid: true };
  },

  async deleteAll() {
    return query("DELETE FROM auth_otps");
  },
};

export default AuthOtp;
