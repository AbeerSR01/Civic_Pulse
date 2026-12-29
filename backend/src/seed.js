/**
 * seed.js
 *
 * PostgreSQL Database Seed Script for Civic Pulse (SIH25031).
 * Populates:
 * - Municipal Departments
 * - Users (CITIZEN, DEPARTMENT_STAFF, CITY_ADMIN)
 * - Pre-approved Employee Registry (claimed + unclaimed IDs)
 * - Registered Department Employees
 * - City Administrators (with hashed Admin Login Access Keys)
 * - One-time Special Admin Registration Key (stored ONLY as SHA-256 hash)
 * - Initial Ranchi civic complaints
 */

import dotenv from "dotenv";
dotenv.config();

import bcrypt from "bcryptjs";
import { initDB, pool } from "./config/db.js";
import Department from "./models/Department.js";
import User from "./models/User.js";
import EmployeeRegistry from "./models/EmployeeRegistry.js";
import DepartmentEmployee from "./models/DepartmentEmployee.js";
import CityAdministrator from "./models/CityAdministrator.js";
import AdminRegistrationKey from "./models/AdminRegistrationKey.js";
import AuditLog from "./models/AuditLog.js";
import AuthOtp from "./models/AuthOtp.js";
import Complaint from "./models/Complaint.js";
import { ROLES } from "./utils/rbac.js";

