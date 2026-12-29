import React from "react";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import { useAuth, ROLE_TO_DASHBOARD } from "../context/AuthContext";

/**
 * ForbiddenPage (403)
 *
 * Shown whenever an authenticated user tries to navigate manually to a portal or route
 * belonging to another role. Does not allow interface switching.
 */
export default function ForbiddenPage({ onNavigate }) {
  const { user } = useAuth();
  const homePath = user ? ROLE_TO_DASHBOARD[user.role] || "/" : "/";

  return (
    <div className="max-w-lg mx-auto px-4 py-20">
      <div className="bg-white rounded-2xl border border-[#E5E5E5] shadow-xs p-8 sm:p-10 text-center space-y-5">
        <div className="w-14 h-14 bg-[#FFF1E6] text-[#FF6B00] border border-[#FF6B00]/30 rounded-2xl flex items-center justify-center mx-auto">
          <ShieldAlert className="w-7 h-7" />
        </div>

        <div className="space-y-2">
          <span className="inline-block font-mono text-xs font-extrabold bg-[#111111] text-[#FF6B00] px-2.5 py-0.5 rounded-full">
            403 FORBIDDEN
          </span>
          <h1 className="text-2xl font-extrabold text-[#111111] tracking-tight">Access Denied</h1>
          <p className="text-xs text-[#6B6B6B] leading-relaxed">
            You are not authorized to access this portal. Please select the portal associated with your registered account.
          </p>
        </div>

        {user && (
          <div className="bg-[#F5F5F5] border border-[#E5E5E5] rounded-xl p-3 text-xs text-[#6B6B6B]">
            Signed in as <strong className="text-[#111111]">{user.name}</strong> with role{" "}
            <span className="font-mono font-bold text-[#111111]">{user.role}</span>
            {user.department ? ` (${user.department})` : ""}.
          </div>
        )}

        <button
          type="button"
          onClick={() => onNavigate(homePath, true)}
          className="inline-flex items-center justify-center gap-2 bg-[#111111] hover:bg-black text-white font-bold text-xs px-5 py-2.5 rounded-xl transition cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-[#FF6B00]" />
          <span>{user ? "Return to My Dashboard" : "Go to Portal Selection"}</span>
        </button>
      </div>
    </div>
  );
}
