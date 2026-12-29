import React, { useState, useEffect, useCallback } from "react";
import {
  Building2,
  UserPlus,
  Users,
  PlusCircle,
  CheckCircle2,
  AlertCircle,
  Power,
  Lock,
  KeyRound,
  BadgeCheck,
  ScrollText,
  Copy,
  RefreshCw,
} from "lucide-react";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";

/**
 * AdminManagementPanel Component
 *
 * City Administration management console:
 * 1. Pre-approved Department Employee ID Registry (add & inspect approved IDs)
 * 2. Department Staff directory & provisioning
 * 3. Municipal Departments creation
 * 4. One-Time Special Admin Registration Key generator (Super Admin only)
 * 5. Secure Admin Login Access Key rotation
 * 6. Security & Registration Audit Logs
 */
export default function AdminManagementPanel({ currentUser, onDepartmentsUpdated }) {
  const { updateSessionToken } = useAuth();
  const [departments, setDepartments] = useState([]);
  const [users, setUsers] = useState([]);
  const [registry, setRegistry] = useState([]);
  const [regKeys, setRegKeys] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [generatedKeyOnce, setGeneratedKeyOnce] = useState("");

  // Employee Registry Form
  const [regEmpId, setRegEmpId] = useState("");
  const [regEmpDept, setRegEmpDept] = useState("");
  const [regEmpDesignation, setRegEmpDesignation] = useState("");
  const [regEmpExpectedName, setRegEmpExpectedName] = useState("");

  // Create Department form
  const [deptName, setDeptName] = useState("");
  const [deptCode, setDeptCode] = useState("");
  const [deptEmail, setDeptEmail] = useState("");
  const [deptCategories, setDeptCategories] = useState("");
  const [deptDesc, setDeptDesc] = useState("");

  // Generate One-Time Admin Registration Key form
  const [keyLabel, setKeyLabel] = useState("");
  const [keyExpiryDays, setKeyExpiryDays] = useState(7);

  // Rotate My Admin Login Access Key form
  const [rotCurrentPass, setRotCurrentPass] = useState("");
  const [rotCurrentKey, setRotCurrentKey] = useState("");
  const [rotNewKey, setRotNewKey] = useState("");
  const [rotConfirmKey, setRotConfirmKey] = useState("");

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const calls = [
        api.getDepartments(),
        api.getAdminUsers(),
        api.getEmployeeRegistry(),
        api.getAuditLogs(30),
      ];
      if (currentUser?.isSuperAdmin) {
        calls.push(api.getAdminRegistrationKeys());
      }
      const [deptRes, usersRes, regRes, auditRes, keysRes] = await Promise.all(calls);
      const deptList = deptRes.data || [];
      setDepartments(deptList);
      setUsers(usersRes.data || []);
      setRegistry(regRes.data || []);
      setAuditLogs(auditRes.data || []);
      if (keysRes?.data) setRegKeys(keysRes.data);
      if (deptList.length > 0 && !regEmpDept) {
        setRegEmpDept(deptList[0].name);
      }
      if (onDepartmentsUpdated) onDepartmentsUpdated(deptList);
    } catch (err) {
      setError(err.message || "Failed to load administration records.");
    } finally {
      setLoading(false);
    }
  }, [currentUser?.isSuperAdmin, onDepartmentsUpdated, regEmpDept]);

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const flashSuccess = (msg) => {
    setError("");
    setSuccess(msg);
    setTimeout(() => setSuccess(""), 5000);
  };

  const handleAddRegistry = async (e) => {
    e.preventDefault();
    setError("");
    try {
      await api.addEmployeeRegistryEntry({
        employeeId: regEmpId.trim().toUpperCase(),
        department: regEmpDept,
        designation: regEmpDesignation.trim(),
        expectedName: regEmpExpectedName.trim() || undefined,
      });
      setRegEmpId("");
      setRegEmpDesignation("");
      setRegEmpExpectedName("");
      flashSuccess("Employee ID added to pre-approved registry.");
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCreateDepartment = async (e) => {
    e.preventDefault();
    setError("");
    try {
      await api.createDepartment({
        name: deptName.trim(),
        code: deptCode.trim() || undefined,
        contactEmail: deptEmail.trim() || undefined,
        assignedCategories: deptCategories
          .split(",")
          .map((c) => c.trim().toLowerCase())
          .filter(Boolean),
        description: deptDesc.trim(),
      });
      setDeptName("");
      setDeptCode("");
      setDeptEmail("");
      setDeptCategories("");
      setDeptDesc("");
      flashSuccess("Department created successfully.");
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleToggleStaffActive = async (staffMember) => {
    setError("");
    try {
      await api.updateDepartmentStaff(staffMember.id, { isActive: !staffMember.isActive });
      flashSuccess(`${staffMember.name} has been ${staffMember.isActive ? "deactivated" : "reactivated"}.`);
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleGenerateRegKey = async (e) => {
    e.preventDefault();
    setError("");
    setGeneratedKeyOnce("");
    try {
      const res = await api.generateAdminRegistrationKey({
        label: keyLabel.trim() || "Authorized City Admin Key",
        expiresInDays: Number(keyExpiryDays) || 7,
      });
      setGeneratedKeyOnce(res.data?.oneTimeKey || "");
      setKeyLabel("");
      flashSuccess(res.message);
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRotateLoginKey = async (e) => {
    e.preventDefault();
    setError("");
    if (rotNewKey !== rotConfirmKey) {
      setError("New Admin Login Access Key confirmation does not match.");
      return;
    }
    try {
      const res = await api.rotateAdminLoginKey({
        currentPassword: rotCurrentPass,
        currentAdminLoginKey: rotCurrentKey,
        newAdminLoginKey: rotNewKey,
        confirmNewAdminLoginKey: rotConfirmKey,
      });
      if (res.data?.token) updateSessionToken(res.data.token);
      setRotCurrentPass("");
      setRotCurrentKey("");
      setRotNewKey("");
      setRotConfirmKey("");
      flashSuccess(res.message);
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const staffList = users.filter((u) => u.role === "DEPARTMENT_STAFF");
  const adminList = users.filter((u) => u.role === "CITY_ADMIN");
  const inputCls =
    "bg-[#F5F5F5] border border-[#E5E5E5] rounded-xl px-3 py-2 text-xs focus:outline-none focus:bg-white focus:border-[#FF6B00]";

  return (
    <div className="space-y-6">
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-xl text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="bg-[#FFF1E6] border border-[#FF6B00]/30 text-[#111111] px-4 py-3 rounded-xl text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-[#FF6B00]" />
          <span>{success}</span>
        </div>
      )}

      {/* Row 1: Pre-Approved Employee Registry + Add Department */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-[#E5E5E5] p-6 shadow-2xs space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-[#E5E5E5]">
            <div className="w-9 h-9 rounded-xl bg-[#FFF1E6] text-[#FF6B00] border border-[#FF6B00]/20 flex items-center justify-center">
              <BadgeCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#111111]">Pre-Approve Employee ID</h3>
              <p className="text-[11px] text-[#6B6B6B]">
                Only Employee IDs added here can register via the Department Portal
              </p>
            </div>
          </div>

          <form onSubmit={handleAddRegistry} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={regEmpId}
              onChange={(e) => setRegEmpId(e.target.value.toUpperCase())}
              placeholder="Employee ID (e.g. PWD2026003)"
              className={`${inputCls} font-mono uppercase`}
            />
            <select
              required
              value={regEmpDept}
              onChange={(e) => setRegEmpDept(e.target.value)}
              className={`${inputCls} font-semibold`}
            >
              {departments.map((d) => (
                <option key={d.id} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              value={regEmpDesignation}
              onChange={(e) => setRegEmpDesignation(e.target.value)}
              placeholder="Designation (e.g. Junior Engineer)"
              className={inputCls}
            />
            <input
              type="text"
              value={regEmpExpectedName}
              onChange={(e) => setRegEmpExpectedName(e.target.value)}
              placeholder="Expected Name (optional)"
              className={inputCls}
            />
            <button
              type="submit"
              className="sm:col-span-2 bg-[#FF6B00] hover:bg-[#e55f00] text-white font-bold py-2.5 rounded-xl text-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" /> Add to Approved Employee Registry
            </button>
          </form>
        </div>

        <div className="bg-white rounded-2xl border border-[#E5E5E5] p-6 shadow-2xs space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-[#E5E5E5]">
            <div className="w-9 h-9 rounded-xl bg-[#111111] text-[#FF6B00] flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#111111]">Add Municipal Department</h3>
              <p className="text-[11px] text-[#6B6B6B]">
                Register new departments for routing and employee assignment
              </p>
            </div>
          </div>

          <form onSubmit={handleCreateDepartment} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input type="text" required value={deptName} onChange={(e) => setDeptName(e.target.value)} placeholder="Department Name" className={inputCls} />
            <input type="text" value={deptCode} onChange={(e) => setDeptCode(e.target.value)} placeholder="Code (e.g. PARKS_DEPT)" className={inputCls} />
            <input type="email" value={deptEmail} onChange={(e) => setDeptEmail(e.target.value)} placeholder="Contact Email" className={inputCls} />
            <input type="text" value={deptCategories} onChange={(e) => setDeptCategories(e.target.value)} placeholder="Categories (comma-separated)" className={inputCls} />
            <input type="text" value={deptDesc} onChange={(e) => setDeptDesc(e.target.value)} placeholder="Responsibilities description" className={`sm:col-span-2 ${inputCls}`} />
            <button
              type="submit"
              className="sm:col-span-2 bg-[#111111] hover:bg-black text-white font-bold py-2.5 rounded-xl text-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5 text-[#FF6B00]" /> Add Department
            </button>
          </form>
        </div>
      </div>

      {/* Registry & Registered Staff Table */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-[#E5E5E5] shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-[#E5E5E5] flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#111111] flex items-center gap-2">
              <BadgeCheck className="w-4 h-4 text-[#FF6B00]" /> Employee ID Registry ({registry.length})
            </h3>
            {loading && <span className="text-[11px] text-[#6B6B6B]">Syncing...</span>}
          </div>
          <div className="overflow-x-auto max-h-72">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F5F5F5] text-[10px] font-bold uppercase text-[#6B6B6B] border-b border-[#E5E5E5] sticky top-0">
                <tr>
                  <th className="py-2.5 px-4">Employee ID</th>
                  <th className="py-2.5 px-4">Department</th>
                  <th className="py-2.5 px-4">Designation</th>
                  <th className="py-2.5 px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E5]">
                {registry.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 px-4 font-mono font-bold text-[#111111]">{r.employeeId}</td>
                    <td className="py-2.5 px-4 text-[#6B6B6B]">{r.departmentName}</td>
                    <td className="py-2.5 px-4 text-[#6B6B6B]">{r.designation}</td>
                    <td className="py-2.5 px-4 text-right">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${r.isClaimed ? "bg-[#F5F5F5] text-[#111111] border-[#E5E5E5]" : "bg-[#FFF1E6] text-[#FF6B00] border-[#FF6B00]/30"}`}>
                        {r.isClaimed ? "Registered" : "Available"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E5E5E5] shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-[#E5E5E5] flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#111111] flex items-center gap-2">
              <Users className="w-4 h-4 text-[#FF6B00]" /> Registered Staff ({staffList.length})
            </h3>
          </div>
          <div className="overflow-x-auto max-h-72">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F5F5F5] text-[10px] font-bold uppercase text-[#6B6B6B] border-b border-[#E5E5E5] sticky top-0">
                <tr>
                  <th className="py-2.5 px-4">Officer</th>
                  <th className="py-2.5 px-4">Dept</th>
                  <th className="py-2.5 px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E5]">
                {staffList.map((member) => (
                  <tr key={member.id}>
                    <td className="py-2.5 px-4">
                      <div className="font-bold text-[#111111]">{member.name}</div>
                      <div className="text-[10px] font-mono text-[#6B6B6B]">{member.employeeId || "—"}</div>
                    </td>
                    <td className="py-2.5 px-4 text-[#6B6B6B]">{member.department}</td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleToggleStaffActive(member)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold border border-[#E5E5E5] bg-white hover:bg-[#F5F5F5] cursor-pointer"
                      >
                        <Power className="w-3 h-3" />
                        {member.isActive ? "Active" : "Disabled"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Row 3: Rotate My Admin Login Access Key + One-Time Admin Registration Keys */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-[#E5E5E5] p-6 shadow-2xs space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-[#E5E5E5]">
            <div className="w-9 h-9 rounded-xl bg-[#111111] text-[#FF6B00] flex items-center justify-center">
              <RefreshCw className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#111111]">Rotate My Admin Login Access Key</h3>
              <p className="text-[11px] text-[#6B6B6B]">
                Invalidates all prior sessions and stores a fresh bcrypt hash
              </p>
            </div>
          </div>

          <form onSubmit={handleRotateLoginKey} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input type="password" required value={rotCurrentPass} onChange={(e) => setRotCurrentPass(e.target.value)} placeholder="Current Password" className={inputCls} />
            <input type="password" required value={rotCurrentKey} onChange={(e) => setRotCurrentKey(e.target.value)} placeholder="Current Login Access Key" className={`${inputCls} font-mono`} />
            <input type="password" required minLength={6} value={rotNewKey} onChange={(e) => setRotNewKey(e.target.value)} placeholder="New Login Access Key" className={`${inputCls} font-mono`} />
            <input type="password" required minLength={6} value={rotConfirmKey} onChange={(e) => setRotConfirmKey(e.target.value)} placeholder="Confirm New Key" className={`${inputCls} font-mono`} />
            <button type="submit" className="sm:col-span-2 bg-[#111111] hover:bg-black text-white font-bold py-2.5 rounded-xl text-xs transition cursor-pointer">
              Rotate Login Access Key
            </button>
          </form>
        </div>

        <div className="bg-white rounded-2xl border border-[#E5E5E5] p-6 shadow-2xs space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E5E5E5]">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#FFF1E6] text-[#FF6B00] border border-[#FF6B00]/20 flex items-center justify-center">
                <KeyRound className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-[#111111]">One-Time Admin Registration Keys</h3>
                <p className="text-[11px] text-[#6B6B6B]">
                  Single-use keys stored solely as SHA-256 hashes ({adminList.length} active admins)
                </p>
              </div>
            </div>
            {!currentUser?.isSuperAdmin && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F5F5F5] text-[#6B6B6B] border border-[#E5E5E5]">
                <Lock className="w-3 h-3" /> Super Admin
              </span>
            )}
          </div>

          {currentUser?.isSuperAdmin ? (
            <>
              <form onSubmit={handleGenerateRegKey} className="flex flex-col sm:flex-row gap-2">
                <input type="text" value={keyLabel} onChange={(e) => setKeyLabel(e.target.value)} placeholder="Invite Label (e.g. Deputy Commissioner)" className={`flex-1 ${inputCls}`} />
                <input type="number" min={1} max={90} value={keyExpiryDays} onChange={(e) => setKeyExpiryDays(e.target.value)} className={`w-20 ${inputCls}`} title="Days until expiry" />
                <button type="submit" className="bg-[#FF6B00] hover:bg-[#e55f00] text-white font-bold px-4 py-2 rounded-xl text-xs cursor-pointer whitespace-nowrap">
                  Generate Key
                </button>
              </form>

              {generatedKeyOnce && (
                <div className="bg-[#111111] text-white rounded-xl p-3 space-y-1.5">
                  <p className="text-[10px] text-[#FF6B00] font-bold uppercase tracking-wider">
                    Copy now — shown once only:
                  </p>
                  <div className="flex items-center justify-between gap-2 font-mono text-xs">
                    <span className="break-all">{generatedKeyOnce}</span>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard?.writeText(generatedKeyOnce)}
                      className="p-1.5 bg-white/10 hover:bg-white/20 rounded-lg cursor-pointer"
                      title="Copy key"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {regKeys.map((k) => (
                  <div key={k.id} className="flex items-center justify-between bg-[#F5F5F5] border border-[#E5E5E5] rounded-lg px-3 py-1.5 text-[11px]">
                    <span className="font-semibold text-[#111111] truncate">{k.label}</span>
                    <span className={`font-bold px-2 py-0.5 rounded-full text-[10px] ${k.isUsed ? "bg-[#E5E5E5] text-[#6B6B6B]" : "bg-[#FFF1E6] text-[#FF6B00]"}`}>
                      {k.isUsed ? "Consumed" : "Unused"}
                    </span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className="text-xs text-[#6B6B6B]">
              Only an authorized Super Administrator can generate or audit one-time City Admin Registration Keys.
            </p>
          )}
        </div>
      </div>

      {/* Audit Logs */}
      <div className="bg-white rounded-2xl border border-[#E5E5E5] shadow-2xs overflow-hidden">
        <div className="p-4 border-b border-[#E5E5E5] flex items-center gap-2">
          <ScrollText className="w-4 h-4 text-[#FF6B00]" />
          <h3 className="text-sm font-extrabold text-[#111111]">
            Security &amp; Registration Audit Log ({auditLogs.length})
          </h3>
        </div>
        <div className="overflow-x-auto max-h-64">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F5F5F5] text-[10px] font-bold uppercase text-[#6B6B6B] border-b border-[#E5E5E5] sticky top-0">
              <tr>
                <th className="py-2.5 px-4">Event</th>
                <th className="py-2.5 px-4">Identifier</th>
                <th className="py-2.5 px-4">Outcome</th>
                <th className="py-2.5 px-4">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5]">
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2 px-4 font-mono text-[10px] font-bold text-[#111111] whitespace-nowrap">{log.eventType}</td>
                  <td className="py-2 px-4 font-mono text-[11px] text-[#6B6B6B] whitespace-nowrap">{log.identifier || "—"}</td>
                  <td className="py-2 px-4 whitespace-nowrap">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${log.success ? "bg-[#FFF1E6] text-[#FF6B00]" : "bg-red-50 text-red-700"}`}>
                      {log.success ? "OK" : "BLOCKED"}
                    </span>
                  </td>
                  <td className="py-2 px-4 text-[#6B6B6B] text-[11px]">{log.details}</td>
                </tr>
              ))}
              {auditLogs.length === 0 && (
                <tr>
                  <td colSpan="4" className="py-6 text-center text-[#6B6B6B]">
                    No audit events recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
