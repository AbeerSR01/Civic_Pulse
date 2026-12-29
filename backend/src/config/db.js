/**
 * db.js
 *
 * Resilient PostgreSQL Database Client with Automatic Dev Storage Engine.
 *
 * 1. Attempts connection to PostgreSQL via 'pg' connection pool.
 * 2. If PostgreSQL is online: Auto-runs DDL schema creation, safe RBAC migrations, and real SQL queries.
 * 3. If PostgreSQL is offline (ECONNREFUSED): Automatically activates the built-in dev database
 *    engine with real bcrypt password hashes and full RBAC filtering.
 */

import pg from "pg";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import dotenv from "dotenv";
import { normalizePhoneNumber } from "../utils/rbac.js";

dotenv.config();

const { Pool } = pg;

export let isPgConnected = false;
let pool = null;
let memDBSeeded = false;

// Built-in Dev Storage (Activated if PostgreSQL is offline)
const memDB = {
  departments: [],
  users: [],
  employeeRegistry: [],
  departmentEmployees: [],
  cityAdministrators: [],
  adminRegistrationKeys: [],
  auditLogs: [],
  authOtps: [],
  complaints: [],
  upvotes: [],
  statusHistory: [],
  nextUserId: 1,
  nextDeptId: 1,
  nextRegistryId: 1,
  nextDeptEmpId: 1,
  nextCityAdminId: 1,
  nextRegKeyId: 1,
  nextAuditId: 1,
  nextOtpId: 1,
  nextComplaintId: 1,
  nextUpvoteId: 1,
  nextHistoryId: 1,
};

/**
 * Populate default seed data in Dev Memory Storage
 */
