import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("administration-only school configures and promotes registry students even with an expired academic licence", {
  skip: !process.execArgv.includes("--experimental-test-module-mocks") && !process.env.NODE_OPTIONS?.includes("--experimental-test-module-mocks") ? "Enable Node module mocks for this integration test." : false,
}, async (t) => {
  const temp = await mkdtemp(join(tmpdir(), "quiks-progression-admin-"));
  process.env.SCHOOL_STORE_PATH = join(temp, "school.json");
  const schoolId = "school";
  const admin = { principalId: "test:admin", uid: "admin", email: "admin@example.test", emailVerified: true };
  const now = Date.now();
  await writeFile(process.env.SCHOOL_STORE_PATH, JSON.stringify({
    schools: { [schoolId]: { id: schoolId, name: "School", licence: { status: "active", startAt: now - 10000, endAt: now - 1000 } } },
    memberships: { admin: { membershipId: "admin", schoolId, ...admin, role: "school_admin", status: "active" } },
  }));
  let adminActive = true;
  t.mock.module("./school-admin-grants.mjs", { namedExports: {
    getAdministrationLicenceEntitlement: async () => ({ status: adminActive ? "active" : "expired", activeModules: adminActive ? ["operations.foundation"] : [] }),
    getAcademicPackageEntitlements: async () => assert.fail("Progression must not check an academic entitlement."),
    listActiveAcademicPackageCodes: async () => [],
  }});
  const registry = { id: "student", given_name: "First", family_name: "Student", custom_fields: { className: "Grade 1" } };
  const audit = [];
  t.mock.module("./postgres.mjs", { namedExports: { withSchoolTransaction: async (id, callback) => {
    assert.equal(id, schoolId);
    return callback({ query: async (sql, values) => {
      assert.equal(values[0], schoolId);
      if (sql.includes("SELECT id")) return { rows: [structuredClone(registry)] };
      if (sql.includes("UPDATE quiks_school_people")) {
        assert.equal(values[1], registry.id);
        Object.assign(registry.custom_fields, JSON.parse(values[2]));
      } else if (sql.includes("INSERT INTO quiks_audit_events")) audit.push(values);
      else assert.fail(sql);
      return { rows: [] };
    }});
  } }});
  const store = await import("./school-store.mjs");
  const call = (body) => store.schoolGradeProgression(admin, schoolId, body);
  await call({ action: "naming", classNaming: { mode: "grade" } });
  await call({ action: "move", membershipId: "registry:student", expectedGrade: "Grade 1", to: "Grade 2" });
  assert.equal(registry.custom_fields.className, "Grade 2");
  const { candidates } = await call({ action: "get" });
  await call({ action: "schedule", session: "2026/2027", runAt: now + 60_000, students: candidates });
  t.mock.method(Date, "now", () => now + 61_000);
  adminActive = false;
  await store.runDueSchoolGradeProgression();
  assert.equal(registry.custom_fields.className, "Grade 2");
  adminActive = true;
  await store.runDueSchoolGradeProgression();
  await store.runDueSchoolGradeProgression();
  assert.equal(registry.custom_fields.className, "Grade 3");
  assert.equal((await call({ action: "get" })).plan.promoted, 1);
  assert.equal(audit.length, 2);
});
