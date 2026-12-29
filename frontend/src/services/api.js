/**
 * api.js
 *
 * Frontend REST API Service for Civic Pulse (Three-Portal Strict RBAC).
 */

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
export const AUTH_TOKEN_KEY = "civicpulse_auth_token";

let unauthorizedHandler = null;

export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = fn;
}

export function getStoredToken() {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token) {
  try {
    if (token) {
      localStorage.setItem(AUTH_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(AUTH_TOKEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

async function request(endpoint, options = {}) {
  const url = `${API_BASE_URL}${endpoint}`;
  const token = getStoredToken();

  const headers = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(url, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    if (response.status === 401 && !options.skipAuthReset && typeof unauthorizedHandler === "function") {
      unauthorizedHandler();
    }
    const errorMessage = data?.message || data?.error || `HTTP ${response.status}: Request failed`;
    const error = new Error(errorMessage);
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

export const api = {
  // ---------------- PUBLIC ----------------
  async getPublicDepartments() {
    return request("/auth/departments-public", { method: "GET", skipAuthReset: true });
  },

  // ---------------- 1. CITIZEN PORTAL AUTH ----------------
  async registerCitizen(payload) {
    return request("/auth/citizen/register", {
      method: "POST",
      skipAuthReset: true,
      body: JSON.stringify(payload),
    });
  },

  async loginCitizen({ identifier, password }) {
    return request("/auth/citizen/login", {
      method: "POST",
      skipAuthReset: true,
      body: JSON.stringify({ identifier, password }),
    });
  },

  async requestOtp({ phoneNumber, portal }) {
    return request("/auth/otp/request", {
      method: "POST",
      skipAuthReset: true,
      body: JSON.stringify({ phoneNumber, portal }),
    });
  },

  async verifyOtp({ phoneNumber, otp, portal }) {
    return request("/auth/otp/verify", {
      method: "POST",
      skipAuthReset: true,
      body: JSON.stringify({ phoneNumber, otp, portal }),
    });
  },

  // ---------------- 2. DEPARTMENT STAFF PORTAL AUTH ----------------
  async registerDepartmentEmployee(payload) {
    return request("/auth/department/register", {
      method: "POST",
      skipAuthReset: true,
      body: JSON.stringify(payload),
    });
  },

  async loginDepartmentEmployee({ employeeId, password }) {
    return request("/auth/department/login", {
      method: "POST",
      skipAuthReset: true,
      body: JSON.stringify({ employeeId, password }),
    });
  },

  // ---------------- 3. CITY ADMIN PORTAL AUTH ----------------
  async verifyAdminRegistrationKey(registrationKey) {
    return request("/auth/admin/verify-key", {
      method: "POST",
      skipAuthReset: true,
      body: JSON.stringify({ registrationKey }),
    });
  },

  async registerCityAdmin(payload) {
    return request("/auth/admin/register", {
      method: "POST",
      skipAuthReset: true,
      body: JSON.stringify(payload),
    });
  },

  async loginCityAdmin({ adminId, password, adminLoginKey }) {
    return request("/auth/admin/login", {
      method: "POST",
      skipAuthReset: true,
      body: JSON.stringify({ adminId, password, adminLoginKey }),
    });
  },

  async rotateAdminLoginKey(payload) {
    return request("/auth/admin/rotate-login-key", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  // ---------------- SHARED AUTH ----------------
  async forgotPassword({ identifier }) {
    return request("/auth/forgot-password", {
      method: "POST",
      skipAuthReset: true,
      body: JSON.stringify({ identifier }),
    });
  },

  async resetPassword({ identifier, otp, newPassword }) {
    return request("/auth/reset-password", {
      method: "POST",
      skipAuthReset: true,
      body: JSON.stringify({ identifier, otp, newPassword }),
    });
  },

  async logout() {
    return request("/auth/logout", {
      method: "POST",
      skipAuthReset: true,
    });
  },

  async getMe() {
    return request("/auth/me", {
      method: "GET",
      skipAuthReset: true,
    });
  },

  // ---------------- COMPLAINTS ----------------
  async getComplaints(params = {}) {
    const query = new URLSearchParams();
    if (params.status && params.status !== "all") query.append("status", params.status);
    if (params.category && params.category !== "all") query.append("category", params.category);
    if (params.department && params.department !== "all") query.append("department", params.department);
    if (params.search) query.append("search", params.search);
    if (params.limit) query.append("limit", params.limit);

    const queryString = query.toString() ? `?${query.toString()}` : "";
    return request(`/complaints${queryString}`, { method: "GET" });
  },

  async createComplaint(complaintData) {
    return request("/complaints", {
      method: "POST",
      body: JSON.stringify(complaintData),
    });
  },

  async upvoteComplaint(complaintId) {
    return request(`/complaints/${encodeURIComponent(complaintId)}/upvote`, {
      method: "POST",
    });
  },

  async updateComplaintStatus(complaintId, updateData) {
    return request(`/complaints/${encodeURIComponent(complaintId)}/status`, {
      method: "PATCH",
      body: JSON.stringify(updateData),
    });
  },

  // ---------------- DEPARTMENTS ----------------
  async getDepartments() {
    return request("/departments", { method: "GET" });
  },

  async createDepartment(payload) {
    return request("/departments", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  // ---------------- ADMIN MANAGEMENT ----------------
  async getAdminUsers(params = {}) {
    const query = new URLSearchParams();
    if (params.role && params.role !== "all") query.append("role", params.role);
    if (params.department && params.department !== "all") query.append("department", params.department);
    const qs = query.toString() ? `?${query.toString()}` : "";
    return request(`/admin/users${qs}`, { method: "GET" });
  },

  async getEmployeeRegistry() {
    return request("/admin/employee-registry", { method: "GET" });
  },

  async addEmployeeRegistryEntry(payload) {
    return request("/admin/employee-registry", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async createDepartmentStaff(payload) {
    return request("/admin/staff", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async updateDepartmentStaff(id, payload) {
    return request(`/admin/staff/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  async getAdminRegistrationKeys() {
    return request("/admin/registration-keys", { method: "GET" });
  },

  async generateAdminRegistrationKey(payload) {
    return request("/admin/registration-keys", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async createCityAdmin(payload) {
    return request("/admin/admins", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async getAuditLogs(limit = 40) {
    return request(`/admin/audit-logs?limit=${encodeURIComponent(limit)}`, { method: "GET" });
  },
};

export default api;