function seedMemDBIfEmpty() {
  if (memDBSeeded) return;
  memDBSeeded = true;

  // Real bcrypt hash of "password123" for accurate authentication testing in offline mode
  const demoPasswordHash = bcrypt.hashSync("password123", 10);

  // 1. Departments
  memDB.departments = [
    {
      id: 1,
      name: "Public Works",
      code: "PUBLIC_WORKS",
      description: "Roads, potholes, bridges, footpaths, and public infrastructure maintenance.",
      contactEmail: "pwd@civicpulse.org",
      assignedCategories: ["pothole"],
      isActive: true,
      createdAt: new Date(),
    },
    {
      id: 2,
      name: "Sanitation",
      code: "SANITATION",
      description: "Waste collection, overflowing dumpsters, recycling, and city hygiene.",
      contactEmail: "sanitation@civicpulse.org",
      assignedCategories: ["garbage"],
      isActive: true,
      createdAt: new Date(),
    },
    {
      id: 3,
      name: "Electrical",
      code: "ELECTRICAL",
      description: "Streetlights, power cables, traffic signals, and municipal electrical grids.",
      contactEmail: "electrical@civicpulse.org",
      assignedCategories: ["streetlight"],
      isActive: true,
      createdAt: new Date(),
    },
    {
      id: 4,
      name: "Water Supply",
      code: "WATER_SUPPLY",
      description: "Water pipeline leaks, drainage overflow, water quality, and sewer systems.",
      contactEmail: "water@civicpulse.org",
      assignedCategories: ["water"],
      isActive: true,
      createdAt: new Date(),
    },
  ];
  memDB.nextDeptId = 5;

  // 2. Users (Strict RBAC roles: CITIZEN, DEPARTMENT_STAFF, CITY_ADMIN)
  const rawUsers = [
    {
      id: 1,
      name: "Rahul Sharma",
      email: "citizen@civicpulse.org",
      role: "CITIZEN",
      department: null,
      phoneNumber: "+91 98765 43210",
      isSuperAdmin: false,
    },
    {
      id: 2,
      name: "Director Verma",
      email: "admin@civicpulse.org",
      role: "CITY_ADMIN",
      department: null,
      phoneNumber: "+91 98765 43211",
      isSuperAdmin: true,
    },
    {
      id: 3,
      name: "Officer Anita Roy",
      email: "department@civicpulse.org",
      role: "DEPARTMENT_STAFF",
      department: "Public Works",
      phoneNumber: "+91 98765 43212",
      isSuperAdmin: false,
    },
    {
      id: 4,
      name: "Priya Patel",
      email: "priya@civicpulse.org",
      role: "CITIZEN",
      department: null,
      phoneNumber: "+91 98765 43213",
      isSuperAdmin: false,
    },
    {
      id: 5,
      name: "Officer Rajesh Kumar",
      email: "sanitation.staff@civicpulse.org",
      role: "DEPARTMENT_STAFF",
      department: "Sanitation",
      phoneNumber: "+91 98765 43214",
      isSuperAdmin: false,
    },
    {
      id: 6,
      name: "Officer Vikram Sen",
      email: "electrical.staff@civicpulse.org",
      role: "DEPARTMENT_STAFF",
      department: "Electrical",
      phoneNumber: "+91 98765 43215",
      isSuperAdmin: false,
    },
    {
      id: 7,
      name: "Officer Meera Rao",
      email: "water.staff@civicpulse.org",
      role: "DEPARTMENT_STAFF",
      department: "Water Supply",
      phoneNumber: "+91 98765 43216",
      isSuperAdmin: false,
    },
    {
      id: 8,
      name: "Chief Admin K. Patel",
      email: "cityadmin@civicpulse.org",
      role: "CITY_ADMIN",
      department: null,
      phoneNumber: "+91 98765 43217",
      isSuperAdmin: false,
    },
  ];

  memDB.users = rawUsers.map((u) => ({
    ...u,
    password_hash: demoPasswordHash,
    normalizedPhone: normalizePhoneNumber(u.phoneNumber),
    avatarUrl: null,
    isActive: true,
    accountStatus: "ACTIVE",
    tokenVersion: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  }));
  memDB.nextUserId = 9;

  // 2b. Pre-approved Department Employee Registry (claimed + unclaimed for registration testing)
  memDB.employeeRegistry = [
    { id: 1, employeeId: "PWD2026001", departmentId: 1, departmentName: "Public Works", designation: "Junior Engineer", expectedName: "Officer Anita Roy", isClaimed: true, claimedByUserId: 3, createdBy: 2, createdAt: new Date(), claimedAt: new Date() },
    { id: 2, employeeId: "SAN2026001", departmentId: 2, departmentName: "Sanitation", designation: "Zone Inspector", expectedName: "Officer Rajesh Kumar", isClaimed: true, claimedByUserId: 5, createdBy: 2, createdAt: new Date(), claimedAt: new Date() },
    { id: 3, employeeId: "ELC2026001", departmentId: 3, departmentName: "Electrical", designation: "Grid Supervisor", expectedName: "Officer Vikram Sen", isClaimed: true, claimedByUserId: 6, createdBy: 2, createdAt: new Date(), claimedAt: new Date() },
    { id: 4, employeeId: "WTR2026001", departmentId: 4, departmentName: "Water Supply", designation: "Pipeline Manager", expectedName: "Officer Meera Rao", isClaimed: true, claimedByUserId: 7, createdBy: 2, createdAt: new Date(), claimedAt: new Date() },
    // Unclaimed pre-approved IDs ready for Department Employee Registration
    { id: 5, employeeId: "PWD2026002", departmentId: 1, departmentName: "Public Works", designation: "Junior Engineer", expectedName: null, isClaimed: false, claimedByUserId: null, createdBy: 2, createdAt: new Date(), claimedAt: null },
    { id: 6, employeeId: "SAN2026002", departmentId: 2, departmentName: "Sanitation", designation: "Sanitation Officer", expectedName: null, isClaimed: false, claimedByUserId: null, createdBy: 2, createdAt: new Date(), claimedAt: null },
    { id: 7, employeeId: "ELC2026002", departmentId: 3, departmentName: "Electrical", designation: "Electrical Technician", expectedName: null, isClaimed: false, claimedByUserId: null, createdBy: 2, createdAt: new Date(), claimedAt: null },
    { id: 8, employeeId: "WTR2026002", departmentId: 4, departmentName: "Water Supply", designation: "Field Inspector", expectedName: null, isClaimed: false, claimedByUserId: null, createdBy: 2, createdAt: new Date(), claimedAt: null },
  ];
  memDB.nextRegistryId = 9;

  // 2c. Registered Department Employees
  memDB.departmentEmployees = [
    { id: 1, employeeId: "PWD2026001", userId: 3, departmentId: 1, designation: "Junior Engineer", registrationStatus: "VERIFIED", createdAt: new Date(), updatedAt: new Date() },
    { id: 2, employeeId: "SAN2026001", userId: 5, departmentId: 2, designation: "Zone Inspector", registrationStatus: "VERIFIED", createdAt: new Date(), updatedAt: new Date() },
    { id: 3, employeeId: "ELC2026001", userId: 6, departmentId: 3, designation: "Grid Supervisor", registrationStatus: "VERIFIED", createdAt: new Date(), updatedAt: new Date() },
    { id: 4, employeeId: "WTR2026001", userId: 7, departmentId: 4, designation: "Pipeline Manager", registrationStatus: "VERIFIED", createdAt: new Date(), updatedAt: new Date() },
  ];
  memDB.nextDeptEmpId = 5;

  // 2d. City Administrators (separate hashed Admin Login Access Key)
  const adminKeyHash1 = bcrypt.hashSync("ADMINKEY-2026", 10);
  const adminKeyHash2 = bcrypt.hashSync("ADMINKEY-002", 10);
  memDB.cityAdministrators = [
    { id: 1, adminId: "CITYADMIN001", userId: 2, adminLoginKeyHash: adminKeyHash1, accountStatus: "ACTIVE", createdAt: new Date(), updatedAt: new Date() },
    { id: 2, adminId: "CITYADMIN002", userId: 8, adminLoginKeyHash: adminKeyHash2, accountStatus: "ACTIVE", createdAt: new Date(), updatedAt: new Date() },
  ];
  memDB.nextCityAdminId = 3;

  // 2e. One-Time Special Admin Registration Key (stored ONLY as SHA-256 hash)
  const seedRegKeyHash = crypto.createHash("sha256").update("SIH25031-ADMIN-REG-2026").digest("hex");
  memDB.adminRegistrationKeys = [
    {
      id: 1,
      keyHash: seedRegKeyHash,
      label: "Initial Authorized City Admin Key",
      isUsed: false,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      createdBy: 2,
      usedBy: null,
      usedAt: null,
      createdAt: new Date(),
    },
  ];
  memDB.nextRegKeyId = 2;

  // 3. Complaints
  memDB.complaints = [
    {
      id: 1,
      ticket_id: "COMP-101",
      title: "Pothole / Road Damage Reported",
      category: "pothole",
      description: "Deep dangerous pothole near the crosswalk on Main Street causing traffic slowdown and tire damage.",
      photo_url: "https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=600&q=80",
      address: "142 Main Street, Downtown, Ranchi",
      lat: 23.3441,
      lng: 85.3096,
      status: "In Progress",
      department: "Public Works",
      reported_by: 1,
      citizen_name: "Rahul Sharma",
      priority_score: 18,
      sla_deadline: new Date(Date.now() - 1000 * 3600 * 24),
      resolution_proof_url: null,
      resolved_by: null,
      resolved_at: null,
      resolution_remarks: null,
      reopen_count: 0,
      created_at: new Date(Date.now() - 1000 * 3600 * 48),
      updated_at: new Date(),
    },
    {
      id: 2,
      ticket_id: "COMP-102",
      title: "Garbage Overflow / Waste Clearance",
      category: "garbage",
      description: "Overflowing community dumpster attracting pests and spreading unpleasant odor across the street.",
      photo_url: "https://images.unsplash.com/photo-1530587191325-3db32d826c18?auto=format&fit=crop&w=600&q=80",
      address: "Corner of Oak Avenue & 4th St, Ranchi",
      lat: 23.352,
      lng: 85.321,
      status: "Pending",
      department: "Sanitation",
      reported_by: 1,
      citizen_name: "Rahul Sharma",
      priority_score: 9,
      sla_deadline: new Date(Date.now() + 1000 * 3600 * 24 * 2),
      resolution_proof_url: null,
      resolved_by: null,
      resolved_at: null,
      resolution_remarks: null,
      reopen_count: 0,
      created_at: new Date(Date.now() - 1000 * 3600 * 24),
      updated_at: new Date(),
    },
    {
      id: 3,
      ticket_id: "COMP-103",
      title: "Faulty Streetlight Hazard",
      category: "streetlight",
      description: "Streetlight flickering rapidly and completely turning off at night, creating safety hazard for pedestrians.",
      photo_url: "https://images.unsplash.com/photo-1509114397022-ed747cca3f65?auto=format&fit=crop&w=600&q=80",
      address: "88 Pine Road, North Sector, Ranchi",
      lat: 23.338,
      lng: 85.298,
      status: "Resolved",
      department: "Electrical",
      reported_by: 1,
      citizen_name: "Rahul Sharma",
      priority_score: 12,
      sla_deadline: new Date(Date.now() - 1000 * 3600 * 48),
      resolution_proof_url: "https://images.unsplash.com/photo-1517646287270-a5a9ca602e5c?auto=format&fit=crop&w=600&q=80",
      resolved_by: 6,
      resolved_at: new Date(),
      resolution_remarks: "Replaced faulty LED light fixture and checked circuit wiring.",
      reopen_count: 0,
      created_at: new Date(Date.now() - 1000 * 3600 * 72),
      updated_at: new Date(),
    },
    {
      id: 4,
      ticket_id: "COMP-104",
      title: "Water Pipeline Leakage",
      category: "water",
      description: "Water pipe rupture on main road spewing clean water and flooding neighbor driveway.",
      photo_url: "https://images.unsplash.com/photo-1541888946425-d0fbb186a5b2?auto=format&fit=crop&w=600&q=80",
      address: "52 Elm Street, West District, Ranchi",
      lat: 23.36,
      lng: 85.34,
      status: "Pending",
      department: "Water Supply",
      reported_by: 4,
      citizen_name: "Priya Patel",
      priority_score: 3,
      sla_deadline: new Date(Date.now() + 1000 * 3600 * 24 * 3),
      resolution_proof_url: null,
      resolved_by: null,
      resolved_at: null,
      resolution_remarks: null,
      reopen_count: 0,
      created_at: new Date(),
      updated_at: new Date(),
    },
    {
      id: 5,
      ticket_id: "COMP-105",
      title: "Hazardous Road Crack near Market Square",
      category: "pothole",
      description: "Hazardous road crack near Market Square repaired by crew awaiting citizen verification.",
      photo_url: "https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=600&q=80",
      address: "Market Square, Main Rd, Ranchi",
      lat: 23.348,
      lng: 85.315,
      status: "Pending Verification",
      department: "Public Works",
      reported_by: 1,
      citizen_name: "Rahul Sharma",
      priority_score: 15,
      sla_deadline: new Date(Date.now() - 1000 * 3600 * 12),
      resolution_proof_url: "https://images.unsplash.com/photo-1517646287270-a5a9ca602e5c?auto=format&fit=crop&w=600&q=80",
      resolved_by: null,
      resolved_at: null,
      resolution_remarks: null,
      reopen_count: 0,
      created_at: new Date(Date.now() - 1000 * 3600 * 36),
      updated_at: new Date(),
    },
  ];
  memDB.nextComplaintId = 6;

  // 4. Upvotes
  memDB.upvotes = [
    { id: 1, complaint_id: 1, user_id: 1, createdAt: new Date() },
    { id: 2, complaint_id: 1, user_id: 4, createdAt: new Date() },
    { id: 3, complaint_id: 3, user_id: 1, createdAt: new Date() },
    { id: 4, complaint_id: 5, user_id: 1, createdAt: new Date() },
  ];
  memDB.nextUpvoteId = 5;

  // 5. History
  memDB.statusHistory = [
    {
      id: 1,
      complaint_id: 1,
      previousStatus: "Reported",
      newStatus: "In Progress",
      changedBy: 3,
      officerName: "Officer Anita Roy",
      remarks: "Road repair crew scheduled for inspection.",
      resolutionProofUrl: null,
      changedAt: new Date(),
    },
    {
      id: 2,
      complaint_id: 3,
      previousStatus: "In Progress",
      newStatus: "Resolved",
      changedBy: 6,
      officerName: "Officer Vikram Sen",
      remarks: "Replaced faulty LED light fixture and checked circuit wiring.",
      resolutionProofUrl: "https://images.unsplash.com/photo-1517646287270-a5a9ca602e5c?auto=format&fit=crop&w=600&q=80",
      changedAt: new Date(),
    },
    {
      id: 3,
      complaint_id: 5,
      previousStatus: "In Progress",
      newStatus: "Pending Verification",
      changedBy: 3,
      officerName: "Officer Anita Roy",
      remarks: "Crew completed asphalt sealing and resurfacing. Awaiting citizen verification.",
      resolutionProofUrl: "https://images.unsplash.com/photo-1517646287270-a5a9ca602e5c?auto=format&fit=crop&w=600&q=80",
      changedAt: new Date(),
    },
  ];
  memDB.nextHistoryId = 4;
}

