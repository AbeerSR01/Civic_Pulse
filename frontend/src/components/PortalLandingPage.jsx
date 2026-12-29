import React from "react";
import { User, Building2, ShieldCheck, ArrowRight, Lock, KeyRound } from "lucide-react";
import { PORTAL_CONFIG } from "../context/AuthContext";

/**
 * PortalLandingPage Component
 *
 * Displays three independent portals with their distinct login credential requirements.
 */
export default function PortalLandingPage({ onNavigate }) {
  const cards = [
    {
      ...PORTAL_CONFIG.citizen,
      icon: User,
      iconWrap: "bg-[#FFF1E6] text-[#FF6B00] border-[#FF6B00]/20",
      buttonClass: "bg-[#FF6B00] hover:bg-[#e55f00] text-white",
      registerLabel: "New citizen? Register publicly",
    },
    {
      ...PORTAL_CONFIG.department,
      icon: Building2,
      iconWrap: "bg-[#F5F5F5] text-[#111111] border-[#E5E5E5]",
      buttonClass: "bg-[#111111] hover:bg-black text-white",
      registerLabel: "New employee? Register with Employee ID",
    },
    {
      ...PORTAL_CONFIG.admin,
      icon: ShieldCheck,
      iconWrap: "bg-[#111111] text-[#FF6B00] border-[#111111]",
      buttonClass: "bg-[#111111] hover:bg-black text-white",
      registerLabel: "Have a one-time Admin Registration Key?",
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-10">
      <div className="text-center max-w-2xl mx-auto space-y-3">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-[#FFF1E6] text-[#FF6B00] border border-[#FF6B00]/20">
          <Lock className="w-3 h-3" /> Three-Portal Strict RBAC Platform (SIH25031)
        </span>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-[#111111] tracking-tight">
          Select Your <span className="text-[#FF6B00]">CivicPulse</span> Portal
        </h1>
        <p className="text-sm text-[#6B6B6B] leading-relaxed">
          Each portal uses its own dedicated registration and login mechanism. Accounts can only access the dashboard matching their verified database role.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.id}
              className="bg-white rounded-2xl border border-[#E5E5E5] p-6 sm:p-7 shadow-2xs hover:shadow-md hover:border-[#FF6B00]/50 transition-all flex flex-col justify-between space-y-6"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div className={`w-12 h-12 rounded-xl flex items-center justify-center border ${card.iconWrap}`}>
                    <Icon className="w-6 h-6" />
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#F5F5F5] text-[#6B6B6B] border border-[#E5E5E5]">
                    {card.accentBadge}
                  </span>
                </div>

                <div>
                  <h2 className="text-lg font-extrabold text-[#111111] tracking-tight">{card.cardTitle}</h2>
                  <p className="text-xs text-[#6B6B6B] mt-1.5 leading-relaxed">{card.description}</p>
                </div>

                <div className="bg-[#F5F5F5] border border-[#E5E5E5] rounded-xl p-3 space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#6B6B6B] flex items-center gap-1">
                    <KeyRound className="w-3 h-3 text-[#FF6B00]" /> Login Credentials
                  </span>
                  <p className="text-xs font-bold text-[#111111]">{card.credentialsLabel}</p>
                </div>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => onNavigate(card.loginPath)}
                  className={`w-full font-bold py-2.5 px-4 rounded-xl text-xs transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99] ${card.buttonClass}`}
                >
                  <span>Enter {card.cardTitle}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate(card.registerPath)}
                  className="w-full text-[11px] font-bold text-[#6B6B6B] hover:text-[#FF6B00] transition py-1 cursor-pointer"
                >
                  {card.registerLabel}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="bg-[#F5F5F5] border border-[#E5E5E5] rounded-2xl p-4 sm:px-6 text-xs text-[#6B6B6B] flex items-center gap-2.5">
        <ShieldCheck className="w-4 h-4 text-[#FF6B00] flex-shrink-0" />
        <span>
          <strong className="text-[#111111]">Zero Cross-Portal Access:</strong> Citizens, Department Employees, and City Administrators have strictly isolated APIs, routes, rate-limited authentication, and registration audit logs.
        </span>
      </div>
    </div>
  );
}
