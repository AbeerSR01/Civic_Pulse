import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import api, { getStoredToken, setStoredToken, setUnauthorizedHandler } from "../services/api";

export const ROLES = {
  CITIZEN: "CITIZEN",
  DEPARTMENT_STAFF: "DEPARTMENT_STAFF",
  CITY_ADMIN: "CITY_ADMIN",
};

export const ROLE_TO_DASHBOARD = {
  [ROLES.CITIZEN]: "/citizen/dashboard",
  [ROLES.DEPARTMENT_STAFF]: "/department/dashboard",
  [ROLES.CITY_ADMIN]: "/admin/dashboard",
};

export const PORTAL_CONFIG = {
  citizen: {
    id: "citizen",
    role: ROLES.CITIZEN,
    title: "Citizen Portal",
    cardTitle: "Citizen Portal",
    loginPath: "/login/citizen",
    registerPath: "/register/citizen",
    dashboardPath: "/citizen/dashboard",
    credentialsLabel: "Mobile Number / Email + Password",
    description:
      "Public portal to report civic issues, view nearby complaints, upvote priorities, track progress, and verify resolutions.",
    accentBadge: "Public Access",
    demoLines: [
      "Login: citizen@civicpulse.org or 9876543210",
      "Password: password123",
    ],
  },
  department: {
    id: "department",
    role: ROLES.DEPARTMENT_STAFF,
    title: "Department Staff Portal",
    cardTitle: "Department Portal",
    loginPath: "/login/department",
    registerPath: "/register/department",
    dashboardPath: "/department/dashboard",
    credentialsLabel: "Employee ID + Password",
    description:
      "Authorized portal for municipal employees verified against the pre-approved Employee ID Registry.",
    accentBadge: "Employee ID Required",
    demoLines: [
      "Login ID: PWD2026001 / Password: password123",
      "New Employee Registry ID: PWD2026002 (Public Works)",
    ],
  },
  admin: {
    id: "admin",
    role: ROLES.CITY_ADMIN,
    title: "City Administration Portal",
    cardTitle: "City Administration Portal",
    loginPath: "/login/admin",
    registerPath: "/register/admin",
    dashboardPath: "/admin/dashboard",
    credentialsLabel: "Admin ID + Password + Admin Login Access Key",
    description:
      "Executive oversight portal protected by Admin ID, password, separate login access key, and single-use registration keys.",
    accentBadge: "High Security",
    demoLines: [
      "Admin ID: CITYADMIN001 | Pass: password123",
      "Login Access Key: ADMINKEY-2026 (Super Admin)",
    ],
  },
};

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isInitializing, setIsInitializing] = useState(true);

  const clearSession = useCallback(() => {
    setStoredToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(clearSession);
  }, [clearSession]);

  useEffect(() => {
    let active = true;
    async function verifyExistingSession() {
      const token = getStoredToken();
      if (!token) {
        if (active) setIsInitializing(false);
        return;
      }
      try {
        const res = await api.getMe();
        if (active && res?.data?.user) {
          setUser(res.data.user);
        } else if (active) {
          clearSession();
        }
      } catch {
        if (active) clearSession();
      } finally {
        if (active) setIsInitializing(false);
      }
    }
    verifyExistingSession();
    return () => {
      active = false;
    };
  }, [clearSession]);

  const acceptAuthResponse = useCallback((res) => {
    const { user: authUser, token } = res.data;
    setStoredToken(token);
    setUser(authUser);
    return authUser;
  }, []);

  const loginCitizen = useCallback(async (creds) => acceptAuthResponse(await api.loginCitizen(creds)), [acceptAuthResponse]);
  const registerCitizen = useCallback(async (payload) => acceptAuthResponse(await api.registerCitizen(payload)), [acceptAuthResponse]);
  const loginWithOtp = useCallback(async (payload) => acceptAuthResponse(await api.verifyOtp(payload)), [acceptAuthResponse]);

  const loginDepartment = useCallback(async (creds) => acceptAuthResponse(await api.loginDepartmentEmployee(creds)), [acceptAuthResponse]);
  const registerDepartment = useCallback(async (payload) => acceptAuthResponse(await api.registerDepartmentEmployee(payload)), [acceptAuthResponse]);

  const loginAdmin = useCallback(async (creds) => acceptAuthResponse(await api.loginCityAdmin(creds)), [acceptAuthResponse]);
  const registerAdmin = useCallback(async (payload) => acceptAuthResponse(await api.registerCityAdmin(payload)), [acceptAuthResponse]);

  const updateSessionToken = useCallback((newToken) => {
    if (newToken) setStoredToken(newToken);
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // Clear local session regardless
    } finally {
      clearSession();
    }
  }, [clearSession]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        isInitializing,
        loginCitizen,
        registerCitizen,
        loginWithOtp,
        loginDepartment,
        registerDepartment,
        loginAdmin,
        registerAdmin,
        updateSessionToken,
        logout,
        clearSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside an AuthProvider");
  return ctx;
}
