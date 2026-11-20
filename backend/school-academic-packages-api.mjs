import { getAppOwnerEntitlement, getSchoolAdministrationContext, updateSchoolLicence } from "./school-store.mjs";
import { SCHOOL_ACADEMIC_PACKAGES, listAcademicGrants, replaceAcademicGrants } from "./school-admin-grants.mjs";

function requireOwner(principal) {
  if (!getAppOwnerEntitlement(principal)) {
    throw Object.assign(new Error("Only the configured Quiks App Owner can manage academic packages."), { statusCode: 403 });
  }
}

export async function schoolAcademicPackagesRequest(principal, payload) {
  requireOwner(principal);
  const schoolId = String(payload.schoolId || "").trim();
  if (!schoolId) throw Object.assign(new Error("A school is required."), { statusCode: 400 });
  const context = await getSchoolAdministrationContext(principal, schoolId);
  let school = context.school;
  let grants;
  if (payload.update) {
    grants = await replaceAcademicGrants({
      school,
      principal,
      packages: payload.packages,
      startsAt: payload.startsAt,
      endsAt: payload.endsAt,
    });
    school = await updateSchoolLicence(principal, schoolId, {
      startAt: new Date(payload.startsAt).getTime(),
      endAt: new Date(payload.endsAt).getTime(),
      status: "active",
    });
  } else {
    grants = await listAcademicGrants(schoolId);
  }
  const visibleCodes = new Set([...SCHOOL_ACADEMIC_PACKAGES.map((entry) => entry.code), "academic.core", "academic.selection"]);
  return {
    packages: SCHOOL_ACADEMIC_PACKAGES,
    grants: grants.filter((grant) => visibleCodes.has(grant.featureCode)),
    school,
  };
}
