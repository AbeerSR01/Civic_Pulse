import React, { useState, useEffect, useCallback } from "react";
import Navbar from "./components/Navbar";
import PortalLandingPage from "./components/PortalLandingPage";
import PortalLoginPage from "./components/PortalLoginPage";
import ForbiddenPage from "./components/ForbiddenPage";
import CitizenView from "./components/CitizenView";
import DepartmentView from "./components/DepartmentView";
import AdminView from "./components/AdminView";
import { AuthProvider, useAuth, ROLES, ROLE_TO_DASHBOARD } from "./context/AuthContext";
import { getDepartmentForCategory } from "./utils/departmentAssigner";
import api from "./services/api";
import { Code, Activity } from "lucide-react";

/**
 * Lightweight History API router hook for strict URL-level RBAC route guards.
 * Handles direct URL entry, redirects, and browser back/forward navigation.
 */
function useRouter() {
  const [pathname, setPathname] = useState(() => window.location.pathname || "/");

  useEffect(() => {
    const handlePopState = () => {
      setPathname(window.location.pathname || "/");
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const navigate = useCallback((to, replace = false) => {
    if (window.location.pathname !== to) {
      if (replace) {
        window.history.replaceState({}, "", to);
      } else {
        window.history.pushState({}, "", to);
      }
    }
    setPathname(to);
  }, []);

  return { pathname, navigate };
}

function CivicPulseApp() {
  const { user, isAuthenticated, isInitializing, logout } = useAuth();
  const { pathname, navigate } = useRouter();

  const [complaints, setComplaints] = useState([]);
  const [dbConnected, setDbConnected] = useState(false);

  const loadComplaints = useCallback(async () => {
    if (!isAuthenticated) {
      setComplaints([]);
      return;
    }
    try {
      const res = await api.getComplaints();
      if (res && Array.isArray(res.data)) {
        setComplaints(res.data);
        setDbConnected(true);
      }
    } catch (err) {
      console.warn("ℹ️ [API Notice] Failed to load complaints:", err.message);
      setDbConnected(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    loadComplaints();
  }, [loadComplaints, user?.id, user?.role]);

  // STRICT URL-LEVEL ROUTE GUARD
  useEffect(() => {
    if (isInitializing) return;

    const normalized = pathname.replace(/\/+$/, "") || "/";
    const isAuthEntryRoute =
      normalized === "/" ||
      normalized === "/login/citizen" ||
      normalized === "/register/citizen" ||
      normalized === "/login/department" ||
      normalized === "/register/department" ||
      normalized === "/login/admin" ||
      normalized === "/register/admin" ||
      normalized === "/forgot-password";

    // Prevent authenticated users from seeing other portals or login pages
    if (isAuthenticated && user) {
      const ownDashboard = ROLE_TO_DASHBOARD[user.role];
      if (isAuthEntryRoute) {
        navigate(ownDashboard, true);
      }
      return;
    }

    // Redirect unauthenticated users away from protected dashboard URLs to matching login page
    if (!isAuthenticated) {
      if (normalized === "/citizen/dashboard") navigate("/login/citizen", true);
      else if (normalized === "/department/dashboard") navigate("/login/department", true);
      else if (normalized === "/admin/dashboard") navigate("/login/admin", true);
    }
  }, [isAuthenticated, isInitializing, navigate, pathname, user]);

  const handleLogout = async () => {
    await logout();
    setComplaints([]);
    setDbConnected(false);
    navigate("/", true);
  };

  // ---------------- COMPLAINT MUTATION HANDLERS ----------------
  const handleAddComplaint = async (newComplaintData) => {
    const autoAssignedDept = getDepartmentForCategory(newComplaintData.category);
    const payload = {
      title: `${newComplaintData.category.toUpperCase()} Issue Reported`,
      category: newComplaintData.category,
      description: newComplaintData.description,
      location: newComplaintData.location,
      address: newComplaintData.location,
      photoUrl: newComplaintData.photoUrl,
      department: autoAssignedDept,
      lat: newComplaintData.lat ?? 23.3441,
      lng: newComplaintData.lng ?? 85.3096,
    };

    const res = await api.createComplaint(payload);
    if (res?.data?.isDuplicate && res.data.duplicateComplaint) {
      return {
        isDuplicate: true,
        duplicateComplaint: res.data.duplicateComplaint,
      };
    }
    const createdComplaint = res.data;
    setComplaints((prev) => [createdComplaint, ...prev]);
    setDbConnected(true);
    return {
      isDuplicate: false,
      complaint: createdComplaint,
    };
  };

  const handleUpvote = async (complaintId) => {
    try {
      const res = await api.upvoteComplaint(complaintId);
      if (res?.data) {
        const updatedInfo = res.data;
        const newCount =
          updatedInfo.upvoteCount !== undefined ? updatedInfo.upvoteCount : updatedInfo.upvotes;
        setComplaints((prev) =>
          prev.map((item) =>
            item.id === complaintId || item.ticketId === complaintId || item.dbId === complaintId
              ? {
                  ...item,
                  upvotes: newCount,
                  upvoteCount: newCount,
                  priorityScore: updatedInfo.priorityScore ?? item.priorityScore,
                  upvoteUserIds: updatedInfo.upvoteUserIds || item.upvoteUserIds,
                }
              : item
          )
        );
        return { success: true, alreadyUpvoted: false, upvoteCount: newCount, data: updatedInfo };
      }
    } catch (err) {
      if (err.status === 409 || err.message?.includes("already upvoted")) {
        return { success: false, alreadyUpvoted: true };
      }
      return { success: false, error: err.message };
    }
    return { success: false };
  };

  const handleStatusChange = async (complaintId, newStatus, resolutionPhotoUrl = null) => {
    try {
      const res = await api.updateComplaintStatus(complaintId, {
        status: newStatus,
        resolutionPhotoUrl,
      });
      if (res?.data) {
        setComplaints((prev) =>
          prev.map((item) =>
            item.id === complaintId || item.ticketId === complaintId || item.dbId === complaintId
              ? res.data
              : item
          )
        );
      }
    } catch (err) {
      alert(err.message || "You are not authorized to update this complaint.");
    }
  };

  const handleVerifyResolution = async (complaintId, isResolved) => {
    try {
      const res = await api.updateComplaintStatus(complaintId, { isResolved });
      if (res?.data) {
        setComplaints((prev) =>
          prev.map((item) =>
            item.id === complaintId || item.ticketId === complaintId || item.dbId === complaintId
              ? res.data
              : item
          )
        );
      }
    } catch (err) {
      alert(err.message || "Verification failed.");
    }
  };

  // ---------------- VIEW RESOLUTION ----------------
  const renderMainContent = () => {
    if (isInitializing) {
      return (
        <div className="max-w-lg mx-auto px-4 py-24 text-center text-xs text-[#6B6B6B] font-semibold">
          Verifying secure session...
        </div>
      );
    }

    const normalized = pathname.replace(/\/+$/, "") || "/";

    // Unauthenticated Routes
    if (!isAuthenticated || !user) {
      if (normalized === "/login/citizen") {
        return <PortalLoginPage portal="citizen" onNavigate={navigate} />;
      }
      if (normalized === "/register/citizen") {
        return <PortalLoginPage portal="citizen" initialMode="register" onNavigate={navigate} />;
      }
      if (normalized === "/login/department") {
        return <PortalLoginPage portal="department" onNavigate={navigate} />;
      }
      if (normalized === "/register/department") {
        return <PortalLoginPage portal="department" initialMode="register" onNavigate={navigate} />;
      }
      if (normalized === "/login/admin") {
        return <PortalLoginPage portal="admin" onNavigate={navigate} />;
      }
      if (normalized === "/register/admin") {
        return <PortalLoginPage portal="admin" initialMode="register" onNavigate={navigate} />;
      }
      if (normalized === "/403") {
        return <ForbiddenPage onNavigate={navigate} />;
      }
      return <PortalLandingPage onNavigate={navigate} />;
    }

    // Authenticated Routes — Strictly enforce role match; show 403 Forbidden on mismatch
    if (normalized === "/citizen/dashboard") {
      if (user.role !== ROLES.CITIZEN) return <ForbiddenPage onNavigate={navigate} />;
      return (
        <CitizenView
          complaints={complaints}
          onAddComplaint={handleAddComplaint}
          onUpvote={handleUpvote}
          onVerifyResolution={handleVerifyResolution}
          user={user}
        />
      );
    }

    if (normalized === "/department/dashboard") {
      if (user.role !== ROLES.DEPARTMENT_STAFF) return <ForbiddenPage onNavigate={navigate} />;
      return (
        <DepartmentView
          complaints={complaints}
          onStatusChange={handleStatusChange}
          user={user}
        />
      );
    }

    if (normalized === "/admin/dashboard") {
      if (user.role !== ROLES.CITY_ADMIN) return <ForbiddenPage onNavigate={navigate} />;
      return <AdminView complaints={complaints} user={user} />;
    }

    if (normalized === "/403") {
      return <ForbiddenPage onNavigate={navigate} />;
    }

    // Any unknown or cross-portal URL while authenticated -> 403 Forbidden
    return <ForbiddenPage onNavigate={navigate} />;
  };

  return (
    <div className="min-h-screen bg-white text-[#111111] flex flex-col font-sans antialiased selection:bg-[#FFF1E6] selection:text-[#FF6B00]">
      <Navbar
        user={user}
        totalCount={complaints.length}
        onLogout={handleLogout}
        onBrandClick={() =>
          navigate(user ? ROLE_TO_DASHBOARD[user.role] || "/" : "/", false)
        }
      />

      <main className="flex-1 bg-white">{renderMainContent()}</main>

      <footer className="bg-white border-t border-[#E5E5E5] text-[#6B6B6B] py-6 px-4">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2.5">
            <div className="w-6 h-6 rounded-lg bg-[#111111] text-[#FF6B00] flex items-center justify-center font-bold">
              <Activity className="w-3.5 h-3.5" />
            </div>
            <span className="font-bold text-[#111111]">CivicPulse Platform (SIH25031)</span>
            <span className="text-[#E5E5E5]">|</span>
            <span className="text-[#6B6B6B]">
              Strict Role-Based Civic Reporting &amp; Resolution System
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#F5F5F5] text-[#111111] border border-[#E5E5E5]">
              <Code className="w-3 h-3 text-[#FF6B00]" /> React 19 + Vite + Express RBAC
            </span>
            {isAuthenticated && (
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                  dbConnected
                    ? "bg-[#FFF1E6] text-[#FF6B00] border-[#FF6B00]/30"
                    : "bg-[#F5F5F5] text-[#111111] border-[#E5E5E5]"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    dbConnected ? "bg-[#FF6B00] animate-pulse" : "bg-[#6B6B6B]"
                  }`}
                ></span>
                {dbConnected ? "API RBAC Verified" : "Awaiting Sync"}
              </span>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <CivicPulseApp />
    </AuthProvider>
  );
}