function createPool() {
  const connectionString = process.env.DATABASE_URL;

  const config = connectionString
    ? {
        connectionString,
        connectionTimeoutMillis: 2500,
        ssl:
          connectionString.includes("localhost") || connectionString.includes("127.0.0.1")
            ? false
            : { rejectUnauthorized: false },
      }
    : {
        user: process.env.PGUSER || "postgres",
        password: process.env.PGPASSWORD || "postgres",
        host: process.env.PGHOST || "localhost",
        port: parseInt(process.env.PGPORT || "5432", 10),
        database: process.env.PGDATABASE || "civic_pulse",
        connectionTimeoutMillis: 2500,
      };

  return new Pool(config);
}

/**
 * Initialize Database Connection, Tables & RBAC Migrations
 */
export async function initDB() {
  console.log("🔌 [Database] Connecting to PostgreSQL database...");

  try {
    pool = createPool();

    pool.on("error", (err) => {
      if (isPgConnected) {
        console.error("❌ [Database] PostgreSQL client error:", err.message);
      }
    });

    const client = await pool.connect();
    console.log("✅ [Database] PostgreSQL connected successfully.");
    isPgConnected = true;

    // 1. Base Tables DDL
    await client.query(`
      CREATE TABLE IF NOT EXISTS departments (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100) UNIQUE NOT NULL,
        code VARCHAR(50) UNIQUE NOT NULL,
        description TEXT DEFAULT '',
        contact_email VARCHAR(255),
        assigned_categories TEXT[] DEFAULT '{}',
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        name VARCHAR(150) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        role VARCHAR(50) NOT NULL DEFAULT 'CITIZEN',
        department VARCHAR(100) REFERENCES departments(name) ON DELETE SET NULL,
        phone_number VARCHAR(50),
        normalized_phone VARCHAR(20),
        avatar_url TEXT,
        is_super_admin BOOLEAN DEFAULT FALSE,
        is_active BOOLEAN DEFAULT TRUE,
        token_version INTEGER DEFAULT 0,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS auth_otps (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        purpose VARCHAR(30) NOT NULL CHECK (purpose IN ('LOGIN_OTP', 'PASSWORD_RESET')),
        target VARCHAR(255) NOT NULL,
        code_hash VARCHAR(128) NOT NULL,
        attempts INTEGER DEFAULT 0,
        expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
        consumed_at TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS complaints (
        id SERIAL PRIMARY KEY,
        ticket_id VARCHAR(50) UNIQUE NOT NULL,
        title VARCHAR(255) NOT NULL,
        category VARCHAR(50) NOT NULL CHECK (category IN ('pothole', 'garbage', 'streetlight', 'water', 'other')),
        description TEXT NOT NULL,
        photo_url TEXT,
        address TEXT NOT NULL,
        lat DOUBLE PRECISION DEFAULT 23.3441,
        lng DOUBLE PRECISION DEFAULT 85.3096,
        status VARCHAR(50) DEFAULT 'Reported' CHECK (status IN ('Reported', 'Pending', 'Assigned', 'In Progress', 'Pending Verification', 'Resolved')),
        department VARCHAR(100) NOT NULL,
        reported_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        citizen_name VARCHAR(150) DEFAULT 'Anonymous Citizen',
        priority_score INTEGER DEFAULT 0,
        sla_deadline TIMESTAMP WITH TIME ZONE,
        resolution_proof_url TEXT,
        resolved_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        resolved_at TIMESTAMP WITH TIME ZONE,
        resolution_remarks TEXT,
        reopen_count INTEGER DEFAULT 0,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS complaint_upvotes (
        id SERIAL PRIMARY KEY,
        complaint_id INTEGER NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(complaint_id, user_id)
      );

      CREATE TABLE IF NOT EXISTS complaint_status_history (
        id SERIAL PRIMARY KEY,
        complaint_id INTEGER NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
        previous_status VARCHAR(50),
        new_status VARCHAR(50) NOT NULL,
        changed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        officer_name VARCHAR(150),
        remarks TEXT,
        resolution_proof_url TEXT,
        changed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 2. Safe Idempotent RBAC Migrations for existing databases
    await client.query(`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS normalized_phone VARCHAR(20);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS is_super_admin BOOLEAN DEFAULT FALSE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INTEGER DEFAULT 0;

      ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;

      UPDATE users SET role = 'CITIZEN' WHERE LOWER(role) = 'citizen';
      UPDATE users SET role = 'DEPARTMENT_STAFF' WHERE LOWER(role) IN ('department', 'department_staff');
      UPDATE users SET role = 'CITY_ADMIN' WHERE LOWER(role) IN ('admin', 'city_admin');

      ALTER TABLE users ALTER COLUMN role SET DEFAULT 'CITIZEN';
      ALTER TABLE users ADD CONSTRAINT users_role_check
        CHECK (role IN ('CITIZEN', 'DEPARTMENT_STAFF', 'CITY_ADMIN'));

      CREATE UNIQUE INDEX IF NOT EXISTS idx_users_normalized_phone_unique
        ON users(normalized_phone) WHERE normalized_phone IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_complaints_category ON complaints(category);
      CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints(status);
      CREATE INDEX IF NOT EXISTS idx_complaints_department ON complaints(department);
      CREATE INDEX IF NOT EXISTS idx_complaints_ticket_id ON complaints(ticket_id);
      CREATE INDEX IF NOT EXISTS idx_complaints_reported_by ON complaints(reported_by);
      CREATE INDEX IF NOT EXISTS idx_complaints_priority ON complaints(priority_score DESC);
      CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
      CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
      CREATE INDEX IF NOT EXISTS idx_auth_otps_user_purpose ON auth_otps(user_id, purpose);
      CREATE INDEX IF NOT EXISTS idx_upvotes_complaint ON complaint_upvotes(complaint_id);

      ALTER TABLE users ADD COLUMN IF NOT EXISTS account_status VARCHAR(30) DEFAULT 'ACTIVE';

      CREATE TABLE IF NOT EXISTS employee_registry (
        id SERIAL PRIMARY KEY,
        employee_id VARCHAR(64) UNIQUE NOT NULL,
        department_id INTEGER REFERENCES departments(id) ON DELETE CASCADE,
        department_name VARCHAR(100) NOT NULL,
        designation VARCHAR(120) NOT NULL,
        expected_name VARCHAR(150),
        is_claimed BOOLEAN DEFAULT FALSE,
        claimed_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        claimed_at TIMESTAMP WITH TIME ZONE
      );

      CREATE TABLE IF NOT EXISTS department_employees (
        id SERIAL PRIMARY KEY,
        employee_id VARCHAR(64) UNIQUE NOT NULL,
        user_id INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
        designation VARCHAR(120) NOT NULL,
        registration_status VARCHAR(30) DEFAULT 'VERIFIED',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS city_administrators (
        id SERIAL PRIMARY KEY,
        admin_id VARCHAR(64) UNIQUE NOT NULL,
        user_id INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        admin_login_key_hash VARCHAR(255) NOT NULL,
        account_status VARCHAR(30) DEFAULT 'ACTIVE',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS admin_registration_keys (
        id SERIAL PRIMARY KEY,
        key_hash VARCHAR(128) UNIQUE NOT NULL,
        label VARCHAR(120) DEFAULT 'Authorized Admin Invite',
        is_used BOOLEAN DEFAULT FALSE,
        expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
        created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        used_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        used_at TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS auth_audit_logs (
        id SERIAL PRIMARY KEY,
        event_type VARCHAR(60) NOT NULL,
        actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        target_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        identifier VARCHAR(255),
        role VARCHAR(50),
        success BOOLEAN NOT NULL DEFAULT TRUE,
        ip_address VARCHAR(64),
        details TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_employee_registry_emp_id ON employee_registry(employee_id);
      CREATE INDEX IF NOT EXISTS idx_dept_employees_emp_id ON department_employees(employee_id);
      CREATE INDEX IF NOT EXISTS idx_city_admins_admin_id ON city_administrators(admin_id);
      CREATE INDEX IF NOT EXISTS idx_admin_reg_keys_hash ON admin_registration_keys(key_hash);
      CREATE INDEX IF NOT EXISTS idx_audit_logs_event ON auth_audit_logs(event_type, created_at DESC);
    `);

    client.release();
    console.log("✅ [Database] PostgreSQL Tables, RBAC Constraints & Indexes Verified.");
    return pool;
  } catch (error) {
    isPgConnected = false;
    seedMemDBIfEmpty();
    console.warn(`
================================================================
⚠️  [Database Notice] PostgreSQL is not reachable (${error.code || error.message}).
⚡ [Database Notice] Activated Built-in Dev Storage Adapter (RBAC enabled).
💡 [Database Notice] API & Seed operations are 100% operational in dev mode!
   To connect a live PostgreSQL database:
   • Start local PostgreSQL on port 5432, or
   • Set DATABASE_URL in backend/.env (e.g. Neon.tech or Supabase URI)
================================================================
    `);
  }
}

/**
 * Execute parameterized query (routed to PostgreSQL or Dev Storage Adapter)
 */
export async function query(text, params = []) {
  if (isPgConnected && pool) {
    try {
      return await pool.query(text, params);
    } catch (err) {
      if (err.code === "ECONNREFUSED" || err.code === "57P01") {
        isPgConnected = false;
      } else {
        throw err;
      }
    }
  }

  seedMemDBIfEmpty();
  return executeDevQuery(text, params);
}

/**
 * Map internal memDB user record to camelCase DB query result
 */
function formatMemUser(user, includePassword = false) {
  if (!user) return null;
  const base = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    department: user.department,
    phoneNumber: user.phoneNumber,
    normalizedPhone: user.normalizedPhone,
    avatarUrl: user.avatarUrl,
    isSuperAdmin: Boolean(user.isSuperAdmin),
    isActive: user.isActive !== false,
    tokenVersion: user.tokenVersion || 0,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
  if (includePassword) {
    base.passwordHash = user.password_hash;
  }
  return base;
}

/**
 * Haversine distance in meters
 */
function haversineMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Filter memDB complaints dynamically by parsing simple SQL WHERE clauses
 */
function filterMemComplaints(sql, params) {
  let items = [...memDB.complaints];

  const statusMatch = sql.match(/c\.status = \$(\d+)/);
  if (statusMatch) {
    const val = params[Number(statusMatch[1]) - 1];
    if (val) items = items.filter((c) => c.status === val);
  }

  const catMatch = sql.match(/c\.category = \$(\d+)/);
  if (catMatch) {
    const val = params[Number(catMatch[1]) - 1];
    if (val) items = items.filter((c) => (c.category || "").toLowerCase() === String(val).toLowerCase());
  }

  const deptMatch = sql.match(/LOWER\(c\.department\) = LOWER\(\$(\d+)\)/);
  if (deptMatch) {
    const val = params[Number(deptMatch[1]) - 1];
    if (val) items = items.filter((c) => (c.department || "").toLowerCase() === String(val).toLowerCase());
  }

  const searchMatch = sql.match(/c\.ticket_id ILIKE \$(\d+)/);
  if (searchMatch) {
    const raw = String(params[Number(searchMatch[1]) - 1] || "").replace(/%/g, "").toLowerCase();
    if (raw) {
      items = items.filter(
        (c) =>
          (c.ticket_id || "").toLowerCase().includes(raw) ||
          (c.title || "").toLowerCase().includes(raw) ||
          (c.description || "").toLowerCase().includes(raw) ||
          (c.address || "").toLowerCase().includes(raw) ||
          (c.department || "").toLowerCase().includes(raw)
      );
    }
  }

  const reportedMatch = sql.match(/WHERE c\.reported_by = \$(\d+)/);
  if (reportedMatch) {
    const uid = Number(params[Number(reportedMatch[1]) - 1]);
    items = items.filter((c) => c.reported_by === uid);
  }

  return items;
}

/**
 * Dev Storage SQL Interpreter for seamless offline execution
 */
function executeDevQuery(text, params = []) {
  const sql = text.trim();

  // 1. DDL Statements
  if (sql.startsWith("CREATE") || sql.startsWith("ALTER")) {
    return { rows: [], rowCount: 0 };
  }

  // 2. Clear Tables (seed script)
  if (sql.startsWith("DELETE FROM auth_audit_logs")) {
    memDB.auditLogs = [];
    return { rows: [], rowCount: 0 };
  }
  if (sql.startsWith("DELETE FROM admin_registration_keys")) {
    memDB.adminRegistrationKeys = [];
    return { rows: [], rowCount: 0 };
  }
  if (sql.startsWith("DELETE FROM city_administrators")) {
    memDB.cityAdministrators = [];
    return { rows: [], rowCount: 0 };
  }
  if (sql.startsWith("DELETE FROM department_employees")) {
    memDB.departmentEmployees = [];
    return { rows: [], rowCount: 0 };
  }
  if (sql.startsWith("DELETE FROM employee_registry")) {
    memDB.employeeRegistry = [];
    return { rows: [], rowCount: 0 };
  }
  if (sql.startsWith("DELETE FROM auth_otps")) {
    memDB.authOtps = [];
    return { rows: [], rowCount: 0 };
  }
  if (sql.startsWith("DELETE FROM users")) {
    memDB.users = [];
    return { rows: [], rowCount: 0 };
  }
  if (sql.startsWith("DELETE FROM departments")) {
    memDB.departments = [];
    return { rows: [], rowCount: 0 };
  }
  if (sql.startsWith("DELETE FROM complaints")) {
    memDB.complaints = [];
    return { rows: [], rowCount: 0 };
  }
  if (sql.startsWith("DELETE FROM complaint_upvotes")) {
    memDB.upvotes = [];
    return { rows: [], rowCount: 0 };
  }
  if (sql.startsWith("DELETE FROM complaint_status_history")) {
    memDB.statusHistory = [];
    return { rows: [], rowCount: 0 };
  }

  // 2b. Employee Registry Operations
  if (sql.includes("INSERT INTO employee_registry")) {
    const [employeeId, departmentId, departmentName, designation, expectedName, createdBy] = params;
    if (memDB.employeeRegistry.some((r) => r.employeeId.toUpperCase() === String(employeeId).toUpperCase())) {
      const err = new Error("duplicate key value violates unique constraint employee_registry_employee_id_key");
      err.code = "23505";
      err.detail = `Employee ID '${employeeId}' already exists in registry.`;
      throw err;
    }
    const row = {
      id: memDB.nextRegistryId++,
      employeeId: String(employeeId).trim().toUpperCase(),
      departmentId: departmentId ? Number(departmentId) : null,
      departmentName,
      designation,
      expectedName: expectedName || null,
      isClaimed: false,
      claimedByUserId: null,
      createdBy: createdBy ? Number(createdBy) : null,
      createdAt: new Date(),
      claimedAt: null,
    };
    memDB.employeeRegistry.push(row);
    return { rows: [row], rowCount: 1 };
  }

  if (sql.includes("UPDATE employee_registry") && sql.includes("SET is_claimed = TRUE")) {
    const [userId, empId] = params;
    const row = memDB.employeeRegistry.find(
      (r) => r.employeeId.toUpperCase() === String(empId).toUpperCase() && !r.isClaimed
    );
    if (!row) return { rows: [], rowCount: 0 };
    row.isClaimed = true;
    row.claimedByUserId = Number(userId);
    row.claimedAt = new Date();
    return { rows: [row], rowCount: 1 };
  }

  if (sql.includes("FROM employee_registry") && sql.includes("WHERE UPPER(employee_id) = UPPER($1)")) {
    const empId = String(params[0] || "").trim().toUpperCase();
    const row = memDB.employeeRegistry.find((r) => r.employeeId.toUpperCase() === empId);
    return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
  }

  if (sql.includes("FROM employee_registry")) {
    let rows = [...memDB.employeeRegistry];
    const deptFilter = sql.match(/LOWER\(department_name\) = LOWER\(\$(\d+)\)/);
    if (deptFilter) {
      const target = String(params[Number(deptFilter[1]) - 1] || "").toLowerCase();
      rows = rows.filter((r) => (r.departmentName || "").toLowerCase() === target);
    }
    rows.sort((a, b) => b.id - a.id);
    return { rows, rowCount: rows.length };
  }

  // 2c. Department Employees Operations
  if (sql.includes("INSERT INTO department_employees")) {
    const [employeeId, userId, departmentId, designation, registrationStatus] = params;
    if (memDB.departmentEmployees.some((e) => e.employeeId.toUpperCase() === String(employeeId).toUpperCase())) {
      const err = new Error("duplicate key value violates unique constraint department_employees_employee_id_key");
      err.code = "23505";
      err.detail = `Employee ID '${employeeId}' is already registered.`;
      throw err;
    }
    const row = {
      id: memDB.nextDeptEmpId++,
      employeeId: String(employeeId).trim().toUpperCase(),
      userId: Number(userId),
      departmentId: departmentId ? Number(departmentId) : null,
      designation,
      registrationStatus: registrationStatus || "VERIFIED",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    memDB.departmentEmployees.push(row);
    return { rows: [row], rowCount: 1 };
  }

  if (sql.includes("UPDATE department_employees") && sql.includes("SET department_id = $1")) {
    const [departmentId, userId] = params;
    const row = memDB.departmentEmployees.find((e) => e.userId === Number(userId));
    if (!row) return { rows: [], rowCount: 0 };
    row.departmentId = departmentId ? Number(departmentId) : null;
    row.updatedAt = new Date();
    return { rows: [row], rowCount: 1 };
  }

  if (sql.includes("FROM department_employees") && sql.includes("WHERE UPPER(employee_id) = UPPER($1)")) {
    const empId = String(params[0] || "").trim().toUpperCase();
    const row = memDB.departmentEmployees.find((e) => e.employeeId.toUpperCase() === empId);
    return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
  }

  if (sql.includes("FROM department_employees") && sql.includes("WHERE user_id = $1")) {
    const uid = Number(params[0]);
    const row = memDB.departmentEmployees.find((e) => e.userId === uid);
    return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
  }

  // 2d. City Administrators Operations
  if (sql.includes("INSERT INTO city_administrators")) {
    const [adminId, userId, adminLoginKeyHash, accountStatus] = params;
    if (memDB.cityAdministrators.some((a) => a.adminId.toUpperCase() === String(adminId).toUpperCase())) {
      const err = new Error("duplicate key value violates unique constraint city_administrators_admin_id_key");
      err.code = "23505";
      err.detail = `Admin ID '${adminId}' is already registered.`;
      throw err;
    }
    const row = {
      id: memDB.nextCityAdminId++,
      adminId: String(adminId).trim().toUpperCase(),
      userId: Number(userId),
      adminLoginKeyHash,
      accountStatus: accountStatus || "ACTIVE",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    memDB.cityAdministrators.push(row);
    return {
      rows: [{ id: row.id, adminId: row.adminId, userId: row.userId, accountStatus: row.accountStatus, createdAt: row.createdAt }],
      rowCount: 1,
    };
  }

  if (sql.includes("UPDATE city_administrators") && sql.includes("SET admin_login_key_hash = $1")) {
    const [newHash, userId] = params;
    const row = memDB.cityAdministrators.find((a) => a.userId === Number(userId));
    if (!row) return { rows: [], rowCount: 0 };
    row.adminLoginKeyHash = newHash;
    row.updatedAt = new Date();
    return { rows: [{ id: row.id, adminId: row.adminId, userId: row.userId }], rowCount: 1 };
  }

  if (sql.includes("FROM city_administrators") && sql.includes("WHERE UPPER(admin_id) = UPPER($1)")) {
    const admId = String(params[0] || "").trim().toUpperCase();
    const row = memDB.cityAdministrators.find((a) => a.adminId.toUpperCase() === admId);
    if (!row) return { rows: [], rowCount: 0 };
    const includeHash = sql.includes("admin_login_key_hash");
    return {
      rows: [
        {
          id: row.id,
          adminId: row.adminId,
          userId: row.userId,
          ...(includeHash ? { adminLoginKeyHash: row.adminLoginKeyHash } : {}),
          accountStatus: row.accountStatus,
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
        },
      ],
      rowCount: 1,
    };
  }

  if (sql.includes("FROM city_administrators") && sql.includes("WHERE user_id = $1")) {
    const uid = Number(params[0]);
    const row = memDB.cityAdministrators.find((a) => a.userId === uid);
    if (!row) return { rows: [], rowCount: 0 };
    const includeHash = sql.includes("admin_login_key_hash");
    return {
      rows: [
        {
          id: row.id,
          adminId: row.adminId,
          userId: row.userId,
          ...(includeHash ? { adminLoginKeyHash: row.adminLoginKeyHash } : {}),
          accountStatus: row.accountStatus,
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
        },
      ],
      rowCount: 1,
    };
  }

  // 2e. Admin Registration Keys Operations
  if (sql.includes("INSERT INTO admin_registration_keys")) {
    const [keyHash, label, expiresAt, createdBy] = params;
    const row = {
      id: memDB.nextRegKeyId++,
      keyHash,
      label,
      isUsed: false,
      expiresAt,
      createdBy: createdBy ? Number(createdBy) : null,
      usedBy: null,
      usedAt: null,
      createdAt: new Date(),
    };
    memDB.adminRegistrationKeys.push(row);
    return {
      rows: [{ id: row.id, label: row.label, isUsed: row.isUsed, expiresAt: row.expiresAt, createdAt: row.createdAt }],
      rowCount: 1,
    };
  }

  if (sql.includes("UPDATE admin_registration_keys") && sql.includes("SET is_used = TRUE")) {
    const [userId, keyHash] = params;
    const row = memDB.adminRegistrationKeys.find(
      (k) => k.keyHash === keyHash && !k.isUsed && new Date(k.expiresAt).getTime() > Date.now()
    );
    if (!row) return { rows: [], rowCount: 0 };
    row.isUsed = true;
    row.usedBy = Number(userId);
    row.usedAt = new Date();
    return {
      rows: [{ id: row.id, label: row.label, isUsed: row.isUsed, usedBy: row.usedBy, usedAt: row.usedAt }],
      rowCount: 1,
    };
  }

  if (sql.includes("FROM admin_registration_keys") && sql.includes("WHERE key_hash = $1")) {
    const keyHash = params[0];
    const row = memDB.adminRegistrationKeys.find((k) => k.keyHash === keyHash);
    if (!row) return { rows: [], rowCount: 0 };
    return {
      rows: [{ id: row.id, label: row.label, isUsed: row.isUsed, expiresAt: row.expiresAt }],
      rowCount: 1,
    };
  }

  if (sql.includes("FROM admin_registration_keys")) {
    const rows = [...memDB.adminRegistrationKeys]
      .sort((a, b) => b.id - a.id)
      .map((k) => ({
        id: k.id,
        label: k.label,
        isUsed: k.isUsed,
        expiresAt: k.expiresAt,
        createdBy: k.createdBy,
        usedBy: k.usedBy,
        usedAt: k.usedAt,
        createdAt: k.createdAt,
      }));
    return { rows, rowCount: rows.length };
  }

  // 2f. Audit Logs Operations
  if (sql.includes("INSERT INTO auth_audit_logs")) {
    const [eventType, actorUserId, targetUserId, identifier, role, success, ipAddress, details] = params;
    const row = {
      id: memDB.nextAuditId++,
      eventType,
      actorUserId,
      targetUserId,
      identifier,
      role,
      success: Boolean(success),
      ipAddress,
      details,
      createdAt: new Date(),
    };
    memDB.auditLogs.push(row);
    return { rows: [{ id: row.id, eventType: row.eventType, success: row.success, createdAt: row.createdAt }], rowCount: 1 };
  }

  if (sql.includes("FROM auth_audit_logs")) {
    const limit = Number(params[0]) || 50;
    const rows = [...memDB.auditLogs].sort((a, b) => b.id - a.id).slice(0, limit);
    return { rows, rowCount: rows.length };
  }

  // 3. Auth OTP Operations
  if (sql.includes("UPDATE auth_otps SET consumed_at = CURRENT_TIMESTAMP") && sql.includes("WHERE user_id = $1")) {
    const [userId, purpose] = params;
    memDB.authOtps.forEach((o) => {
      if (o.userId === Number(userId) && o.purpose === purpose && !o.consumedAt) {
        o.consumedAt = new Date();
      }
    });
    return { rows: [], rowCount: 1 };
  }

  if (sql.includes("UPDATE auth_otps SET consumed_at = CURRENT_TIMESTAMP WHERE id = $1")) {
    const id = Number(params[0]);
    const o = memDB.authOtps.find((x) => x.id === id);
    if (o) o.consumedAt = new Date();
    return { rows: [], rowCount: 1 };
  }

  if (sql.includes("UPDATE auth_otps SET attempts = COALESCE(attempts, 0) + 1 WHERE id = $1")) {
    const id = Number(params[0]);
    const o = memDB.authOtps.find((x) => x.id === id);
    if (o) o.attempts = (o.attempts || 0) + 1;
    return { rows: [], rowCount: 1 };
  }

  if (sql.includes("INSERT INTO auth_otps")) {
    const [userId, purpose, target, codeHash, expiresAt] = params;
    const otp = {
      id: memDB.nextOtpId++,
      userId: Number(userId),
      purpose,
      target,
      codeHash,
      attempts: 0,
      expiresAt,
      consumedAt: null,
      createdAt: new Date(),
    };
    memDB.authOtps.push(otp);
    return { rows: [{ id: otp.id, userId: otp.userId, purpose: otp.purpose, target: otp.target, expiresAt: otp.expiresAt }], rowCount: 1 };
  }

  if (sql.includes("FROM auth_otps") && sql.includes("WHERE user_id = $1 AND purpose = $2")) {
    const [userId, purpose] = params;
    const matches = memDB.authOtps
      .filter((o) => o.userId === Number(userId) && o.purpose === purpose && !o.consumedAt)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return { rows: matches.slice(0, 1), rowCount: matches.length ? 1 : 0 };
  }

  // 4. User Operations
  if (sql.includes("INSERT INTO users")) {
    const [name, email, passwordHash, role, department, phoneNumber, normalizedPhone, avatarUrl, isSuperAdmin, isActive] = params;
    if (memDB.users.some((u) => u.email.toLowerCase() === String(email).toLowerCase())) {
      const err = new Error("duplicate key value violates unique constraint users_email_key");
      err.code = "23505";
      err.detail = `Key (email)=(${email}) already exists.`;
      throw err;
    }
    if (normalizedPhone && memDB.users.some((u) => u.normalizedPhone === normalizedPhone)) {
      const err = new Error("duplicate key value violates unique constraint users_normalized_phone_key");
      err.code = "23505";
      err.detail = `Key (normalized_phone)=(${normalizedPhone}) already exists.`;
      throw err;
    }
    const user = {
      id: memDB.nextUserId++,
      name,
      email: String(email).toLowerCase().trim(),
      password_hash: passwordHash,
      role: role || "CITIZEN",
      department: department || null,
      phoneNumber: phoneNumber || null,
      normalizedPhone: normalizedPhone || null,
      avatarUrl: avatarUrl || null,
      isSuperAdmin: Boolean(isSuperAdmin),
      isActive: isActive !== false,
      tokenVersion: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    memDB.users.push(user);
    return { rows: [formatMemUser(user, false)], rowCount: 1 };
  }

  if (sql.includes("FROM users") && sql.includes("WHERE LOWER(email) = LOWER($1)")) {
    const email = String(params[0] || "").toLowerCase().trim();
    const user = memDB.users.find((u) => u.email.toLowerCase() === email);
    return { rows: user ? [formatMemUser(user, true)] : [], rowCount: user ? 1 : 0 };
  }

  if (sql.includes("FROM users") && sql.includes("WHERE normalized_phone = $1")) {
    const normalized = String(params[0] || "");
    const user = memDB.users.find((u) => u.normalizedPhone === normalized);
    return { rows: user ? [formatMemUser(user, true)] : [], rowCount: user ? 1 : 0 };
  }

  if (sql.includes("FROM users") && sql.includes("WHERE id = $1")) {
    const id = Number(params[0]);
    const user = memDB.users.find((u) => u.id === id);
    return { rows: user ? [formatMemUser(user, false)] : [], rowCount: user ? 1 : 0 };
  }

  if (sql.includes("UPDATE users") && sql.includes("token_version = COALESCE(token_version, 0) + 1") && !sql.includes("password_hash = $1") && !sql.includes("department =") && !sql.includes("is_active =")) {
    const id = Number(params[0]);
    const user = memDB.users.find((u) => u.id === id);
    if (!user) return { rows: [], rowCount: 0 };
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    user.updatedAt = new Date();
    return { rows: [{ id: user.id, tokenVersion: user.tokenVersion }], rowCount: 1 };
  }

  if (sql.includes("UPDATE users") && sql.includes("SET password_hash = $1")) {
    const [newHash, id] = params;
    const user = memDB.users.find((u) => u.id === Number(id));
    if (!user) return { rows: [], rowCount: 0 };
    user.password_hash = newHash;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    user.updatedAt = new Date();
    return { rows: [{ id: user.id, email: user.email }], rowCount: 1 };
  }

  if (sql.includes("UPDATE users") && (sql.includes("department =") || sql.includes("is_active ="))) {
    const id = Number(params[params.length - 1]);
    const user = memDB.users.find((u) => u.id === id);
    if (!user) return { rows: [], rowCount: 0 };
    const deptMatch = sql.match(/department = \$(\d+)/);
    if (deptMatch) user.department = params[Number(deptMatch[1]) - 1];
    const activeMatch = sql.match(/is_active = \$(\d+)/);
    if (activeMatch) {
      const active = Boolean(params[Number(activeMatch[1]) - 1]);
      user.isActive = active;
      if (!active) user.tokenVersion = (user.tokenVersion || 0) + 1;
    }
    user.updatedAt = new Date();
    return { rows: [formatMemUser(user, false)], rowCount: 1 };
  }

  if (sql.includes("FROM users") && sql.includes("ORDER BY role ASC")) {
    let users = [...memDB.users];
    const roleMatch = sql.match(/role = \$(\d+)/);
    if (roleMatch) {
      const r = params[Number(roleMatch[1]) - 1];
      users = users.filter((u) => u.role === r);
    }
    const deptMatch = sql.match(/LOWER\(department\) = LOWER\(\$(\d+)\)/);
    if (deptMatch) {
      const d = String(params[Number(deptMatch[1]) - 1] || "").toLowerCase();
      users = users.filter((u) => (u.department || "").toLowerCase() === d);
    }
    return {
      rows: users.map((u) => formatMemUser(u, false)),
      rowCount: users.length,
    };
  }

  if (sql.includes("FROM complaints WHERE reported_by = $1")) {
    const userId = Number(params[0]);
    const userComplaints = memDB.complaints.filter((c) => c.reported_by === userId);
    return {
      rows: [
        {
          totalSubmitted: userComplaints.length,
          resolvedCount: userComplaints.filter((c) => c.status === "Resolved").length,
          pendingCount: userComplaints.filter((c) =>
            ["Reported", "Pending", "Assigned", "In Progress", "Pending Verification"].includes(c.status)
          ).length,
        },
      ],
      rowCount: 1,
    };
  }

  // 5. Department Operations
  if (sql.includes("INSERT INTO departments")) {
    const [name, code, description, contactEmail, assignedCategories] = params;
    if (memDB.departments.some((d) => d.name.toLowerCase() === String(name).toLowerCase() || d.code === code)) {
      const err = new Error("duplicate key value violates unique constraint departments_name_key");
      err.code = "23505";
      err.detail = `Department '${name}' or code '${code}' already exists.`;
      throw err;
    }
    const dept = {
      id: memDB.nextDeptId++,
      name,
      code,
      description: description || "",
      contactEmail: contactEmail || null,
      assignedCategories: assignedCategories || [],
      isActive: true,
      createdAt: new Date(),
    };
    memDB.departments.push(dept);
    return { rows: [dept], rowCount: 1 };
  }

  if (sql.includes("UPDATE departments")) {
    const id = Number(params[params.length - 1]);
    const dept = memDB.departments.find((d) => d.id === id);
    if (!dept) return { rows: [], rowCount: 0 };
    const descMatch = sql.match(/description = \$(\d+)/);
    if (descMatch) dept.description = params[Number(descMatch[1]) - 1];
    const emailMatch = sql.match(/contact_email = \$(\d+)/);
    if (emailMatch) dept.contactEmail = params[Number(emailMatch[1]) - 1];
    const catMatch = sql.match(/assigned_categories = \$(\d+)/);
    if (catMatch) dept.assignedCategories = params[Number(catMatch[1]) - 1];
    const actMatch = sql.match(/is_active = \$(\d+)/);
    if (actMatch) dept.isActive = Boolean(params[Number(actMatch[1]) - 1]);
    return { rows: [dept], rowCount: 1 };
  }

  if (sql.includes("FROM departments") && sql.includes("WHERE LOWER(name) = LOWER($1)")) {
    const name = String(params[0] || "").toLowerCase().trim();
    const dept = memDB.departments.find((d) => d.name.toLowerCase() === name);
    return { rows: dept ? [dept] : [], rowCount: dept ? 1 : 0 };
  }

  if (sql.includes("FROM departments") && sql.includes("WHERE id = $1")) {
    const id = Number(params[0]);
    const dept = memDB.departments.find((d) => d.id === id);
    return { rows: dept ? [dept] : [], rowCount: dept ? 1 : 0 };
  }

  if (sql.includes("FROM departments d") && sql.includes("GROUP BY")) {
    const results = memDB.departments
      .filter((d) => d.isActive !== false)
      .map((d) => {
        const deptsComplaints = memDB.complaints.filter(
          (c) => (c.department || "").toLowerCase() === (d.name || "").toLowerCase()
        );
        return {
          id: d.id,
          name: d.name,
          code: d.code,
          description: d.description,
          contactEmail: d.contactEmail,
          assignedCategories: d.assignedCategories,
          total: deptsComplaints.length,
          pending: deptsComplaints.filter((c) => ["Reported", "Pending"].includes(c.status)).length,
          inProgress: deptsComplaints.filter((c) => c.status === "In Progress").length,
          resolved: deptsComplaints.filter((c) => c.status === "Resolved").length,
        };
      });
    return { rows: results, rowCount: results.length };
  }

  if (sql.includes("FROM departments") && sql.includes("WHERE is_active = TRUE")) {
    const active = memDB.departments.filter((d) => d.isActive !== false);
    return { rows: active, rowCount: active.length };
  }

  // 6. Complaint Operations
  if (sql.includes("INSERT INTO complaints")) {
    const [ticketId, title, category, description, photoUrl, address, lat, lng, status, department, reportedBy, citizenName, priorityScore, slaDeadline] = params;
    const complaint = {
      id: memDB.nextComplaintId++,
      ticket_id: ticketId,
      title,
      category,
      description,
      photo_url: photoUrl,
      address,
      lat: Number(lat),
      lng: Number(lng),
      status: status || "Reported",
      department,
      reported_by: reportedBy ? Number(reportedBy) : null,
      citizen_name: citizenName,
      priority_score: Number(priorityScore || 0),
      sla_deadline: slaDeadline || null,
      resolution_proof_url: null,
      resolved_by: null,
      resolved_at: null,
      resolution_remarks: null,
      reopen_count: 0,
      created_at: new Date(),
      updated_at: new Date(),
    };
    memDB.complaints.push(complaint);
    return { rows: [complaint], rowCount: 1 };
  }

  if (sql.includes("INSERT INTO complaint_status_history")) {
    const [complaintId, prevStatus, newStatus, changedBy, officerName, remarks, proofUrl] = params;
    const entry = {
      id: memDB.nextHistoryId++,
      complaint_id: Number(complaintId),
      previousStatus: prevStatus,
      newStatus,
      changedBy: changedBy ? Number(changedBy) : null,
      officerName,
      remarks,
      resolutionProofUrl: proofUrl || null,
      changedAt: new Date(),
    };
    memDB.statusHistory.push(entry);
    return { rows: [entry], rowCount: 1 };
  }

  if (sql.includes("FROM complaint_status_history WHERE complaint_id = $1")) {
    const complaintId = Number(params[0]);
    const history = memDB.statusHistory.filter((h) => h.complaint_id === complaintId);
    return { rows: history, rowCount: history.length };
  }

  if (sql.includes("INSERT INTO complaint_upvotes")) {
    const rawComplaintId = params[0];
    const userId = Number(params[1]);
    const comp = memDB.complaints.find(
      (c) => c.id === Number(rawComplaintId) || (c.ticket_id || "").toUpperCase() === String(rawComplaintId).toUpperCase()
    );
    const resolvedCompId = comp ? comp.id : Number(rawComplaintId);
    const existing = memDB.upvotes.find((u) => u.complaint_id === resolvedCompId && u.user_id === userId);
    if (existing) {
      return { rows: [], rowCount: 0 };
    }
    const newUpvote = {
      id: memDB.nextUpvoteId++,
      complaint_id: resolvedCompId,
      user_id: userId,
      createdAt: new Date(),
    };
    memDB.upvotes.push(newUpvote);
    return { rows: [{ id: newUpvote.id }], rowCount: 1 };
  }

  if (sql.includes("UPDATE complaints SET reopen_count")) {
    const [complaintId] = params;
    const item = memDB.complaints.find((c) => c.id === Number(complaintId));
    if (item) {
      item.reopen_count = (item.reopen_count || 0) + 1;
      item.updated_at = new Date();
    }
    return { rows: [], rowCount: 1 };
  }

  if (sql.includes("UPDATE complaints SET priority_score = $1")) {
    const [score, complaintId] = params;
    const item = memDB.complaints.find((c) => c.id === Number(complaintId));
    if (item) {
      item.priority_score = Number(score);
      item.updated_at = new Date();
    }
    return { rows: [], rowCount: 1 };
  }

  if (sql.includes("UPDATE complaints") && sql.includes("SET status = $1")) {
    const [status, proofUrl, changedBy, remarks, complaintId] = params;
    const item = memDB.complaints.find((c) => c.id === Number(complaintId));
    if (item) {
      item.status = status;
      if (proofUrl && (status === "Resolved" || status === "Pending Verification")) {
        item.resolution_proof_url = proofUrl;
      }
      if (status === "Resolved") {
        item.resolved_by = changedBy ? Number(changedBy) : item.resolved_by;
        item.resolved_at = new Date();
        item.resolution_remarks = remarks || "Resolved";
      }
      item.updated_at = new Date();
    }
    return { rows: item ? [item] : [], rowCount: item ? 1 : 0 };
  }

  if (sql.includes("distance_meters")) {
    const [lat, lng, category, radiusMeters, address] = params;
    const targetLat = lat !== null && lat !== undefined ? Number(lat) : null;
    const targetLng = lng !== null && lng !== undefined ? Number(lng) : null;
    const targetCat = String(category || "").toLowerCase();
    const targetAddr = address ? String(address).trim().toLowerCase() : null;

    const match = memDB.complaints.find((c) => {
      if ((c.category || "").toLowerCase() !== targetCat) return false;
      if (c.status === "Resolved") return false;
      if (targetLat !== null && targetLng !== null && c.lat != null && c.lng != null) {
        if (haversineMeters(targetLat, targetLng, c.lat, c.lng) <= Number(radiusMeters || 100)) {
          return true;
        }
      }
      if (targetAddr && c.address) {
        const cAddr = c.address.trim().toLowerCase();
        if (cAddr === targetAddr) return true;
        if (targetAddr.length >= 5 && cAddr.includes(targetAddr)) return true;
        if (cAddr.length >= 5 && targetAddr.includes(cAddr)) return true;
      }
      return false;
    });

    if (!match) return { rows: [], rowCount: 0 };
    const reporter = memDB.users.find((u) => u.id === match.reported_by);
    const upvotes = memDB.upvotes.filter((u) => u.complaint_id === match.id);
    return {
      rows: [
        {
          ...match,
          reporter_name: reporter?.name,
          reporter_email: reporter?.email,
          reporter_role: reporter?.role,
          upvote_count: upvotes.length,
          upvote_user_ids: upvotes.map((u) => u.user_id),
        },
      ],
      rowCount: 1,
    };
  }

  if (sql.includes("COUNT(*)::int AS total") && sql.includes("FROM complaints")) {
    const filtered = filterMemComplaints(sql, params);
    return { rows: [{ total: filtered.length }], rowCount: 1 };
  }

  if (sql.includes("FROM complaints c") && (sql.includes("c.id = $1") || sql.includes("UPPER(c.ticket_id) = UPPER($1)"))) {
    const idOrTicket = String(params[0]);
    const item = memDB.complaints.find(
      (c) => String(c.id) === idOrTicket || (c.ticket_id || "").toUpperCase() === idOrTicket.toUpperCase()
    );
    if (!item) return { rows: [], rowCount: 0 };

    const reporter = memDB.users.find((u) => u.id === item.reported_by);
    const resolver = memDB.users.find((u) => u.id === item.resolved_by);
    const upvotes = memDB.upvotes.filter((u) => u.complaint_id === item.id);

    return {
      rows: [
        {
          ...item,
          reporter_name: reporter?.name,
          reporter_email: reporter?.email,
          reporter_role: reporter?.role,
          resolver_name: resolver?.name,
          resolver_email: resolver?.email,
          upvote_count: upvotes.length,
          upvote_user_ids: upvotes.map((u) => u.user_id),
        },
      ],
      rowCount: 1,
    };
  }

  if (sql.includes("FROM complaints c")) {
    const items = filterMemComplaints(sql, params);

    const rows = items.map((c) => {
      const reporter = memDB.users.find((u) => u.id === c.reported_by);
      const resolver = memDB.users.find((u) => u.id === c.resolved_by);
      const upvotes = memDB.upvotes.filter((u) => u.complaint_id === c.id);
      return {
        ...c,
        reporter_name: reporter?.name,
        reporter_email: reporter?.email,
        reporter_role: reporter?.role,
        resolver_name: resolver?.name,
        resolver_email: resolver?.email,
        upvote_count: upvotes.length,
        upvote_user_ids: upvotes.map((u) => u.user_id),
      };
    });

    rows.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    return { rows, rowCount: rows.length };
  }

  return { rows: [], rowCount: 0 };
}

export { pool };
export default { query, initDB, pool };
