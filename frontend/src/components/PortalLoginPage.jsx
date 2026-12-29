import React, { useState, useEffect } from "react";
import {
  User,
  Building2,
  ShieldCheck,
  ArrowLeft,
  ArrowRight,
  Lock,
  Mail,
  Phone,
  KeyRound,
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  BadgeCheck,
  Info,
} from "lucide-react";
import { useAuth, PORTAL_CONFIG } from "../context/AuthContext";
import api from "../services/api";

const PORTAL_ICONS = {
  citizen: User,
  department: Building2,
  admin: ShieldCheck,
};

/**
 * PortalLoginPage Component
 *
 * Implements three genuinely separate registration & login experiences:
 * - citizen:    Login (Mobile/Email + Password or OTP) | Register (Public Citizen Form)
 * - department: Login (Employee ID + Password)         | Register (Pre-Approved Employee ID Registry Form)
 * - admin:      Login (Admin ID + Pass + Access Key)   | Register (Step 1: Verify One-Time Key -> Step 2: Admin Form)
 */
export default function PortalLoginPage({ portal, initialMode = "login", onNavigate }) {
  const config = PORTAL_CONFIG[portal];
  const Icon = PORTAL_ICONS[portal] || User;
  const {
    loginCitizen,
    registerCitizen,
    loginWithOtp,
    loginDepartment,
    registerDepartment,
    loginAdmin,
    registerAdmin,
  } = useAuth();

  const [mode, setMode] = useState(
    initialMode === "register" ? "register" : initialMode === "forgot" ? "forgot" : "login"
  );

  // Sync mode when route changes between /login/* and /register/*
  useEffect(() => {
    setMode(initialMode === "register" ? "register" : initialMode === "forgot" ? "forgot" : "login");
    setError("");
    setNotice("");
    setDevOtpPreview("");
  }, [portal, initialMode]);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [devOtpPreview, setDevOtpPreview] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Departments dropdown for Department Employee Registration
  const [publicDepartments, setPublicDepartments] = useState([]);
  useEffect(() => {
    if (portal === "department" && mode === "register") {
      api
        .getPublicDepartments()
        .then((res) => {
          const list = res?.data || [];
          setPublicDepartments(list);
          if (list.length > 0) {
            setEmpDept((prev) => prev || list[0].name);
          }
        })
        .catch(() => {});
    }
  }, [portal, mode]);

  // ---- CITIZEN STATE ----
  const [citIdentifier, setCitIdentifier] = useState("");
  const [citPassword, setCitPassword] = useState("");
  const [otpPhone, setOtpPhone] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [citRegName, setCitRegName] = useState("");
  const [citRegPhone, setCitRegPhone] = useState("");
  const [citRegEmail, setCitRegEmail] = useState("");
  const [citRegPassword, setCitRegPassword] = useState("");
  const [citRegConfirm, setCitRegConfirm] = useState("");

  // ---- DEPARTMENT STAFF STATE ----
  const [empLoginId, setEmpLoginId] = useState("");
  const [empLoginPass, setEmpLoginPass] = useState("");
  const [empName, setEmpName] = useState("");
  const [empId, setEmpId] = useState("");
  const [empDept, setEmpDept] = useState("");
  const [empDesignation, setEmpDesignation] = useState("");
  const [empPhone, setEmpPhone] = useState("");
  const [empEmail, setEmpEmail] = useState("");
  const [empPass, setEmpPass] = useState("");
  const [empConfirm, setEmpConfirm] = useState("");

  // ---- CITY ADMIN STATE ----
  const [admLoginId, setAdmLoginId] = useState("");
  const [admLoginPass, setAdmLoginPass] = useState("");
  const [admLoginKey, setAdmLoginKey] = useState("");
  const [admKeyVerified, setAdmKeyVerified] = useState(false);
  const [admRegKey, setAdmRegKey] = useState("");
  const [admKeyLabel, setAdmKeyLabel] = useState("");
  const [admName, setAdmName] = useState("");
  const [admId, setAdmId] = useState("");
  const [admEmail, setAdmEmail] = useState("");
  const [admPhone, setAdmPhone] = useState("");
  const [admPass, setAdmPass] = useState("");
  const [admConfirm, setAdmConfirm] = useState("");
  const [admNewLoginKey, setAdmNewLoginKey] = useState("");
  const [admConfirmLoginKey, setAdmConfirmLoginKey] = useState("");

  // ---- FORGOT PASSWORD STATE ----
  const [forgotIdentifier, setForgotIdentifier] = useState("");
  const [forgotOtp, setForgotOtp] = useState("");
  const [forgotNewPassword, setForgotNewPassword] = useState("");
  const [forgotSent, setForgotSent] = useState(false);

  const resetMessages = () => {
    setError("");
    setNotice("");
    setDevOtpPreview("");
  };

  const goMode = (nextMode) => {
    resetMessages();
    if (nextMode === "register") onNavigate(config.registerPath);
    else if (nextMode === "login") onNavigate(config.loginPath);
    else setMode(nextMode);
  };

  // ---------------- HANDLERS ----------------
  const handleCitizenLogin = async (e) => {
    e.preventDefault();
    resetMessages();
    setSubmitting(true);
    try {
      await loginCitizen({ identifier: citIdentifier.trim(), password: citPassword });
      onNavigate(config.dashboardPath, true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCitizenRegister = async (e) => {
    e.preventDefault();
    resetMessages();
    if (citRegPassword !== citRegConfirm) {
      setError("Password and Confirm Password do not match.");
      return;
    }
    setSubmitting(true);
    try {
      await registerCitizen({
        name: citRegName.trim(),
        phoneNumber: citRegPhone.trim(),
        email: citRegEmail.trim(),
        password: citRegPassword,
        confirmPassword: citRegConfirm,
      });
      onNavigate(config.dashboardPath, true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleOtpSubmit = async (e) => {
    e.preventDefault();
    resetMessages();
    setSubmitting(true);
    try {
      if (!otpSent) {
        const res = await api.requestOtp({ phoneNumber: otpPhone.trim(), portal: "citizen" });
        setOtpSent(true);
        setNotice(res.message);
        if (res.data?.devOtp) setDevOtpPreview(res.data.devOtp);
      } else {
        await loginWithOtp({ phoneNumber: otpPhone.trim(), otp: otpCode.trim(), portal: "citizen" });
        onNavigate(config.dashboardPath, true);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeptLogin = async (e) => {
    e.preventDefault();
    resetMessages();
    setSubmitting(true);
    try {
      await loginDepartment({ employeeId: empLoginId.trim(), password: empLoginPass });
      onNavigate(config.dashboardPath, true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeptRegister = async (e) => {
    e.preventDefault();
    resetMessages();
    if (empPass !== empConfirm) {
      setError("Password and Confirm Password do not match.");
      return;
    }
    setSubmitting(true);
    try {
      await registerDepartment({
        name: empName.trim(),
        employeeId: empId.trim().toUpperCase(),
        department: empDept,
        designation: empDesignation.trim(),
        phoneNumber: empPhone.trim(),
        email: empEmail.trim(),
        password: empPass,
        confirmPassword: empConfirm,
      });
      onNavigate(config.dashboardPath, true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    resetMessages();
    setSubmitting(true);
    try {
      await loginAdmin({
        adminId: admLoginId.trim(),
        password: admLoginPass,
        adminLoginKey: admLoginKey.trim(),
      });
      onNavigate(config.dashboardPath, true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyAdminKey = async (e) => {
    e.preventDefault();
    resetMessages();
    setSubmitting(true);
    try {
      const res = await api.verifyAdminRegistrationKey(admRegKey.trim());
      setAdmKeyVerified(true);
      setAdmKeyLabel(res.data?.label || "Authorized Key");
      setNotice(res.message);
    } catch (err) {
      setAdmKeyVerified(false);
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminRegister = async (e) => {
    e.preventDefault();
    resetMessages();
    if (admPass !== admConfirm) {
      setError("Password and Confirm Password do not match.");
      return;
    }
    if (admNewLoginKey !== admConfirmLoginKey) {
      setError("Admin Login Access Key confirmation does not match.");
      return;
    }
    setSubmitting(true);
    try {
      await registerAdmin({
        name: admName.trim(),
        adminId: admId.trim().toUpperCase(),
        email: admEmail.trim(),
        phoneNumber: admPhone.trim(),
        password: admPass,
        confirmPassword: admConfirm,
        registrationKey: admRegKey.trim(),
        adminLoginKey: admNewLoginKey.trim(),
        confirmAdminLoginKey: admConfirmLoginKey.trim(),
      });
      onNavigate(config.dashboardPath, true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    resetMessages();
    setSubmitting(true);
    try {
      if (!forgotSent) {
        const res = await api.forgotPassword({ identifier: forgotIdentifier.trim() });
        setForgotSent(true);
        setNotice(res.message);
        if (res.data?.devOtp) setDevOtpPreview(res.data.devOtp);
      } else {
        const res = await api.resetPassword({
          identifier: forgotIdentifier.trim(),
          otp: forgotOtp.trim(),
          newPassword: forgotNewPassword,
        });
        setForgotSent(false);
        setMode("login");
        setNotice(res.message);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls =
    "w-full bg-[#F5F5F5] border border-[#E5E5E5] text-[#111111] rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#FF6B00]/20 focus:border-[#FF6B00] transition";

  return (
    <div className="max-w-lg mx-auto px-4 py-10 sm:py-12">
      <button
        type="button"
        onClick={() => onNavigate("/")}
        className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6B6B6B] hover:text-[#111111] mb-4 transition cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Portal Selection
      </button>

      <div className="bg-white rounded-2xl border border-[#E5E5E5] shadow-xs p-6 sm:p-8 space-y-5">
        {/* Header */}
        <div className="text-center space-y-2">
          <div
            className={`w-12 h-12 rounded-xl flex items-center justify-center mx-auto border ${
              portal === "citizen"
                ? "bg-[#FFF1E6] text-[#FF6B00] border-[#FF6B00]/20"
                : "bg-[#111111] text-[#FF6B00] border-[#111111]"
            }`}
          >
            <Icon className="w-6 h-6" />
          </div>
          <div>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#F5F5F5] text-[#6B6B6B] border border-[#E5E5E5] uppercase tracking-wider mb-1">
              {config.accentBadge}
            </span>
            <h1 className="text-xl font-extrabold text-[#111111] tracking-tight">{config.title}</h1>
            <p className="text-xs text-[#6B6B6B] mt-0.5">
              {mode === "register"
                ? portal === "citizen"
                  ? "Public Citizen Account Registration"
                  : portal === "department"
                  ? "Verified Department Employee Registration"
                  : "Authorized City Administrator Registration"
                : mode === "forgot"
                ? "Password Recovery"
                : `Sign in using ${config.credentialsLabel}`}
            </p>
          </div>
        </div>

        {/* Citizen Password vs OTP toggle */}
        {portal === "citizen" && (mode === "login" || mode === "otp") && (
          <div className="grid grid-cols-2 bg-[#F5F5F5] p-1 rounded-xl border border-[#E5E5E5]">
            <button
              type="button"
              onClick={() => {
                resetMessages();
                setMode("login");
              }}
              className={`py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 ${
                mode === "login"
                  ? "bg-white text-[#111111] shadow-2xs border border-[#E5E5E5]"
                  : "text-[#6B6B6B] hover:text-[#111111]"
              }`}
            >
              <Lock className="w-3.5 h-3.5" /> Password
            </button>
            <button
              type="button"
              onClick={() => {
                resetMessages();
                setMode("otp");
              }}
              className={`py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 ${
                mode === "otp"
                  ? "bg-white text-[#111111] shadow-2xs border border-[#E5E5E5]"
                  : "text-[#6B6B6B] hover:text-[#111111]"
              }`}
            >
              <Phone className="w-3.5 h-3.5" /> Mobile OTP
            </button>
          </div>
        )}

        {/* Alerts */}
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-800 px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-start gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-red-600" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div className="bg-[#FFF1E6] border border-[#FF6B00]/30 text-[#111111] px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5 text-[#FF6B00]" />
            <div className="space-y-1">
              <p>{notice}</p>
              {devOtpPreview && (
                <p className="font-mono text-[11px] bg-white px-2 py-0.5 rounded border border-[#FF6B00]/30 inline-block">
                  Dev Preview OTP: <strong>{devOtpPreview}</strong>
                </p>
              )}
            </div>
          </div>
        )}

        {/* ==================== 1. CITIZEN FORMS ==================== */}
        {portal === "citizen" && mode === "login" && (
          <form onSubmit={handleCitizenLogin} className="space-y-4">
            <div>
              <label className="block text-[11px] font-bold text-[#111111] uppercase tracking-wider mb-1">
                Mobile Number / Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#6B6B6B] absolute left-3 top-2.5" />
                <input
                  type="text"
                  required
                  value={citIdentifier}
                  onChange={(e) => setCitIdentifier(e.target.value)}
                  placeholder="9876543210 or you@example.com"
                  className={`${inputCls} pl-9`}
                />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-bold text-[#111111] uppercase tracking-wider">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    resetMessages();
                    setMode("forgot");
                  }}
                  className="text-[11px] font-bold text-[#FF6B00] hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#6B6B6B] absolute left-3 top-2.5" />
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={citPassword}
                  onChange={(e) => setCitPassword(e.target.value)}
                  placeholder="Enter your password"
                  className={`${inputCls} pl-9 pr-9`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  className="absolute right-3 top-2.5 text-[#6B6B6B] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-[#FF6B00] hover:bg-[#e55f00] text-white font-bold py-2.5 rounded-xl text-xs transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <span>{submitting ? "Signing In..." : "Sign In to Citizen Portal"}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        {portal === "citizen" && mode === "otp" && (
          <form onSubmit={handleOtpSubmit} className="space-y-4">
            <div>
              <label className="block text-[11px] font-bold text-[#111111] uppercase tracking-wider mb-1">
                Registered Mobile Number
              </label>
              <input
                type="tel"
                required
                disabled={otpSent}
                value={otpPhone}
                onChange={(e) => setOtpPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className={`${inputCls} disabled:opacity-70`}
              />
            </div>
            {otpSent && (
              <div>
                <label className="block text-[11px] font-bold text-[#111111] uppercase tracking-wider mb-1">
                  6-Digit OTP
                </label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="Enter OTP"
                  className={`${inputCls} font-mono tracking-widest`}
                />
              </div>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-[#FF6B00] hover:bg-[#e55f00] text-white font-bold py-2.5 rounded-xl text-xs transition cursor-pointer disabled:opacity-60"
            >
              {submitting ? "Please wait..." : otpSent ? "Verify OTP & Sign In" : "Send Login OTP"}
            </button>
          </form>
        )}

        {portal === "citizen" && mode === "register" && (
          <form onSubmit={handleCitizenRegister} className="space-y-3">
            <div>
              <label className="block text-[11px] font-bold text-[#111111] uppercase tracking-wider mb-1">Full Name</label>
              <input type="text" required value={citRegName} onChange={(e) => setCitRegName(e.target.value)} placeholder="e.g. Aarav Gupta" className={inputCls} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#111111] uppercase tracking-wider mb-1">Mobile Number</label>
                <input type="tel" required value={citRegPhone} onChange={(e) => setCitRegPhone(e.target.value)} placeholder="9876500000" className={inputCls} />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#111111] uppercase tracking-wider mb-1">Email Address</label>
                <input type="email" required value={citRegEmail} onChange={(e) => setCitRegEmail(e.target.value)} placeholder="you@example.com" className={inputCls} />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#111111] uppercase tracking-wider mb-1">Password</label>
                <input type="password" required minLength={6} value={citRegPassword} onChange={(e) => setCitRegPassword(e.target.value)} placeholder="Min 6 chars" className={inputCls} />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#111111] uppercase tracking-wider mb-1">Confirm Password</label>
                <input type="password" required minLength={6} value={citRegConfirm} onChange={(e) => setCitRegConfirm(e.target.value)} placeholder="Repeat password" className={inputCls} />
              </div>
            </div>
            <p className="text-[11px] text-[#6B6B6B] bg-[#F5F5F5] border border-[#E5E5E5] rounded-xl px-3 py-2 flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-[#FF6B00] flex-shrink-0" />
              Role <strong className="text-[#111111]">CITIZEN</strong> is assigned automatically server-side.
            </p>
            <button type="submit" disabled={submitting} className="w-full bg-[#FF6B00] hover:bg-[#e55f00] text-white font-bold py-2.5 rounded-xl text-xs transition cursor-pointer disabled:opacity-60">
              {submitting ? "Creating Account..." : "Register as Citizen"}
            </button>
          </form>
        )}

        {/* ==================== 2. DEPARTMENT STAFF FORMS ==================== */}
        {portal === "department" && mode === "login" && (
          <form onSubmit={handleDeptLogin} className="space-y-4">
            <div>
              <label className="block text-[11px] font-bold text-[#111111] uppercase tracking-wider mb-1">
                Employee ID
              </label>
              <div className="relative">
                <BadgeCheck className="w-4 h-4 text-[#6B6B6B] absolute left-3 top-2.5" />
                <input
                  type="text"
                  required
                  value={empLoginId}
                  onChange={(e) => setEmpLoginId(e.target.value.toUpperCase())}
                  placeholder="e.g. PWD2026001"
                  className={`${inputCls} pl-9 font-mono uppercase`}
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#111111] uppercase tracking-wider mb-1">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#6B6B6B] absolute left-3 top-2.5" />
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={empLoginPass}
                  onChange={(e) => setEmpLoginPass(e.target.value)}
                  placeholder="Enter your password"
                  className={`${inputCls} pl-9 pr-9`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  className="absolute right-3 top-2.5 text-[#6B6B6B] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-[#111111] hover:bg-black text-white font-bold py-2.5 rounded-xl text-xs transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <span>{submitting ? "Authenticating Employee..." : "Sign In to Department Portal"}</span>
              <ArrowRight className="w-4 h-4 text-[#FF6B00]" />
            </button>
          </form>
        )}

        {portal === "department" && mode === "register" && (
          <form onSubmit={handleDeptRegister} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#111111] uppercase tracking-wider mb-1">Full Name</label>
                <input type="text" required value={empName} onChange={(e) => setEmpName(e.target.value)} placeholder="e.g. Rahul Kumar" className={inputCls} />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#111111] uppercase tracking-wider mb-1">Employee ID</label>
                <input type="text" required value={empId} onChange={(e) => setEmpId(e.target.value.toUpperCase())} placeholder="e.g. PWD2026002" className={`${inputCls} font-mono uppercase`} />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#111111] uppercase tracking-wider mb-1">Department</label>
                <select required value={empDept} onChange={(e) => setEmpDept(e.target.value)} className={`${inputCls} font-semibold`}>
                  {publicDepartments.length === 0 && <option value="">Loading...</option>}
                  {publicDepartments.map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#111111] uppercase tracking-wider mb-1">Designation</label>
                <input type="text" required value={empDesignation} onChange={(e) => setEmpDesignation(e.target.value)} placeholder="e.g. Junior Engineer" className={inputCls} />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#111111] uppercase tracking-wider mb-1">Mobile Number</label>
                <input type="tel" required value={empPhone} onChange={(e) => setEmpPhone(e.target.value)} placeholder="9876500001" className={inputCls} />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#111111] uppercase tracking-wider mb-1">Email Address</label>
                <input type="email" required value={empEmail} onChange={(e) => setEmpEmail(e.target.value)} placeholder="employee@civicpulse.org" className={inputCls} />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#111111] uppercase tracking-wider mb-1">Password</label>
                <input type="password" required minLength={6} value={empPass} onChange={(e) => setEmpPass(e.target.value)} placeholder="Min 6 chars" className={inputCls} />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#111111] uppercase tracking-wider mb-1">Confirm Password</label>
                <input type="password" required minLength={6} value={empConfirm} onChange={(e) => setEmpConfirm(e.target.value)} placeholder="Repeat password" className={inputCls} />
              </div>
            </div>
            <p className="text-[11px] text-[#6B6B6B] bg-[#F5F5F5] border border-[#E5E5E5] rounded-xl px-3 py-2 flex items-start gap-1.5">
              <Info className="w-3.5 h-3.5 text-[#FF6B00] flex-shrink-0 mt-0.5" />
              <span>Employee ID is verified against City Administration&apos;s pre-approved registry and matched to the selected department.</span>
            </p>
            <button type="submit" disabled={submitting} className="w-full bg-[#111111] hover:bg-black text-white font-bold py-2.5 rounded-xl text-xs transition cursor-pointer disabled:opacity-60">
              {submitting ? "Verifying Employee ID..." : "Verify & Register Employee"}
            </button>
          </form>
        )}

        {/* ==================== 3. CITY ADMIN FORMS ==================== */}
        {portal === "admin" && mode === "login" && (
          <form onSubmit={handleAdminLogin} className="space-y-3.5">
            <div>
              <label className="block text-[11px] font-bold text-[#111111] uppercase tracking-wider mb-1">Admin ID</label>
              <div className="relative">
                <ShieldCheck className="w-4 h-4 text-[#6B6B6B] absolute left-3 top-2.5" />
                <input
                  type="text"
                  required
                  value={admLoginId}
                  onChange={(e) => setAdmLoginId(e.target.value.toUpperCase())}
                  placeholder="e.g. CITYADMIN001"
                  className={`${inputCls} pl-9 font-mono uppercase`}
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#111111] uppercase tracking-wider mb-1">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#6B6B6B] absolute left-3 top-2.5" />
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={admLoginPass}
                  onChange={(e) => setAdmLoginPass(e.target.value)}
                  placeholder="Enter password"
                  className={`${inputCls} pl-9 pr-9`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  className="absolute right-3 top-2.5 text-[#6B6B6B] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#111111] uppercase tracking-wider mb-1">
                Admin Login Access Key
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[#FF6B00] absolute left-3 top-2.5" />
                <input
                  type="password"
                  required
                  value={admLoginKey}
                  onChange={(e) => setAdmLoginKey(e.target.value)}
                  placeholder="Enter your separate login access key"
                  className={`${inputCls} pl-9 font-mono`}
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-[#111111] hover:bg-black text-white font-bold py-2.5 rounded-xl text-xs transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <span>{submitting ? "Verifying Credentials..." : "Sign In to City Administration"}</span>
              <ArrowRight className="w-4 h-4 text-[#FF6B00]" />
            </button>
          </form>
        )}

        {portal === "admin" && mode === "register" && !admKeyVerified && (
          <form onSubmit={handleVerifyAdminKey} className="space-y-4">
            <div className="bg-[#FFF1E6] border border-[#FF6B00]/30 rounded-xl p-3 text-xs text-[#111111] space-y-1">
              <p className="font-bold flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-[#FF6B00]" /> Step 1: Verify One-Time Registration Key
              </p>
              <p className="text-[11px] text-[#6B6B6B]">
                City Administration registration requires a valid single-use Special Admin Registration Key issued by a Super Administrator.
              </p>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#111111] uppercase tracking-wider mb-1">
                Special Admin Registration Key
              </label>
              <input
                type="password"
                required
                value={admRegKey}
                onChange={(e) => setAdmRegKey(e.target.value)}
                placeholder="Enter your one-time registration key"
                className={`${inputCls} font-mono`}
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-[#111111] hover:bg-black text-white font-bold py-2.5 rounded-xl text-xs transition cursor-pointer disabled:opacity-60"
            >
              {submitting ? "Verifying Key..." : "Verify Registration Key"}
            </button>
          </form>
        )}

        {portal === "admin" && mode === "register" && admKeyVerified && (
          <form onSubmit={handleAdminRegister} className="space-y-3">
            <div className="bg-[#FFF1E6] border border-[#FF6B00]/30 rounded-xl px-3 py-2 text-[11px] text-[#111111] flex items-center justify-between">
              <span className="font-bold">✓ Key Verified ({admKeyLabel})</span>
              <button
                type="button"
                onClick={() => setAdmKeyVerified(false)}
                className="text-[#FF6B00] font-bold hover:underline cursor-pointer"
              >
                Change
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#111111] uppercase tracking-wider mb-1">Full Name</label>
                <input type="text" required value={admName} onChange={(e) => setAdmName(e.target.value)} placeholder="City Administrator" className={inputCls} />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#111111] uppercase tracking-wider mb-1">Admin ID</label>
                <input type="text" required value={admId} onChange={(e) => setAdmId(e.target.value.toUpperCase())} placeholder="CITYADMIN003" className={`${inputCls} font-mono uppercase`} />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#111111] uppercase tracking-wider mb-1">Official Email</label>
                <input type="email" required value={admEmail} onChange={(e) => setAdmEmail(e.target.value)} placeholder="admin@city.gov.in" className={inputCls} />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#111111] uppercase tracking-wider mb-1">Mobile Number</label>
                <input type="tel" required value={admPhone} onChange={(e) => setAdmPhone(e.target.value)} placeholder="9876500002" className={inputCls} />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#111111] uppercase tracking-wider mb-1">Password</label>
                <input type="password" required minLength={6} value={admPass} onChange={(e) => setAdmPass(e.target.value)} placeholder="Min 6 chars" className={inputCls} />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#111111] uppercase tracking-wider mb-1">Confirm Password</label>
                <input type="password" required minLength={6} value={admConfirm} onChange={(e) => setAdmConfirm(e.target.value)} placeholder="Repeat password" className={inputCls} />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-[#E5E5E5]">
              <div>
                <label className="block text-[11px] font-bold text-[#FF6B00] uppercase tracking-wider mb-1">
                  Set Admin Login Access Key
                </label>
                <input type="password" required minLength={6} value={admNewLoginKey} onChange={(e) => setAdmNewLoginKey(e.target.value)} placeholder="Required at every login" className={`${inputCls} font-mono`} />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#FF6B00] uppercase tracking-wider mb-1">
                  Confirm Login Access Key
                </label>
                <input type="password" required minLength={6} value={admConfirmLoginKey} onChange={(e) => setAdmConfirmLoginKey(e.target.value)} placeholder="Repeat login key" className={`${inputCls} font-mono`} />
              </div>
            </div>
            <button type="submit" disabled={submitting} className="w-full bg-[#111111] hover:bg-black text-white font-bold py-2.5 rounded-xl text-xs transition cursor-pointer disabled:opacity-60">
              {submitting ? "Creating Administrator..." : "Complete Admin Registration & Consume Key"}
            </button>
          </form>
        )}

        {/* ==================== FORGOT PASSWORD ==================== */}
        {mode === "forgot" && (
          <form onSubmit={handleForgotSubmit} className="space-y-4">
            <input
              type="text"
              required
              disabled={forgotSent}
              value={forgotIdentifier}
              onChange={(e) => setForgotIdentifier(e.target.value)}
              placeholder="Registered email or mobile number"
              className={`${inputCls} disabled:opacity-70`}
            />
            {forgotSent && (
              <>
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={forgotOtp}
                  onChange={(e) => setForgotOtp(e.target.value.replace(/\D/g, ""))}
                  placeholder="6-digit reset code"
                  className={`${inputCls} font-mono tracking-widest`}
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={forgotNewPassword}
                  onChange={(e) => setForgotNewPassword(e.target.value)}
                  placeholder="New password (min 6 chars)"
                  className={inputCls}
                />
              </>
            )}
            <button type="submit" disabled={submitting} className="w-full bg-[#111111] hover:bg-black text-white font-bold py-2.5 rounded-xl text-xs transition cursor-pointer disabled:opacity-60">
              {submitting ? "Please wait..." : forgotSent ? "Reset Password" : "Send Reset Code"}
            </button>
            <button type="button" onClick={() => goMode("login")} className="w-full text-xs font-bold text-[#6B6B6B] hover:text-[#111111] cursor-pointer">
              Back to Sign In
            </button>
          </form>
        )}

        {/* Footer Switch Between Login & Register + Demo Hint */}
        <div className="pt-4 border-t border-[#E5E5E5] text-center space-y-3">
          {mode !== "register" ? (
            <p className="text-xs text-[#6B6B6B]">
              {portal === "citizen" && (
                <>
                  New citizen?{" "}
                  <button type="button" onClick={() => goMode("register")} className="font-bold text-[#FF6B00] hover:underline cursor-pointer">
                    Register here
                  </button>
                </>
              )}
              {portal === "department" && (
                <button type="button" onClick={() => goMode("register")} className="font-bold text-[#FF6B00] hover:underline cursor-pointer">
                  New employee? Register here.
                </button>
              )}
              {portal === "admin" && (
                <button type="button" onClick={() => goMode("register")} className="font-bold text-[#FF6B00] hover:underline cursor-pointer">
                  Have a valid one-time Admin Registration Key? Register here.
                </button>
              )}
            </p>
          ) : (
            <p className="text-xs text-[#6B6B6B]">
              Already registered?{" "}
              <button type="button" onClick={() => goMode("login")} className="font-bold text-[#FF6B00] hover:underline cursor-pointer">
                Sign in here
              </button>
            </p>
          )}

          <div className="text-[10px] text-[#6B6B6B] bg-[#F5F5F5]/70 border border-[#E5E5E5] rounded-xl p-2.5 text-left space-y-0.5 font-mono">
            <p className="font-sans font-bold text-[#111111] text-[10px] uppercase tracking-wider">
              Demo Credentials
            </p>
            {config.demoLines.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
