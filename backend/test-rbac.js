/**
 * test-rbac.js
 *
 * Comprehensive 3-Portal Authentication & RBAC Security Test Suite (SIH25031).
 */

import assert from "assert";
import app from "./src/app.js";
import { initDB } from "./src/config/db.js";
import { PORTAL_MISMATCH_MESSAGE } from "./src/utils/rbac.js";
import { DUPLICATE_EMPLOYEE_ID_MESSAGE } from "./src/controllers/auth.controller.js";

async function req(baseUrl, path, { method = "GET", token = null, body = null } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

async function runTests() {
  await initDB();
  const server = app.listen(0);
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}/api`;

  let passed = 0;
  async function test(name, fn) {
    await fn();
    passed++;
    console.log(`  ✅ ${name}`);
  }

  try {
    console.log("\n🛡️  STARTING 3-PORTAL RBAC & CREDENTIAL SECURITY TESTS\n");

    let citizenToken, staffToken, superAdminToken, stdAdminToken, newAdminToken;

    await test("1. Unauthenticated & forged dev-* tokens rejected (401)", async () => {
      assert.strictEqual((await req(baseUrl, "/complaints")).status, 401);
      assert.strictEqual((await req(baseUrl, "/admin/users")).status, 401);
      assert.strictEqual((await req(baseUrl, "/admin/employee-registry")).status, 401);
      assert.strictEqual((await req(baseUrl, "/complaints", { token: "dev-admin" })).status, 401);
    });

    await test("2. Citizen public registration & privilege escalation defense", async () => {
      const esc = await req(baseUrl, "/auth/citizen/register", {
        method: "POST",
        body: { name: "Bad Actor", email: "bad@civic.org", phoneNumber: "9999900001", password: "password123", confirmPassword: "password123", role: "CITY_ADMIN" },
      });
      assert.strictEqual(esc.status, 403);

      const ok = await req(baseUrl, "/auth/citizen/register", {
        method: "POST",
        body: { name: "Aarav Citizen", email: "aarav@civic.org", phoneNumber: "9811100001", password: "password123", confirmPassword: "password123" },
      });
      assert.strictEqual(ok.status, 201);
      assert.strictEqual(ok.data.data.user.role, "CITIZEN");

      const loginPhone = await req(baseUrl, "/auth/citizen/login", {
        method: "POST",
        body: { identifier: "+91 98111 00001", password: "password123" },
      });
      assert.strictEqual(loginPhone.status, 200);
      citizenToken = loginPhone.data.data.token;
    });

    await test("3. Department registration rejects random ID, wrong department, & duplicate ID", async () => {
      const randomId = await req(baseUrl, "/auth/department/register", {
        method: "POST",
        body: { name: "Fake Emp", employeeId: "FAKE99999", department: "Public Works", designation: "Engineer", phoneNumber: "9822200001", email: "fake@civic.org", password: "password123", confirmPassword: "password123" },
      });
      assert.strictEqual(randomId.status, 403);

      const wrongDept = await req(baseUrl, "/auth/department/register", {
        method: "POST",
        body: { name: "Wrong Dept", employeeId: "PWD2026002", department: "Sanitation", designation: "Junior Engineer", phoneNumber: "9822200002", email: "wrongdept@civic.org", password: "password123", confirmPassword: "password123" },
      });
      assert.strictEqual(wrongDept.status, 403);

      const dup = await req(baseUrl, "/auth/department/register", {
        method: "POST",
        body: { name: "Dup Emp", employeeId: "PWD2026001", department: "Public Works", designation: "Junior Engineer", phoneNumber: "9822200003", email: "dupemp@civic.org", password: "password123", confirmPassword: "password123" },
      });
      assert.strictEqual(dup.status, 409);
      assert.strictEqual(dup.data.message, DUPLICATE_EMPLOYEE_ID_MESSAGE);
    });

    await test("4. Valid pre-approved Employee ID registers, blocks reuse, & logs in by Employee ID", async () => {
      const reg = await req(baseUrl, "/auth/department/register", {
        method: "POST",
        body: {
          name: "Rahul Kumar",
          employeeId: "PWD2026002",
          department: "Public Works",
          designation: "Junior Engineer",
          phoneNumber: "9822200004",
          email: "rahul.pwd@civic.org",
          password: "password123",
          confirmPassword: "password123",
        },
      });
      assert.strictEqual(reg.status, 201);
      assert.strictEqual(reg.data.data.user.role, "DEPARTMENT_STAFF");
      assert.strictEqual(reg.data.data.user.employeeId, "PWD2026002");

      // Re-registering same ID must return exact duplicate message
      const reuse = await req(baseUrl, "/auth/department/register", {
        method: "POST",
        body: {
          name: "Another Person",
          employeeId: "PWD2026002",
          department: "Public Works",
          designation: "Engineer",
          phoneNumber: "9822200005",
          email: "other.pwd@civic.org",
          password: "password123",
          confirmPassword: "password123",
        },
      });
      assert.strictEqual(reuse.status, 409);
      assert.strictEqual(reuse.data.message, DUPLICATE_EMPLOYEE_ID_MESSAGE);

      // Login using Employee ID + Password
      const login = await req(baseUrl, "/auth/department/login", {
        method: "POST",
        body: { employeeId: "pwd2026002", password: "password123" },
      });
      assert.strictEqual(login.status, 200);
      staffToken = login.data.data.token;

      // Cross-department isolation verified
      const ownList = await req(baseUrl, "/complaints", { token: staffToken });
      assert.strictEqual(ownList.status, 200);
      assert.ok(ownList.data.data.every((c) => c.department === "Public Works"));
      assert.strictEqual((await req(baseUrl, "/complaints?department=Sanitation", { token: staffToken })).status, 403);
      assert.strictEqual((await req(baseUrl, "/complaints/COMP-102", { token: staffToken })).status, 403);
    });

    await test("5. City Admin registration requires valid one-time key & consumes it permanently", async () => {
      const badKey = await req(baseUrl, "/auth/admin/verify-key", {
        method: "POST",
        body: { registrationKey: "WRONG-KEY-123" },
      });
      assert.strictEqual(badKey.status, 403);

      const goodCheck = await req(baseUrl, "/auth/admin/verify-key", {
        method: "POST",
        body: { registrationKey: "SIH25031-ADMIN-REG-2026" },
      });
      assert.strictEqual(goodCheck.status, 200);
      assert.strictEqual(goodCheck.data.data.valid, true);

      const reg = await req(baseUrl, "/auth/admin/register", {
        method: "POST",
        body: {
          name: "Deputy Commissioner",
          adminId: "CITYADMIN003",
          email: "dc@city.gov.in",
          phoneNumber: "9833300001",
          password: "password123",
          confirmPassword: "password123",
          registrationKey: "SIH25031-ADMIN-REG-2026",
          adminLoginKey: "SECRETKEY-999",
          confirmAdminLoginKey: "SECRETKEY-999",
        },
      });
      assert.strictEqual(reg.status, 201);
      assert.strictEqual(reg.data.data.user.role, "CITY_ADMIN");
      assert.strictEqual(reg.data.data.user.adminId, "CITYADMIN003");
      assert.strictEqual(reg.data.data.user.isSuperAdmin, false);
      assert.strictEqual(reg.data.data.user.adminLoginKeyHash, undefined);

      // One-time key must now be INVALID for second registration
      const reuseKey = await req(baseUrl, "/auth/admin/register", {
        method: "POST",
        body: {
          name: "Second Try",
          adminId: "CITYADMIN004",
          email: "second@city.gov.in",
          phoneNumber: "9833300002",
          password: "password123",
          confirmPassword: "password123",
          registrationKey: "SIH25031-ADMIN-REG-2026",
          adminLoginKey: "SECRETKEY-888",
          confirmAdminLoginKey: "SECRETKEY-888",
        },
      });
      assert.strictEqual(reuseKey.status, 403);
    });

    await test("6. City Admin login enforces Admin ID + Password + Admin Login Access Key", async () => {
      const wrongKey = await req(baseUrl, "/auth/admin/login", {
        method: "POST",
        body: { adminId: "CITYADMIN003", password: "password123", adminLoginKey: "WRONG-KEY" },
      });
      assert.strictEqual(wrongKey.status, 401);

      const ok = await req(baseUrl, "/auth/admin/login", {
        method: "POST",
        body: { adminId: "CITYADMIN003", password: "password123", adminLoginKey: "SECRETKEY-999" },
      });
      assert.strictEqual(ok.status, 200);
      newAdminToken = ok.data.data.token;
      stdAdminToken = ok.data.data.token;

      const superOk = await req(baseUrl, "/auth/admin/login", {
        method: "POST",
        body: { adminId: "CITYADMIN001", password: "password123", adminLoginKey: "ADMINKEY-2026" },
      });
      assert.strictEqual(superOk.status, 200);
      superAdminToken = superOk.data.data.token;
    });

    await test("7. Admin Login Access Key rotation revokes old sessions & invalidates old key", async () => {
      const rot = await req(baseUrl, "/auth/admin/rotate-login-key", {
        method: "POST",
        token: newAdminToken,
        body: {
          currentPassword: "password123",
          currentAdminLoginKey: "SECRETKEY-999",
          newAdminLoginKey: "ROTATEDKEY-2027",
          confirmNewAdminLoginKey: "ROTATEDKEY-2027",
        },
      });
      assert.strictEqual(rot.status, 200);
      const freshToken = rot.data.data.token;

      // Old session revoked
      assert.strictEqual((await req(baseUrl, "/auth/me", { token: newAdminToken })).status, 401);
      // Fresh token valid
      assert.strictEqual((await req(baseUrl, "/auth/me", { token: freshToken })).status, 200);
      // Old login key fails
      assert.strictEqual(
        (await req(baseUrl, "/auth/admin/login", {
          method: "POST",
          body: { adminId: "CITYADMIN003", password: "password123", adminLoginKey: "SECRETKEY-999" },
        })).status,
        401
      );
      // New login key works
      assert.strictEqual(
        (await req(baseUrl, "/auth/admin/login", {
          method: "POST",
          body: { adminId: "CITYADMIN003", password: "password123", adminLoginKey: "ROTATEDKEY-2027" },
        })).status,
        200
      );
      stdAdminToken = freshToken;
    });

    await test("8. Cross-portal login rejection returns exact 403 message", async () => {
      const r = await req(baseUrl, "/auth/citizen/login", {
        method: "POST",
        body: { identifier: "department@civicpulse.org", password: "password123" },
      });
      assert.strictEqual(r.status, 403);
      assert.strictEqual(r.data.message, PORTAL_MISMATCH_MESSAGE);
    });

    await test("9. Super Admin generates new one-time key; Standard Admin blocked (403)", async () => {
      assert.strictEqual(
        (await req(baseUrl, "/admin/registration-keys", { method: "POST", token: stdAdminToken, body: { label: "Nope" } })).status,
        403
      );

      const gen = await req(baseUrl, "/admin/registration-keys", {
        method: "POST",
        token: superAdminToken,
        body: { label: "Zone 2 Admin", expiresInDays: 5 },
      });
      assert.strictEqual(gen.status, 201);
      assert.ok(gen.data.data.oneTimeKey);

      const list = await req(baseUrl, "/admin/registration-keys", { token: superAdminToken });
      assert.strictEqual(list.status, 200);
      assert.ok(list.data.data.every((k) => k.keyHash === undefined && k.oneTimeKey === undefined));
    });

    await test("10. City Admin adds to Employee Registry & views Audit Logs", async () => {
      const add = await req(baseUrl, "/admin/employee-registry", {
        method: "POST",
        token: stdAdminToken,
        body: { employeeId: "PWD2026099", department: "Public Works", designation: "Site Supervisor" },
      });
      assert.strictEqual(add.status, 201);

      const logs = await req(baseUrl, "/admin/audit-logs", { token: stdAdminToken });
      assert.strictEqual(logs.status, 200);
      assert.ok(logs.data.data.some((l) => l.eventType === "EMPLOYEE_REGISTER_SUCCESS"));
      assert.ok(logs.data.data.some((l) => l.eventType === "ADMIN_REGISTER_SUCCESS"));
      assert.ok(logs.data.data.some((l) => l.eventType === "ADMIN_LOGIN_KEY_ROTATED"));
    });

    await test("11. Role boundaries block Citizen & Staff from Admin endpoints (403)", async () => {
      assert.strictEqual((await req(baseUrl, "/admin/employee-registry", { token: citizenToken })).status, 403);
      assert.strictEqual((await req(baseUrl, "/admin/audit-logs", { token: staffToken })).status, 403);
    });

    await test("12. Login rate limiter enforces 429 Too Many Requests", async () => {
      let hit429 = false;
      for (let i = 0; i < 16; i++) {
        const res = await req(baseUrl, "/auth/department/login", {
          method: "POST",
          body: { employeeId: "RATECHECK999", password: "wrong" },
        });
        if (res.status === 429) {
          hit429 = true;
          break;
        }
      }
      assert.strictEqual(hit429, true);
    });

    console.log(`\n🎉 ALL ${passed} THREE-PORTAL RBAC SECURITY TESTS PASSED!\n`);
  } finally {
    server.close();
  }
}

runTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("❌ Test Failed:", err);
    process.exit(1);
  });
