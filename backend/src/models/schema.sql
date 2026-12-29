-- ============================================================================
-- Civic Pulse PostgreSQL Relational Database Schema
-- SIH25031 Project Backend: Express + PostgreSQL with Strict 3-Portal RBAC
-- ============================================================================

-- 1. Municipal Departments Table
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

-- 2. Users Table (Citizens, Department Staff, City Administrators)
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'CITIZEN'
        CHECK (role IN ('CITIZEN', 'DEPARTMENT_STAFF', 'CITY_ADMIN')),
    department VARCHAR(100) REFERENCES departments(name) ON DELETE SET NULL,
    phone_number VARCHAR(50),
    normalized_phone VARCHAR(20) UNIQUE,
    avatar_url TEXT,
    is_super_admin BOOLEAN DEFAULT FALSE,
    is_active BOOLEAN DEFAULT TRUE,
    account_status VARCHAR(30) DEFAULT 'ACTIVE' CHECK (account_status IN ('ACTIVE', 'SUSPENDED', 'DEACTIVATED')),
    token_version INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. Pre-Approved Department Employee Registry (Managed by City Administration)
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

-- 4. Registered Department Employees Table
CREATE TABLE IF NOT EXISTS department_employees (
    id SERIAL PRIMARY KEY,
    employee_id VARCHAR(64) UNIQUE NOT NULL,
    user_id INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
    designation VARCHAR(120) NOT NULL,
    registration_status VARCHAR(30) DEFAULT 'VERIFIED' CHECK (registration_status IN ('VERIFIED', 'SUSPENDED', 'REVOKED')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 5. City Administrators Table (Separate Admin ID & Hashed Login Access Key)
CREATE TABLE IF NOT EXISTS city_administrators (
    id SERIAL PRIMARY KEY,
    admin_id VARCHAR(64) UNIQUE NOT NULL,
    user_id INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    admin_login_key_hash VARCHAR(255) NOT NULL,
    account_status VARCHAR(30) DEFAULT 'ACTIVE' CHECK (account_status IN ('ACTIVE', 'SUSPENDED', 'REVOKED')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 6. One-Time Special Admin Registration Keys (Stored ONLY as SHA-256 hash)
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

-- 7. Security & Registration Audit Logs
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

-- 8. OTP & Password Reset Tokens Table (hashed codes, single-use, expiring)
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

-- 9. Civic Complaints Table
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

-- 10. Upvotes Table (Prevents duplicate upvoting per user via UNIQUE constraint)
CREATE TABLE IF NOT EXISTS complaint_upvotes (
    id SERIAL PRIMARY KEY,
    complaint_id INTEGER NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(complaint_id, user_id)
);

-- 11. Complaint Status History Audit Log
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

-- Indexes for high-efficiency querying & reporting
CREATE INDEX IF NOT EXISTS idx_complaints_category ON complaints(category);
CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints(status);
CREATE INDEX IF NOT EXISTS idx_complaints_department ON complaints(department);
CREATE INDEX IF NOT EXISTS idx_complaints_ticket_id ON complaints(ticket_id);
CREATE INDEX IF NOT EXISTS idx_complaints_reported_by ON complaints(reported_by);
CREATE INDEX IF NOT EXISTS idx_complaints_priority ON complaints(priority_score DESC);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_normalized_phone ON users(normalized_phone);
CREATE INDEX IF NOT EXISTS idx_employee_registry_emp_id ON employee_registry(employee_id);
CREATE INDEX IF NOT EXISTS idx_dept_employees_emp_id ON department_employees(employee_id);
CREATE INDEX IF NOT EXISTS idx_city_admins_admin_id ON city_administrators(admin_id);
CREATE INDEX IF NOT EXISTS idx_admin_reg_keys_hash ON admin_registration_keys(key_hash);
CREATE INDEX IF NOT EXISTS idx_audit_logs_event ON auth_audit_logs(event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_auth_otps_user_purpose ON auth_otps(user_id, purpose);
CREATE INDEX IF NOT EXISTS idx_upvotes_complaint ON complaint_upvotes(complaint_id);
