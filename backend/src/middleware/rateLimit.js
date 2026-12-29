/**
 * rateLimit.js
 *
 * Lightweight sliding-window rate limiter middleware (no external dependencies).
 * Protects authentication, registration, and privileged key verification endpoints
 * against brute-force and credential stuffing attacks.
 */

import { ApiError } from "../utils/apiError.js";

const buckets = new Map();

// Periodic cleanup every 10 minutes
setInterval(() => {
  const now = Date.now();
  for (const [key, entries] of buckets.entries()) {
    const active = entries.filter((ts) => now - ts < 60 * 60 * 1000);
    if (active.length === 0) {
      buckets.delete(key);
    } else {
      buckets.set(key, active);
    }
  }
}, 10 * 60 * 1000).unref?.();

/**
 * Create a rate limiter middleware.
 * @param {Object} options
 * @param {number} options.windowMs - Time window in ms (default 15 minutes)
 * @param {number} options.max - Max requests per window (default 15)
 * @param {string} options.name - Bucket prefix
 * @param {string} options.message - Error message returned on 429
 */
export function createRateLimiter({
  windowMs = 15 * 60 * 1000,
  max = 15,
  name = "auth",
  message = "Too many attempts. Please wait a few minutes before trying again.",
} = {}) {
  return (req, res, next) => {
    const ip = req.ip || req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "unknown";
    const idKey =
      req.body?.identifier ||
      req.body?.employeeId ||
      req.body?.adminId ||
      req.body?.email ||
      req.body?.phoneNumber ||
      "";
    const key = `${name}:${ip}:${String(idKey).trim().toLowerCase()}`;

    const now = Date.now();
    const recent = (buckets.get(key) || []).filter((ts) => now - ts < windowMs);

    if (recent.length >= max) {
      const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - recent[0])) / 1000));
      res.setHeader("Retry-After", String(retryAfterSec));
      return next(new ApiError(429, `${message} (Retry in ${retryAfterSec}s)`));
    }

    recent.push(now);
    buckets.set(key, recent);
    next();
  };
}

export const loginRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 12,
  name: "login",
  message: "Too many login attempts detected.",
});

export const registerRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  name: "register",
  message: "Too many registration attempts detected.",
});

export const keyVerifyRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 8,
  name: "admin-key",
  message: "Too many Admin Registration Key verification attempts.",
});
