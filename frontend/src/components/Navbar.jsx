import React from "react";
import { User, ShieldCheck, Building2, Activity, LogOut, Layers } from "lucide-react";
import { ROLES } from "../context/AuthContext";

/**
 * Navbar Component (Strict RBAC - Zero Interface Switching)
 *
 * When unauthenticated: Displays CivicPulse branding only.
 * When authenticated: Displays ONLY the active user's single portal badge,
 * identity, and a secure Logout button. Other portals are completely hidden.
 */
export default function Navbar({ user, totalCount = 0, onLogout, onBrandClick }) {
  const getPortalBadge = () => {
    if (!user) return null;
    if (user.role === ROLES.CITIZEN) {
      return {
        label: "Citizen Portal",
        roleTag: "CITIZEN",
        icon: User,
      };
    }
    if (user.role === ROLES.DEPARTMENT_STAFF) {
      return {
        label: user.department ? `Department Portal · ${user.department}` : "Department Portal",
        roleTag: user.employeeId ? `EMP: ${user.employeeId}` : "DEPARTMENT STAFF",
        icon: Building2,
      };
    }
    return {
      label: user.isSuperAdmin ? "City Administration · Super Admin" : "City Administration Portal",
      roleTag: user.adminId ? `ID: ${user.adminId}` : "CITY ADMIN",
      icon: ShieldCheck,
    };
  };

  const badge = getPortalBadge();
  const BadgeIcon = badge?.icon;

  return (
    <header className="bg-white sticky top-0 z-50 border-b border-[#E5E5E5]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-3">
          {/* App Branding */}
          <button
            type="button"
            onClick={onBrandClick}
            className="flex items-center gap-3 text-left cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-[#111111] flex items-center justify-center text-[#FF6B00] shadow-2xs border border-[#111111]">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-[#111111] tracking-tight text-lg">
                  Civic<span className="text-[#FF6B00]">Pulse</span>
                </span>
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FFF1E6] text-[#FF6B00] border border-[#FF6B00]/20">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#FF6B00] mr-1.5 animate-pulse"></span>
                  Live Network
                </span>
              </div>
              <p className="text-[11px] text-[#6B6B6B] -mt-0.5 hidden sm:block">
                Crowdsourced Civic Issue Reporting &amp; Resolution
              </p>
            </div>
          </button>

          {/* Active Portal Indicator ONLY (Never shows other two portal options) */}
          {user && badge && (
            <div className="hidden md:flex items-center gap-2 bg-[#F5F5F5] px-3.5 py-1.5 rounded-xl border border-[#E5E5E5]">
              <BadgeIcon className="w-4 h-4 text-[#FF6B00]" />
              <span className="text-xs font-extrabold text-[#111111]">{badge.label}</span>
            </div>
          )}

          {/* Right User Info & Secure Logout */}
          {user && (
            <div className="flex items-center gap-2.5">
              <div className="hidden lg:flex items-center gap-2 bg-[#F5F5F5] px-3 py-1.5 rounded-xl border border-[#E5E5E5] text-xs font-medium text-[#6B6B6B]">
                <Layers className="w-3.5 h-3.5 text-[#FF6B00]" />
                <span>Issues:</span>
                <span className="font-bold text-[#111111] font-mono bg-white px-1.5 py-0.5 rounded border border-[#E5E5E5] text-[11px]">
                  {totalCount}
                </span>
              </div>

              <div className="hidden sm:flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-[#E5E5E5]">
                <div className="w-6 h-6 rounded-lg bg-[#111111] text-white flex items-center justify-center font-bold text-xs">
                  {user.name?.[0] || "U"}
                </div>
                <div className="leading-tight">
                  <p className="text-xs font-bold text-[#111111] max-w-[140px] truncate">{user.name}</p>
                  <p className="text-[9px] font-bold text-[#6B6B6B] uppercase tracking-wider">{badge?.roleTag}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 bg-[#111111] hover:bg-[#FF6B00] text-white text-xs font-bold px-3.5 py-2 rounded-xl transition cursor-pointer"
                title="Securely log out and end session"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Logout</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