async function seedDatabase() {
  try {
    console.log("🌱 [Seed] Initializing database schema...");
    await initDB();

    console.log("🧹 [Seed] Clearing existing records...");
    await Complaint.deleteAll();
    await AuthOtp.deleteAll();
    await AuditLog.deleteAll();
    await AdminRegistrationKey.deleteAll();
    await CityAdministrator.deleteAll();
    await DepartmentEmployee.deleteAll();
    await EmployeeRegistry.deleteAll();
    await User.deleteAll();
    await Department.deleteAll();

    // 1. Seed Municipal Departments
    console.log("🏢 [Seed] Creating Municipal Departments...");
    const deptMap = {};
    const departmentsData = [
      {
        name: "Public Works",
        code: "PUBLIC_WORKS",
        description: "Roads, potholes, bridges, footpaths, and public infrastructure maintenance.",
        contactEmail: "pwd@civicpulse.org",
        assignedCategories: ["pothole"],
      },
      {
        name: "Sanitation",
        code: "SANITATION",
        description: "Waste collection, overflowing dumpsters, recycling, and city hygiene.",
        contactEmail: "sanitation@civicpulse.org",
        assignedCategories: ["garbage"],
      },
      {
        name: "Electrical",
        code: "ELECTRICAL",
        description: "Streetlights, power cables, traffic signals, and municipal electrical grids.",
        contactEmail: "electrical@civicpulse.org",
        assignedCategories: ["streetlight"],
      },
      {
        name: "Water Supply",
        code: "WATER_SUPPLY",
        description: "Water pipeline leaks, drainage overflow, water quality, and sewer systems.",
        contactEmail: "water@civicpulse.org",
        assignedCategories: ["water"],
      },
    ];

    for (const d of departmentsData) {
      const created = await Department.create(d);
      deptMap[created.name] = created;
    }

    // 2. Seed Users
    console.log("👥 [Seed] Creating RBAC Users...");
    const demoPasswordHash = await bcrypt.hash("password123", 10);

    const citizen = await User.create({
      name: "Rahul Sharma",
      email: "citizen@civicpulse.org",
      passwordHash: demoPasswordHash,
      role: ROLES.CITIZEN,
      phoneNumber: "+91 98765 43210",
    });

    const citizen2 = await User.create({
      name: "Priya Patel",
      email: "priya@civicpulse.org",
      passwordHash: demoPasswordHash,
      role: ROLES.CITIZEN,
      phoneNumber: "+91 98765 43213",
    });

    const admin1 = await User.create({
      name: "Director Verma",
      email: "admin@civicpulse.org",
      passwordHash: demoPasswordHash,
      role: ROLES.CITY_ADMIN,
      phoneNumber: "+91 98765 43211",
      isSuperAdmin: true,
    });

    const admin2 = await User.create({
      name: "Chief Admin K. Patel",
      email: "cityadmin@civicpulse.org",
      passwordHash: demoPasswordHash,
      role: ROLES.CITY_ADMIN,
      phoneNumber: "+91 98765 43217",
      isSuperAdmin: false,
    });

    const staffSeeds = [
      { empId: "PWD2026001", name: "Officer Anita Roy", email: "department@civicpulse.org", phone: "+91 98765 43212", dept: "Public Works", designation: "Junior Engineer" },
      { empId: "SAN2026001", name: "Officer Rajesh Kumar", email: "sanitation.staff@civicpulse.org", phone: "+91 98765 43214", dept: "Sanitation", designation: "Zone Inspector" },
      { empId: "ELC2026001", name: "Officer Vikram Sen", email: "electrical.staff@civicpulse.org", phone: "+91 98765 43215", dept: "Electrical", designation: "Grid Supervisor" },
      { empId: "WTR2026001", name: "Officer Meera Rao", email: "water.staff@civicpulse.org", phone: "+91 98765 43216", dept: "Water Supply", designation: "Pipeline Manager" },
    ];

    const staffUsers = {};
    for (const s of staffSeeds) {
      const dept = deptMap[s.dept];
      const u = await User.create({
        name: s.name,
        email: s.email,
        passwordHash: demoPasswordHash,
        role: ROLES.DEPARTMENT_STAFF,
        department: s.dept,
        phoneNumber: s.phone,
      });
      staffUsers[s.empId] = u;

      await EmployeeRegistry.create({
        employeeId: s.empId,
        departmentId: dept?.id || null,
        departmentName: s.dept,
        designation: s.designation,
        expectedName: s.name,
        createdBy: admin1.id,
      });
      await EmployeeRegistry.markClaimed(s.empId, u.id);

      await DepartmentEmployee.create({
        employeeId: s.empId,
        userId: u.id,
        departmentId: dept?.id || null,
        designation: s.designation,
        registrationStatus: "VERIFIED",
      });
    }

    // 3. Seed Unclaimed Pre-Approved Employee IDs for testing Department Registration
    console.log("🪪 [Seed] Seeding Pre-Approved Unclaimed Employee IDs...");
    const unclaimedRegistry = [
      { empId: "PWD2026002", dept: "Public Works", designation: "Junior Engineer" },
      { empId: "SAN2026002", dept: "Sanitation", designation: "Sanitation Officer" },
      { empId: "ELC2026002", dept: "Electrical", designation: "Electrical Technician" },
      { empId: "WTR2026002", dept: "Water Supply", designation: "Field Inspector" },
    ];
    for (const r of unclaimedRegistry) {
      await EmployeeRegistry.create({
        employeeId: r.empId,
        departmentId: deptMap[r.dept]?.id || null,
        departmentName: r.dept,
        designation: r.designation,
        createdBy: admin1.id,
      });
    }

    // 4. Seed City Administrators with hashed Admin Login Access Keys
    console.log("🔐 [Seed] Creating City Administrator Credentials...");
    const loginKeyHash1 = await bcrypt.hash("ADMINKEY-2026", 10);
    const loginKeyHash2 = await bcrypt.hash("ADMINKEY-002", 10);

    await CityAdministrator.create({
      adminId: "CITYADMIN001",
      userId: admin1.id,
      adminLoginKeyHash: loginKeyHash1,
      accountStatus: "ACTIVE",
    });

    await CityAdministrator.create({
      adminId: "CITYADMIN002",
      userId: admin2.id,
      adminLoginKeyHash: loginKeyHash2,
      accountStatus: "ACTIVE",
    });

    // 5. Seed One-Time Special Admin Registration Key (stored ONLY as SHA-256 hash)
    console.log("🗝️ [Seed] Creating One-Time Admin Registration Key (hashed)...");
    await AdminRegistrationKey.create({
      rawKey: "SIH25031-ADMIN-REG-2026",
      label: "Initial Authorized City Admin Registration Key",
      expiresInDays: 30,
      createdBy: admin1.id,
    });

    // 6. Seed Initial Ranchi Complaints
    console.log("📋 [Seed] Creating Initial Complaints (Ranchi Sector)...");
    const officerPwd = staffUsers["PWD2026001"];
    const officerElec = staffUsers["ELC2026001"];

    const comp1 = await Complaint.create({
      ticketId: "COMP-101",
      title: "Pothole / Road Damage Reported",
      category: "pothole",
      description: "Deep dangerous pothole near the crosswalk on Main Street causing traffic slowdown and tire damage.",
      address: "142 Main Street, Downtown, Ranchi",
      lat: 23.3441,
      lng: 85.3096,
      photoUrl: "https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=600&q=80",
      status: "In Progress",
      department: "Public Works",
      reportedBy: citizen.id,
      citizenName: citizen.name,
      priorityScore: 18,
      slaDeadline: new Date(Date.now() - 1000 * 3600 * 24),
    });
    await Complaint.addUpvote(comp1.id, citizen.id);
    await Complaint.addUpvote(comp1.id, citizen2.id);

    const comp2 = await Complaint.create({
      ticketId: "COMP-102",
      title: "Garbage Overflow / Waste Clearance",
      category: "garbage",
      description: "Overflowing community dumpster attracting pests and spreading unpleasant odor across the street.",
      address: "Corner of Oak Avenue & 4th St, Ranchi",
      lat: 23.352,
      lng: 85.321,
      photoUrl: "https://images.unsplash.com/photo-1530587191325-3db32d826c18?auto=format&fit=crop&w=600&q=80",
      status: "Pending",
      department: "Sanitation",
      reportedBy: citizen.id,
      citizenName: citizen.name,
      priorityScore: 9,
      slaDeadline: new Date(Date.now() + 1000 * 3600 * 24 * 2),
    });
    await Complaint.addUpvote(comp2.id, citizen.id);

    const comp3 = await Complaint.create({
      ticketId: "COMP-103",
      title: "Faulty Streetlight Hazard",
      category: "streetlight",
      description: "Streetlight flickering rapidly and completely turning off at night, creating safety hazard for pedestrians.",
      address: "88 Pine Road, North Sector, Ranchi",
      lat: 23.338,
      lng: 85.298,
      photoUrl: "https://images.unsplash.com/photo-1509114397022-ed747cca3f65?auto=format&fit=crop&w=600&q=80",
      status: "Resolved",
      department: "Electrical",
      reportedBy: citizen.id,
      citizenName: citizen.name,
      priorityScore: 12,
      slaDeadline: new Date(Date.now() - 1000 * 3600 * 48),
    });
    await Complaint.addUpvote(comp3.id, citizen.id);
    await Complaint.updateStatus(comp3.id, {
      status: "Resolved",
      remarks: "Replaced faulty LED light fixture and checked circuit wiring.",
      officerName: officerElec.name,
      changedBy: officerElec.id,
      resolutionProofUrl: "https://images.unsplash.com/photo-1517646287270-a5a9ca602e5c?auto=format&fit=crop&w=600&q=80",
    });

    await Complaint.create({
      ticketId: "COMP-104",
      title: "Water Pipeline Leakage",
      category: "water",
      description: "Water pipe rupture on main road spewing clean water and flooding neighbor driveway.",
      address: "52 Elm Street, West District, Ranchi",
      lat: 23.36,
      lng: 85.34,
      photoUrl: "https://images.unsplash.com/photo-1541888946425-d0fbb186a5b2?auto=format&fit=crop&w=600&q=80",
      status: "Pending",
      department: "Water Supply",
      reportedBy: citizen2.id,
      citizenName: citizen2.name,
      priorityScore: 3,
      slaDeadline: new Date(Date.now() + 1000 * 3600 * 24 * 3),
    });

    const comp5 = await Complaint.create({
      ticketId: "COMP-105",
      title: "Hazardous Road Crack near Market Square",
      category: "pothole",
      description: "Hazardous road crack near Market Square repaired by crew awaiting citizen verification.",
      address: "Market Square, Main Rd, Ranchi",
      lat: 23.348,
      lng: 85.315,
      photoUrl: "https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=600&q=80",
      status: "Pending Verification",
      department: "Public Works",
      reportedBy: citizen.id,
      citizenName: citizen.name,
      priorityScore: 15,
      slaDeadline: new Date(Date.now() - 1000 * 3600 * 12),
    });
    await Complaint.addUpvote(comp5.id, citizen.id);
    await Complaint.updateStatus(comp5.id, {
      status: "Pending Verification",
      remarks: "Crew completed asphalt sealing and resurfacing. Awaiting citizen verification.",
      officerName: officerPwd.name,
      changedBy: officerPwd.id,
      resolutionProofUrl: "https://images.unsplash.com/photo-1517646287270-a5a9ca602e5c?auto=format&fit=crop&w=600&q=80",
    });

    console.log(`
================================================================
✅ [Seed] CivicPulse 3-Portal RBAC Database Seeded!
================================================================
CITIZEN PORTAL:
  Email/Mobile: citizen@civicpulse.org / 9876543210
  Password:     password123

DEPARTMENT STAFF PORTAL (Employee ID + Password):
  PWD2026001 / password123 (Public Works)
  SAN2026001 / password123 (Sanitation)
  ELC2026001 / password123 (Electrical)
  WTR2026001 / password123 (Water Supply)
  Unclaimed Registry IDs (for registration): PWD2026002, SAN2026002, ELC2026002, WTR2026002

CITY ADMINISTRATION PORTAL (Admin ID + Password + Login Access Key):
  CITYADMIN001 / password123 / ADMINKEY-2026 (Super Admin)
  CITYADMIN002 / password123 / ADMINKEY-002  (Standard Admin)
  One-Time Admin Registration Key: SIH25031-ADMIN-REG-2026
================================================================
    `);

    if (pool) {
      try {
        await pool.end();
      } catch {
        // ignore
      }
    }
    process.exit(0);
  } catch (error) {
    console.error("❌ [Seed Error]:", error);
    process.exit(1);
  }
}

seedDatabase();
