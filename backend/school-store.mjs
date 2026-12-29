import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { getAcademicPackageEntitlements, getAdministrationLicenceEntitlement, listActiveAcademicPackageCodes } from "./school-admin-grants.mjs";
import { sendOperationalAlert } from "./school-email.mjs";
import { applyScheduledProgression, changeSchoolGrade, currentGrade, progressionCandidates, progressionError } from "./school-progression.mjs";
import { withSchoolTransaction } from "./postgres.mjs";

const currentDirectory = dirname(fileURLToPath(import.meta.url));
const configuredStorePath = String(process.env.SCHOOL_STORE_PATH ?? "").trim();
const storePath = configuredStorePath
  ? isAbsolute(configuredStorePath)
    ? configuredStorePath
    : resolve(currentDirectory, configuredStorePath)
  : join(currentDirectory, "data", "school-store.json");
const dataDirectory = dirname(storePath);
const temporaryStorePath = `${storePath}.tmp`;
const backupStorePath = `${storePath}.backup`;
const temporaryBackupStorePath = `${backupStorePath}.tmp`;

const defaultStore = {
  schools: {},
  individualLicences: {},
  accountRegistrations: {},
  memberships: {},
  invitations: {},
  auditEvents: {},
  pendingSchoolPurchases: {},
  schoolBillingPurchases: {},
  schoolBillingWebhookEvents: {},
};

const defaultProfileFields = [
  { id: "fullName", label: "Full name", type: "text", enabled: true, required: true, roles: ["teacher", "student"], system: true },
  { id: "admissionNumber", label: "Admission or staff number", type: "text", enabled: true, required: true, roles: ["teacher", "student"], system: true },
  { id: "email", label: "Email address", type: "email", enabled: true, required: true, roles: ["teacher", "student"], system: true },
  { id: "phone", label: "Phone number", type: "phone", enabled: false, required: false, roles: ["teacher", "student"], system: true },
  { id: "dateOfBirth", label: "Date of birth", type: "date", enabled: false, required: false, roles: ["student"], system: true },
  { id: "gender", label: "Gender", type: "select", enabled: false, required: false, options: ["Female", "Male", "Prefer not to say"], roles: ["student"], system: true },
  { id: "grade", label: "Grade or year", type: "text", enabled: true, required: true, roles: ["student"], system: true },
  { id: "classArm", label: "Class arm", type: "text", enabled: false, required: false, roles: ["student"], system: true },
  { id: "department", label: "Department", type: "text", enabled: false, required: false, roles: ["teacher", "student"], system: true },
  { id: "parentName", label: "Parent or guardian name", type: "text", enabled: false, required: false, roles: ["student"], system: true },
  { id: "parentPhone", label: "Parent or guardian phone", type: "phone", enabled: false, required: false, roles: ["student"], system: true },
  { id: "parentEmail", label: "Parent or guardian email", type: "email", enabled: false, required: false, roles: ["student"], system: true },
];

const defaultFeatures = {
  ai: true,
  classroom: true,
  cbt: true,
  lessonNotes: true,
  reports: true,
  integrations: false,
};

const CLASS_NAMING_PRESETS = Object.freeze({
  grade: { label: "Grade", names: Array.from({ length: 12 }, (_, index) => `Grade ${index + 1}`) },
  primary_secondary: {
    label: "Primary / Secondary",
    names: ["Nursery 1", "Nursery 2", ...Array.from({ length: 6 }, (_, index) => `Primary ${index + 1}`), ...Array.from({ length: 3 }, (_, index) => `JSS ${index + 1}`), ...Array.from({ length: 3 }, (_, index) => `SS ${index + 1}`)],
  },
  year: { label: "Year", names: Array.from({ length: 13 }, (_, index) => `Year ${index + 1}`) },
  class: { label: "Class", names: Array.from({ length: 12 }, (_, index) => `Class ${index + 1}`) },
});

function normalizeClassNaming(value) {
  const mode = String(value?.mode ?? "unconfigured");
  if (CLASS_NAMING_PRESETS[mode]) return { mode, ...CLASS_NAMING_PRESETS[mode] };
  if (mode === "custom") {
    const names = [...new Set((Array.isArray(value?.names) ? value.names : []).map((name) => String(name).trim()).filter(Boolean))].slice(0, 100);
    if (!names.length) throw Object.assign(new Error("Add at least one custom class name."), { statusCode: 400 });
    return { mode: "custom", label: String(value?.label ?? "Class").trim().slice(0, 40) || "Class", names };
  }
  return { mode: "unconfigured", label: "Class", names: [] };
}

const SCHOOL_PRICE_CATALOGUE = Object.freeze({
  pri_01m22sf7c2yapaxmrsqvcc4q26: { packageId: "per-learner", packageName: "Per Learner Access", period: "term" },
  pri_01m23awdptxksm2xxwkv1pcy6y: { packageId: "per-learner", packageName: "Per Learner Access", period: "session" },
  pri_01m22zx25r919nw4xgcnshxpet: { packageId: "starter", packageName: "Essential School", period: "term", learnerRange: [10, 100] },
  pri_01m2309pdzp0kf8s4ccrcemt6d: { packageId: "starter", packageName: "Essential School", period: "session", learnerRange: [10, 100] },
  pri_01m231caaj1z0fn97rppasvmfm: { packageId: "growth", packageName: "Growth School", period: "term", learnerRange: [101, 200] },
  pri_01m231pt3qdw4gr25jzwv8taev: { packageId: "growth", packageName: "Growth School", period: "session", learnerRange: [101, 200] },
  pri_01m231zmgwx166gnx1dtnnqxrs: { packageId: "complete", packageName: "Comprehensive School", period: "term", learnerRange: [201, 500] },
  pri_01m232j0rbgyfdvf4gvz1sheb8: { packageId: "complete", packageName: "Comprehensive School", period: "session", learnerRange: [201, 500] },
  pri_01m232tp79qtbh6w4p9y8v1d0h: { packageId: "enterprise", packageName: "Enterprise Network", period: "term" },
  pri_01m2335zfhpsxgame479sf0tz2: { packageId: "enterprise", packageName: "Enterprise Network", period: "session" },
});

const SCHOOL_PRICE_BY_SELECTION = Object.freeze(
  Object.fromEntries(Object.entries(SCHOOL_PRICE_CATALOGUE).map(([priceId, entry]) => [`${entry.packageId}:${entry.period}`, { ...entry, priceId }]))
);
const TERM_DURATION_MS = 120 * 24 * 60 * 60 * 1000;
const PENDING_PURCHASE_LIFETIME_MS = 24 * 60 * 60 * 1000;

function configuredSchoolPriceCatalogue() {
  const environment = String(process.env.QUIKS_SCHOOL_BILLING_ENVIRONMENT ?? "production").trim().toUpperCase();
  if (environment !== "SANDBOX") return SCHOOL_PRICE_CATALOGUE;
  let overrides;
  try {
    overrides = JSON.parse(String(process.env.QUIKS_SCHOOL_SANDBOX_PRICE_IDS_JSON ?? "{}"));
  } catch {
    throw new Error("QUIKS_SCHOOL_SANDBOX_PRICE_IDS_JSON must be valid JSON.");
  }
  const catalogue = {};
  for (const [selection, productionEntry] of Object.entries(SCHOOL_PRICE_BY_SELECTION)) {
    const priceId = String(overrides?.[selection] ?? "").trim();
    if (/^pri_[a-z0-9]+$/i.test(priceId)) catalogue[priceId] = { ...productionEntry, priceId: undefined };
  }
  return catalogue;
}

function configuredSchoolPriceBySelection() {
  return Object.fromEntries(
    Object.entries(configuredSchoolPriceCatalogue()).map(([priceId, entry]) => [`${entry.packageId}:${entry.period}`, { ...entry, priceId }])
  );
}

let storeCache = null;
let writeQueue = Promise.resolve();

function persistentMountDetected() {
  if (process.platform !== "linux" || !storePath.startsWith("/var/data/")) return null;
  try {
    return readFileSync("/proc/self/mountinfo", "utf8")
      .split("\n")
      .some((line) => line.split(" ")[4] === "/var/data");
  } catch {
    return null;
  }
}

function cloneValue(value) {
  return JSON.parse(JSON.stringify(value));
}

function normalizeStore(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("The school store does not contain a valid data object.");
  }
  return {
    schools: value.schools && typeof value.schools === "object" ? value.schools : {},
    individualLicences: value.individualLicences && typeof value.individualLicences === "object" ? value.individualLicences : {},
    accountRegistrations: value.accountRegistrations && typeof value.accountRegistrations === "object" ? value.accountRegistrations : {},
    memberships: value.memberships && typeof value.memberships === "object" ? value.memberships : {},
    invitations: value.invitations && typeof value.invitations === "object" ? value.invitations : {},
    auditEvents: value.auditEvents && typeof value.auditEvents === "object" ? value.auditEvents : {},
    pendingSchoolPurchases:
      value.pendingSchoolPurchases && typeof value.pendingSchoolPurchases === "object" ? value.pendingSchoolPurchases : {},
    schoolBillingPurchases:
      value.schoolBillingPurchases && typeof value.schoolBillingPurchases === "object" ? value.schoolBillingPurchases : {},
    schoolBillingWebhookEvents:
      value.schoolBillingWebhookEvents && typeof value.schoolBillingWebhookEvents === "object" ? value.schoolBillingWebhookEvents : {},
  };
}

async function readStoreSnapshot(path) {
  return normalizeStore(JSON.parse(await readFile(path, "utf8")));
}

async function writeStoreSnapshot(store) {
  const serialized = JSON.stringify(store, null, 2);
  await writeFile(temporaryStorePath, serialized, "utf8");
  await rename(temporaryStorePath, storePath);
  await writeFile(temporaryBackupStorePath, serialized, "utf8");
  await rename(temporaryBackupStorePath, backupStorePath);
}

async function ensureStore() {
  await mkdir(dataDirectory, { recursive: true });
  if (storeCache) return storeCache;

  try {
    storeCache = await readStoreSnapshot(storePath);
    return storeCache;
  } catch (primaryError) {
    try {
      storeCache = await readStoreSnapshot(backupStorePath);
      await writeStoreSnapshot(storeCache);
      return storeCache;
    } catch (backupError) {
      const primaryMissing = primaryError?.code === "ENOENT";
      const backupMissing = backupError?.code === "ENOENT";
      if (!primaryMissing || !backupMissing) {
        throw new Error("The school database could not be read safely. The existing files were preserved for recovery.");
      }
    }
  }

  storeCache = cloneValue(defaultStore);
  await writeStoreSnapshot(storeCache);
  return storeCache;
}

async function persistStore(store) {
  writeQueue = writeQueue.catch(() => undefined).then(async () => {
    try {
      await writeStoreSnapshot(store);
    } catch (error) {
      await sendOperationalAlert({
        subject: "School store backup write failed",
        message: `The school store or its local recovery copy could not be written. Error: ${error instanceof Error ? error.message : "Unknown filesystem error"}`,
        idempotencyKey: `quiks-school-store-write-${new Date().toISOString().slice(0, 13)}`,
      });
      throw error;
    }
  });
  await writeQueue;
}

async function mutateStore(mutator) {
  const store = await ensureStore();
  const result = await mutator(store);
  await persistStore(store);
  return cloneValue(result);
}

function ownerValues(name) {
  return new Set(
    String(process.env[name] ?? "")
      .split(",")
      .map((value) => {
        const trimmed = value.trim().replace(/^['"]|['"]$/g, "");
        const friendlyAddress = trimmed.match(/<([^>]+)>/);
        return (friendlyAddress?.[1] ?? trimmed).trim().toLowerCase();
      })
      .filter(Boolean)
  );
}

function isOwner(principal) {
  const ownerPrincipals = ownerValues("QUIKS_OWNER_PRINCIPAL_IDS");
  const ownerUids = ownerValues("QUIKS_OWNER_UIDS");
  const ownerEmails = ownerValues("QUIKS_OWNER_EMAILS");
  return (
    ownerPrincipals.has(principal.principalId.toLowerCase()) ||
    ownerUids.has(principal.uid.toLowerCase()) ||
    (principal.emailVerified && principal.email && ownerEmails.has(principal.email.toLowerCase()))
  );
}

export function getAppOwnerEntitlement(principal) {
  if (!isOwner(principal)) return null;
  return {
    active: true,
    expiresAt: null,
    managementUrl: null,
    source: "app_owner",
    // The automatically-created App Owner profile is excluded from this
    // allowance. Two learner profiles remain available for product testing.
    profileLimit: 2,
  };
}

function requireOwner(principal) {
  if (!isOwner(principal)) {
    throw new Error(
      `Only a configured Quiks owner can perform this action. Signed in as ${principal.email || principal.uid}.`
    );
  }
}

function generateCode(existingCodes, length = 8) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  do {
    code = Array.from({ length }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
  } while (existingCodes.has(code));
  return code;
}

function normalizeAllowedVariants(values) {
  const allowed = new Set(["children", "teens", "uni"]);
  const normalized = Array.isArray(values) ? values.filter((value) => allowed.has(value)) : [];
  return normalized.length > 0 ? [...new Set(normalized)] : ["children", "teens", "uni"];
}

function getEffectiveLicenceStatus(licence) {
  if (licence.status === "suspended" || licence.status === "draft") return licence.status;
  const now = Date.now();
  if (now < licence.startAt) return "draft";
  if (now >= licence.endAt) return "expired";
  return "active";
}

function hashPurchaseStatusToken(token) {
  return createHash("sha256").update(String(token)).digest("hex");
}

function addOneUtcCalendarYear(timestamp) {
  const source = new Date(timestamp);
  const targetYear = source.getUTCFullYear() + 1;
  const month = source.getUTCMonth();
  const lastDay = new Date(Date.UTC(targetYear, month + 1, 0)).getUTCDate();
  return Date.UTC(
    targetYear,
    month,
    Math.min(source.getUTCDate(), lastDay),
    source.getUTCHours(),
    source.getUTCMinutes(),
    source.getUTCSeconds(),
    source.getUTCMilliseconds()
  );
}

function addSchoolLicencePeriod(timestamp, period) {
  return period === "session" ? addOneUtcCalendarYear(timestamp) : timestamp + TERM_DURATION_MS;
}

function validateSchoolPurchaseInput(payload) {
  const schoolName = String(payload.schoolName ?? "").trim().slice(0, 120);
  const administratorName = String(payload.administratorName ?? "").trim().slice(0, 100);
  const administratorEmail = String(payload.administratorEmail ?? "").trim().toLowerCase().slice(0, 160);
  const enrolmentMode = payload.enrolmentMode === "individual_codes" ? "individual_codes" : "shared_code";
  const packageId = String(payload.packageId ?? "").trim();
  const period = payload.period === "session" ? "session" : "term";
  const learnerCount = Number(payload.learnerCount);
  const catalogueEntry = configuredSchoolPriceBySelection()[`${packageId}:${period}`];
  if (!schoolName || !administratorName || !administratorEmail.includes("@") || !catalogueEntry) {
    throw Object.assign(new Error("Provide valid school, administrator and package details."), { statusCode: 400 });
  }
  if (!Number.isInteger(learnerCount) || learnerCount < 1 || learnerCount > 100000) {
    throw Object.assign(new Error("Enter a valid whole-number learner allocation."), { statusCode: 400 });
  }
  if (catalogueEntry.learnerRange) {
    const [minimum, maximum] = catalogueEntry.learnerRange;
    if (learnerCount < minimum || learnerCount > maximum) {
      throw Object.assign(new Error(`${catalogueEntry.packageName} covers ${minimum}–${maximum} learners.`), { statusCode: 400 });
    }
  }
  return { schoolName, administratorName, administratorEmail, enrolmentMode, packageId, period, learnerCount, catalogueEntry };
}

function findRenewalSchool(store, pending) {
  const normalizedName = pending.schoolName.toLowerCase();
  return Object.values(store.schools).find(
    (school) =>
      school.name.toLowerCase() === normalizedName &&
      school.administratorSetup?.email === pending.administratorEmail
  );
}

function buildIndividualLicence(licence) {
  return { ...licence, status: getEffectiveLicenceStatus(licence) };
}

function membershipsForSchool(store, schoolId) {
  return Object.values(store.memberships).filter((membership) => membership.schoolId === schoolId);
}

function buildSchoolSummary(store, school) {
  const memberships = membershipsForSchool(store, school.id);
  const active = memberships.filter((membership) => membership.status === "active");
  const studentCount = active.filter((membership) => membership.role === "student").length;
  const teacherCount = active.filter((membership) => membership.role === "teacher").length;
  const adminCount = active.filter((membership) => membership.role === "school_admin").length;
  const administratorSetup = school.administratorSetup;
  const administratorInvitation = administratorSetup?.invitationCode
    ? store.invitations[administratorSetup.invitationCode]
    : null;
  const administratorActive = administratorSetup?.email
    ? active.some(
        (membership) =>
          membership.role === "school_admin" && membership.email === administratorSetup.email
      )
    : false;
  const curricula = Array.from(new Set(
    (Array.isArray(school.curricula) && school.curricula.length ? school.curricula : school.curriculum ? [school.curriculum] : [])
      .map((curriculum) => String(curriculum ?? "").trim())
      .filter(Boolean)
  ));
  return {
    schoolId: school.id,
    schoolCode: school.schoolCode,
    name: school.name,
    curriculum: curricula.join(" + "),
    curricula,
    status: getEffectiveLicenceStatus(school.licence),
    licence: { ...school.licence, status: getEffectiveLicenceStatus(school.licence) },
    createdAt: school.createdAt,
    studentCount,
    teacherCount,
    adminCount,
    pendingCount: memberships.filter((membership) => membership.status === "pending").length,
    enrolmentMode: school.enrolmentMode ?? (school.enrolmentOpen ? "shared_code" : "individual_codes"),
    classNaming: normalizeClassNaming(school.classNaming),
    archivedAt: school.archivedAt ?? null,
    ...(administratorSetup
      ? {
          administratorSetup: {
            email: administratorSetup.email,
            status: administratorActive
              ? "active"
              : administratorInvitation && administratorInvitation.expiresAt > Date.now()
                ? "invited"
                : "expired",
            ...(administratorInvitation
              ? {
                  invitationCode: administratorInvitation.invitationCode,
                  expiresAt: administratorInvitation.expiresAt,
                }
              : {}),
          },
        }
      : {}),
    seatUsagePercent:
      school.licence.studentSeatLimit > 0
        ? Math.min(100, Math.round((studentCount / school.licence.studentSeatLimit) * 100))
        : 0,
  };
}

function buildMembership(store, membership) {
  const school = store.schools[membership.schoolId];
  return {
    membershipId: membership.membershipId,
    schoolId: membership.schoolId,
    schoolName: school?.name ?? "School",
    schoolCurriculum: String(school?.curriculum ?? ""),
    schoolLicenceStatus: school ? getEffectiveLicenceStatus(school.licence) : "expired",
    schoolLicenceExpiresAt: school?.licence?.endAt ?? null,
    schoolClassNaming: normalizeClassNaming(school?.classNaming),
    role: membership.role,
    status: membership.status,
    email: membership.email,
    displayName: membership.displayName,
    appVariant: membership.appVariant,
    profileData: membership.profileData ?? {},
    createdAt: membership.createdAt,
    joinedAt: membership.joinedAt,
  };
}

function membershipMatchesPrincipal(membership, principal) {
  return membership.principalId === principal.principalId || Boolean(
    principal.emailVerified && principal.email && membership.email === principal.email
  );
}

function getAdminMembership(store, schoolId, principal) {
  return Object.values(store.memberships).find(
    (membership) =>
      membership.schoolId === schoolId &&
      membershipMatchesPrincipal(membership, principal) &&
      membership.role === "school_admin" &&
      membership.status === "active"
  );
}

function getInstitutionalOwnerMembership(store, schoolId) {
  const ownerEmail = String(store.schools[schoolId]?.administratorSetup?.email ?? "").trim().toLowerCase();
  if (!ownerEmail) return null;
  return Object.values(store.memberships).find(
    (membership) => membership.schoolId === schoolId && membership.status === "active" && membership.email === ownerEmail
  ) ?? null;
}

function principalIsInstitutionalOwner(store, schoolId, principal) {
  const membership = getInstitutionalOwnerMembership(store, schoolId);
  return Boolean(membership && membershipMatchesPrincipal(membership, principal));
}

function requireInstitutionalOwner(store, schoolId, principal) {
  if (!principalIsInstitutionalOwner(store, schoolId, principal)) {
    throw Object.assign(new Error("Only the School Owner can perform this action."), { statusCode: 403 });
  }
}

function requireSchoolAdmin(store, schoolId, principal) {
  if (isOwner(principal)) return;
  if (!getAdminMembership(store, schoolId, principal)) {
    throw Object.assign(new Error("Only an active school administrator can perform this action."), { statusCode: 403 });
  }
}

function requireActiveSchoolLicence(store, schoolId) {
  const school = store.schools[schoolId];
  if (!school) throw Object.assign(new Error("School not found."), { statusCode: 404 });
  const status = getEffectiveLicenceStatus(school.licence);
  if (status !== "active") {
    const message = status === "expired"
      ? `This school's Quiks licence expired on ${new Date(school.licence.endAt).toLocaleDateString("en-GB", { timeZone: "UTC" })}. Renew the licence to restore school administration access.`
      : status === "draft"
        ? "This school's Quiks licence has not started yet."
        : "This school's Quiks licence is suspended.";
    throw Object.assign(new Error(message), { statusCode: 403, code: `school_licence_${status}` });
  }
  return school;
}

async function requireAcademicPackage(schoolId, packageCode) {
  const entitlements = await getAcademicPackageEntitlements(schoolId);
  const entitlement = entitlements[packageCode];
  if (entitlement?.status === "active") return entitlements;
  const packageName = packageCode === "academic.student" ? "Student Package" : "School Package";
  const error = entitlement?.status === "expired"
    ? `Your school's ${packageName} has expired. Ask the school administrator to renew this package.`
    : entitlement?.status === "not_started"
      ? `Your school's ${packageName} has not started yet.`
      : entitlement?.status === "unavailable"
        ? "Your school entitlement could not be verified temporarily. Please retry shortly."
        : `Your school has not purchased the ${packageName}. Ask the school administrator or Quiks App Owner to enable it.`;
  throw Object.assign(new Error(error), { statusCode: entitlement?.status === "unavailable" ? 503 : 403, code: `academic_package_${entitlement?.status ?? "unavailable"}` });
}

function recordAudit(store, principal, action, schoolId, details = {}) {
  const eventId = randomUUID();
  store.auditEvents[eventId] = {
    eventId,
    principalId: principal.principalId,
    email: principal.email,
    action,
    schoolId,
    details,
    createdAt: Date.now(),
  };
}

function validateProfileFields(fields) {
  if (!Array.isArray(fields) || fields.length === 0 || fields.length > 40) {
    throw new Error("Provide between 1 and 40 school profile fields.");
  }
  const allowedTypes = new Set(["text", "email", "phone", "number", "date", "select", "boolean"]);
  const ids = new Set();
  return fields.map((field) => {
    const id = String(field.id ?? "").trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
    const label = String(field.label ?? "").trim().slice(0, 80);
    if (!id || !label || ids.has(id) || !allowedTypes.has(field.type)) {
      throw new Error("Every profile field must have a unique ID, label, and supported type.");
    }
    ids.add(id);
    const roles = Array.isArray(field.roles)
      ? field.roles.filter((role) => role === "teacher" || role === "student")
      : [];
    return {
      id,
      label,
      type: field.type,
      enabled: Boolean(field.enabled),
      required: Boolean(field.enabled && field.required),
      ...(field.type === "select"
        ? {
            options: [...new Set((field.options ?? []).map((option) => String(option).trim()).filter(Boolean))].slice(0, 30),
          }
        : {}),
      roles: roles.length > 0 ? [...new Set(roles)] : ["teacher", "student"],
      system: Boolean(field.system),
    };
  });
}

function validateProfileData(school, role, profileData, principal) {
  const fields = school.profileFields.filter((field) => field.enabled && field.roles.includes(role));
  const cleaned = {};
  for (const field of fields) {
    let value = profileData?.[field.id];
    if (field.id === "email" && !value) value = principal.email;
    if (field.id === "fullName" && !value) value = principal.name;
    if (field.required && (value === undefined || value === null || String(value).trim() === "")) {
      throw new Error(`${field.label} is required by this school.`);
    }
    if (value === undefined || value === null || String(value).trim() === "") continue;
    if (field.type === "boolean") {
      cleaned[field.id] = Boolean(value);
      continue;
    }
    if (field.type === "number") {
      const numberValue = Number(value);
      if (!Number.isFinite(numberValue)) throw new Error(`${field.label} must be a number.`);
      cleaned[field.id] = numberValue;
      continue;
    }
    const stringValue = String(value).trim().slice(0, 500);
    if (field.type === "select" && field.options?.length && !field.options.includes(stringValue)) {
      throw new Error(`Choose a valid option for ${field.label}.`);
    }
    cleaned[field.id] = stringValue;
  }
  return cleaned;
}

function ensureSeatAvailable(store, school, role, excludeMembershipId) {
  if (role === "school_admin") return;
  const counted = membershipsForSchool(store, school.id).filter(
    (membership) =>
      membership.membershipId !== excludeMembershipId &&
      membership.role === role &&
      (membership.status === "active" || membership.status === "pending")
  ).length;
  const limit = role === "student" ? school.licence.studentSeatLimit : school.licence.teacherSeatLimit;
  if (limit > 0 && counted >= limit) throw new Error(`This school's ${role} seat limit has been reached.`);
}

function buildEntitlement(store, membership, appVariant) {
  const school = store.schools[membership.schoolId];
  if (!school || membership.status !== "active") return null;
  const status = getEffectiveLicenceStatus(school.licence);
  const variantAllowed = school.licence.allowedVariants.includes(appVariant);
  const reason =
    status === "suspended"
      ? "suspended"
      : status === "draft"
        ? "not_started"
        : status === "expired"
          ? "expired"
          : !variantAllowed
            ? "variant_not_licensed"
            : "active";
  return {
    schoolId: school.id,
    schoolName: school.name,
    role: membership.role,
    active: reason === "active",
    expiresAt: new Date(school.licence.endAt).toISOString(),
    allowedVariants: school.licence.allowedVariants,
    reason,
  };
}

function inactiveSchoolEntitlementError(entitlement) {
  if (entitlement?.reason === "expired") return Object.assign(new Error("Your school's main Quiks licence has expired. Ask the school administrator to renew it."), { statusCode: 403, code: "school_licence_expired" });
  if (entitlement?.reason === "not_started") return Object.assign(new Error("Your school's main Quiks licence has not started yet."), { statusCode: 403, code: "school_licence_not_started" });
  if (entitlement?.reason === "suspended") return Object.assign(new Error("Your school's main Quiks licence is suspended. Ask the school administrator or Quiks support for assistance."), { statusCode: 403, code: "school_licence_suspended" });
  if (entitlement?.reason === "variant_not_licensed") return Object.assign(new Error("Your school's licence does not include this Quiks app variant."), { statusCode: 403, code: "school_variant_not_licensed" });
  return Object.assign(new Error("Your school entitlement could not be verified temporarily. Please retry shortly."), { statusCode: 503, code: "school_entitlement_unavailable" });
}

export function getSchoolStoreDiagnostics() {
  const billingEnvironment = String(process.env.QUIKS_SCHOOL_BILLING_ENVIRONMENT ?? "production").trim().toUpperCase();
  return {
    configured: Boolean(configuredStorePath),
    persistentPathExpected: storePath.startsWith("/var/data/"),
    persistentMountDetected: persistentMountDetected(),
    backupEnabled: true,
    atomicWrites: true,
    ownerConfigured:
      ownerValues("QUIKS_OWNER_PRINCIPAL_IDS").size > 0 ||
      ownerValues("QUIKS_OWNER_UIDS").size > 0 ||
      ownerValues("QUIKS_OWNER_EMAILS").size > 0,
    billing: {
      environment: billingEnvironment,
      fixedTermDays: 120,
      sessionCalendarYears: 1,
      paddleVerificationConfigured: Boolean(
        billingEnvironment === "SANDBOX" ? process.env.PADDLE_SANDBOX_API_KEY : process.env.PADDLE_API_KEY
      ),
      revenueCatWebhookAuthorizationConfigured: Boolean(String(process.env.REVENUECAT_SCHOOL_WEBHOOK_AUTH ?? "").trim()),
      revenueCatWebhookSigningConfigured: Boolean(String(process.env.REVENUECAT_SCHOOL_WEBHOOK_SIGNING_SECRET ?? "").trim()),
    },
  };
}

export async function getSchoolPublicDetails(schoolCode) {
  const store = await ensureStore();
  const code = String(schoolCode ?? "").trim().toUpperCase();
  const invitation = store.invitations[code];
  const school = invitation && invitation.expiresAt > Date.now()
    ? store.schools[invitation.schoolId]
    : Object.values(store.schools).find((entry) => entry.schoolCode === code);
  if (!school) throw new Error("School code not found.");
  return {
    schoolId: school.id,
    schoolCode: school.schoolCode,
    name: school.name,
    status: getEffectiveLicenceStatus(school.licence),
    allowedVariants: school.licence.allowedVariants,
    profileFields: school.profileFields,
    enrolmentOpen: getEffectiveLicenceStatus(school.licence) === "active" && school.enrolmentOpen,
    enrolmentMode: school.enrolmentMode ?? (school.enrolmentOpen ? "shared_code" : "individual_codes"),
    ...(invitation ? { invitationCode: invitation.invitationCode, invitationRole: invitation.role } : {}),
  };
}

export async function createPendingSchoolPurchase(payload) {
  const details = validateSchoolPurchaseInput(payload);
  return mutateStore(async (store) => {
    const now = Date.now();
    for (const [reference, purchase] of Object.entries(store.pendingSchoolPurchases)) {
      if (purchase.status === "pending_payment" && purchase.createdAt <= now - 90 * 24 * 60 * 60 * 1000) {
        delete store.pendingSchoolPurchases[reference];
      }
    }
    const purchaseReference = `school_${randomUUID()}`;
    const statusToken = `${randomUUID()}${randomUUID()}`.replaceAll("-", "");
    store.pendingSchoolPurchases[purchaseReference] = {
      purchaseReference,
      statusTokenHash: hashPurchaseStatusToken(statusToken),
      status: "pending_payment",
      schoolName: details.schoolName,
      administratorName: details.administratorName,
      administratorEmail: details.administratorEmail,
      enrolmentMode: details.enrolmentMode,
      packageId: details.packageId,
      packageName: details.catalogueEntry.packageName,
      period: details.period,
      learnerCount: details.learnerCount,
      expectedPriceId: details.catalogueEntry.priceId,
      createdAt: now,
      expiresAt: now + PENDING_PURCHASE_LIFETIME_MS,
    };
    return {
      purchaseReference,
      statusToken,
      priceId: details.catalogueEntry.priceId,
      expiresAt: now + PENDING_PURCHASE_LIFETIME_MS,
    };
  });
}

export async function getSchoolPurchaseStatus(purchaseReference, statusToken) {
  const store = await ensureStore();
  const pending = store.pendingSchoolPurchases[String(purchaseReference ?? "").trim()];
  if (!pending || pending.statusTokenHash !== hashPurchaseStatusToken(statusToken)) {
    throw Object.assign(new Error("Purchase status was not found."), { statusCode: 404 });
  }
  const status = pending.status === "pending_payment" && pending.expiresAt <= Date.now() ? "expired" : pending.status;
  return {
    purchaseReference: pending.purchaseReference,
    status,
    packageName: pending.packageName,
    period: pending.period,
    ...(pending.schoolId ? { schoolId: pending.schoolId } : {}),
    ...(pending.licenceStartAt ? { licenceStartAt: pending.licenceStartAt, licenceEndAt: pending.licenceEndAt } : {}),
    ...(pending.failureReason ? { failureReason: pending.failureReason } : {}),
  };
}

function createBillingSchool(store, pending, purchasedAt) {
  const schoolId = randomUUID();
  const schoolCode = generateCode(new Set(Object.values(store.schools).map((school) => school.schoolCode)), 7);
  const invitationCode = generateCode(new Set(Object.keys(store.invitations)), 10);
  const invitationExpiresAt = Date.now() + 30 * 24 * 60 * 60 * 1000;
  const school = {
    id: schoolId,
    schoolCode,
    name: pending.schoolName,
    curriculum: "",
    enrolmentOpen: pending.enrolmentMode === "shared_code",
    enrolmentMode: pending.enrolmentMode,
    profileFields: cloneValue(defaultProfileFields),
    licence: {
      plan: pending.period,
      packageId: pending.packageId,
      packageName: pending.packageName,
      status: "active",
      startAt: purchasedAt,
      endAt: purchasedAt,
      studentSeatLimit: pending.learnerCount,
      teacherSeatLimit: pending.learnerCount,
      allowedVariants: ["children", "teens", "uni"],
      gracePeriodDays: 0,
      features: { ...defaultFeatures },
      billingSource: "revenuecat_paddle",
    },
    billingBaselineAt: purchasedAt,
    createdAt: Date.now(),
    createdByPrincipalId: "billing:revenuecat",
    administratorSetup: {
      name: pending.administratorName,
      email: pending.administratorEmail,
      invitationCode,
    },
  };
  store.schools[schoolId] = school;
  store.invitations[invitationCode] = {
    invitationCode,
    schoolId,
    email: pending.administratorEmail,
    role: "school_admin",
    createdAt: Date.now(),
    expiresAt: invitationExpiresAt,
    createdByPrincipalId: "billing:revenuecat",
  };
  return {
    school,
    administratorInvitation: {
      email: pending.administratorEmail,
      invitationCode,
      expiresAt: invitationExpiresAt,
    },
  };
}

function recalculateSchoolBillingLicence(store, school) {
  const purchases = Object.values(store.schoolBillingPurchases)
    .filter((purchase) => purchase.schoolId === school.id && purchase.status === "active")
    .sort((left, right) => left.purchasedAt - right.purchasedAt || left.createdAt - right.createdAt);
  let cursor = Number(school.billingBaselineAt);
  if (!Number.isFinite(cursor)) cursor = purchases[0]?.purchasedAt ?? Date.now();
  for (const purchase of purchases) {
    purchase.licenceStartAt = Math.max(cursor, purchase.purchasedAt);
    purchase.licenceEndAt = addSchoolLicencePeriod(purchase.licenceStartAt, purchase.period);
    cursor = purchase.licenceEndAt;
  }
  const latest = purchases.at(-1);
  school.licence.endAt = cursor;
  if (latest) {
    school.licence.plan = latest.period;
    school.licence.packageId = latest.packageId;
    school.licence.packageName = latest.packageName;
    school.licence.studentSeatLimit = latest.learnerCount;
    school.licence.teacherSeatLimit = Math.max(school.licence.teacherSeatLimit || 1, latest.learnerCount);
    school.licence.billingSource = "revenuecat_paddle";
  }
  if (school.licence.status !== "suspended") school.licence.status = cursor > Date.now() ? "active" : "expired";
  return latest;
}

export async function activateSchoolPurchase(payload) {
  const eventId = String(payload.eventId ?? "").trim();
  const transactionId = String(payload.transactionId ?? "").trim();
  const purchaseReference = String(payload.purchaseReference ?? "").trim();
  const priceId = String(payload.priceId ?? "").trim();
  const purchasedAt = Number(payload.purchasedAt);
  const quantity = Number(payload.quantity);
  if (!eventId || !transactionId || !purchaseReference || !configuredSchoolPriceCatalogue()[priceId] || !Number.isFinite(purchasedAt)) {
    throw Object.assign(new Error("The verified school purchase is incomplete."), { statusCode: 400 });
  }
  return mutateStore(async (store) => {
    const processed = store.schoolBillingWebhookEvents[eventId];
    if (processed) return { ...processed.result, idempotent: true };
    const pending = store.pendingSchoolPurchases[purchaseReference];
    if (!pending) throw Object.assign(new Error("The pending school purchase was not found."), { statusCode: 404 });
    if ((purchasedAt < pending.createdAt - 5 * 60 * 1000 || purchasedAt > pending.expiresAt) && pending.status === "pending_payment") {
      throw Object.assign(new Error("The pending school purchase has expired."), { statusCode: 409 });
    }
    if (pending.expectedPriceId !== priceId) throw Object.assign(new Error("The purchased price does not match the pending school package."), { statusCode: 409 });
    const expectedQuantity = pending.packageId === "per-learner" ? pending.learnerCount : 1;
    if (!Number.isInteger(quantity) || quantity !== expectedQuantity) {
      throw Object.assign(new Error("The verified purchase quantity does not match the learner allocation."), { statusCode: 409 });
    }
    const duplicateTransaction = Object.values(store.schoolBillingPurchases).find((purchase) => purchase.transactionId === transactionId);
    if (duplicateTransaction) {
      if (duplicateTransaction.purchaseReference !== purchaseReference) throw Object.assign(new Error("This payment is already linked to another school purchase."), { statusCode: 409 });
      const duplicateResult = { school: buildSchoolSummary(store, store.schools[duplicateTransaction.schoolId]), administratorInvitation: null, purchase: duplicateTransaction };
      store.schoolBillingWebhookEvents[eventId] = { eventId, type: "NON_RENEWING_PURCHASE", processedAt: Date.now(), result: duplicateResult };
      return { ...duplicateResult, idempotent: true };
    }

    let school = findRenewalSchool(store, pending);
    let administratorInvitation = null;
    if (!school) {
      const created = createBillingSchool(store, pending, purchasedAt);
      school = created.school;
      administratorInvitation = created.administratorInvitation;
    } else if (!Number.isFinite(Number(school.billingBaselineAt))) {
      school.billingBaselineAt = Math.max(Number(school.licence.endAt) || purchasedAt, purchasedAt);
    }

    const purchaseId = randomUUID();
    const purchase = {
      purchaseId,
      eventId,
      transactionId,
      purchaseReference,
      schoolId: school.id,
      priceId,
      packageId: pending.packageId,
      packageName: pending.packageName,
      period: pending.period,
      learnerCount: pending.learnerCount,
      quantity,
      environment: String(payload.environment ?? "").toUpperCase(),
      purchasedAt,
      status: "active",
      createdAt: Date.now(),
    };
    store.schoolBillingPurchases[purchaseId] = purchase;
    recalculateSchoolBillingLicence(store, school);
    pending.status = "active";
    pending.schoolId = school.id;
    pending.transactionId = transactionId;
    pending.activatedAt = Date.now();
    pending.licenceStartAt = purchase.licenceStartAt;
    pending.licenceEndAt = purchase.licenceEndAt;
    recordAudit(store, { principalId: "billing:revenuecat", email: pending.administratorEmail }, "school.licence.purchased", school.id, {
      purchaseId,
      transactionId,
      packageId: purchase.packageId,
      period: purchase.period,
      learnerCount: purchase.learnerCount,
      licenceEndAt: purchase.licenceEndAt,
    });
    const result = { school: buildSchoolSummary(store, school), administratorInvitation, purchase: { ...purchase } };
    store.schoolBillingWebhookEvents[eventId] = { eventId, type: "NON_RENEWING_PURCHASE", processedAt: Date.now(), result };
    return result;
  });
}

export async function refundSchoolPurchase(payload) {
  const eventId = String(payload.eventId ?? "").trim();
  const transactionId = String(payload.transactionId ?? "").trim();
  if (!eventId || !transactionId) throw Object.assign(new Error("The school refund event is incomplete."), { statusCode: 400 });
  return mutateStore(async (store) => {
    const processed = store.schoolBillingWebhookEvents[eventId];
    if (processed) return { ...processed.result, idempotent: true };
    const purchase = Object.values(store.schoolBillingPurchases).find((entry) => entry.transactionId === transactionId);
    if (!purchase) {
      const result = { ignored: true, reason: "purchase_not_managed_by_quiks_school" };
      store.schoolBillingWebhookEvents[eventId] = { eventId, type: "CANCELLATION", processedAt: Date.now(), result };
      return result;
    }
    purchase.status = "refunded";
    purchase.refundedAt = Number(payload.eventTimestamp) || Date.now();
    purchase.refundReason = String(payload.reason ?? "refund").slice(0, 120);
    const school = store.schools[purchase.schoolId];
    if (school) recalculateSchoolBillingLicence(store, school);
    const pending = store.pendingSchoolPurchases[purchase.purchaseReference];
    if (pending) pending.status = "refunded";
    recordAudit(store, { principalId: "billing:revenuecat", email: "" }, "school.licence.refunded", purchase.schoolId, {
      purchaseId: purchase.purchaseId,
      transactionId,
      licenceEndAt: school?.licence.endAt,
    });
    const result = { refunded: true, school: school ? buildSchoolSummary(store, school) : null, purchase: { ...purchase } };
    store.schoolBillingWebhookEvents[eventId] = { eventId, type: "CANCELLATION", processedAt: Date.now(), result };
    return result;
  });
}

export async function recordIgnoredSchoolBillingWebhook(eventId, type, reason) {
  return mutateStore(async (store) => {
    if (store.schoolBillingWebhookEvents[eventId]) return { ...store.schoolBillingWebhookEvents[eventId].result, idempotent: true };
    const result = { ignored: true, reason };
    store.schoolBillingWebhookEvents[eventId] = { eventId, type, processedAt: Date.now(), result };
    return result;
  });
}

export async function createSchool(principal, payload) {
  requireOwner(principal);
  return mutateStore(async (store) => {
    const name = String(payload.name ?? "").trim().slice(0, 120);
    const administratorEmail = String(payload.administratorEmail ?? "").trim().toLowerCase();
    const enrolmentMode = payload.enrolmentMode === "individual_codes" ? "individual_codes" : "shared_code";
    const startAt = Number(payload.startAt);
    const endAt = Number(payload.endAt);
    if (!name || !administratorEmail.includes("@") || !Number.isFinite(startAt) || !Number.isFinite(endAt) || endAt <= startAt) {
      throw new Error("School name, administrator email, and a valid licence period are required.");
    }
    const schoolId = randomUUID();
    const schoolCode = generateCode(new Set(Object.values(store.schools).map((school) => school.schoolCode)), 7);
    const createdAt = Date.now();
    const invitationCode = generateCode(new Set(Object.keys(store.invitations)), 10);
    const invitationExpiresAt = Date.now() + 30 * 24 * 60 * 60 * 1000;
    const school = {
      id: schoolId,
      schoolCode,
      name,
      curriculum: "",
      enrolmentOpen: enrolmentMode === "shared_code",
      enrolmentMode,
      profileFields: cloneValue(defaultProfileFields),
      licence: {
        plan: ["term", "session", "pilot", "custom"].includes(payload.plan) ? payload.plan : "term",
        status: "active",
        startAt,
        endAt,
        studentSeatLimit: Math.max(1, Math.floor(Number(payload.studentSeatLimit ?? 1))),
        teacherSeatLimit: Math.max(1, Math.floor(Number(payload.teacherSeatLimit ?? 1))),
        allowedVariants: normalizeAllowedVariants(payload.allowedVariants),
        gracePeriodDays: Math.max(0, Math.floor(Number(payload.gracePeriodDays ?? 0))),
        features: { ...defaultFeatures },
      },
      createdAt,
      createdByPrincipalId: principal.principalId,
      administratorSetup: {
        email: administratorEmail,
        invitationCode,
      },
    };
    store.schools[schoolId] = school;
    store.invitations[invitationCode] = {
      invitationCode,
      schoolId,
      email: administratorEmail,
      role: "school_admin",
      createdAt,
      expiresAt: invitationExpiresAt,
      createdByPrincipalId: principal.principalId,
    };
    recordAudit(store, principal, "school.created", schoolId, { name, schoolCode, administratorEmail });
    return {
      school: buildSchoolSummary(store, school),
      administratorInvitation: {
        email: administratorEmail,
        invitationCode,
        expiresAt: invitationExpiresAt,
      },
    };
  });
}

export async function createIndividualLicence(principal, payload) {
  requireOwner(principal);
  return mutateStore(async (store) => {
    const email = String(payload.email ?? "").trim().toLowerCase();
    const startAt = Number(payload.startAt);
    const endAt = Number(payload.endAt);
    if (!email.includes("@") || !Number.isFinite(startAt) || !Number.isFinite(endAt) || endAt <= startAt) {
      throw new Error("A valid email and licence period are required.");
    }
    const existing = Object.values(store.individualLicences).find((entry) => entry.email === email);
    const licence = existing ?? {
      licenceId: randomUUID(),
      email,
      createdAt: Date.now(),
      createdByPrincipalId: principal.principalId,
    };
    Object.assign(licence, { email, startAt, endAt, status: "active" });
    store.individualLicences[licence.licenceId] = licence;
    recordAudit(store, principal, existing ? "individual_licence.updated" : "individual_licence.created", null, {
      licenceId: licence.licenceId,
      email,
      startAt,
      endAt,
    });
    return buildIndividualLicence(licence);
  });
}

export async function updateSchoolLicence(principal, schoolId, licencePatch) {
  requireOwner(principal);
  return mutateStore(async (store) => {
    const school = store.schools[schoolId];
    if (!school) throw new Error("School not found.");
    const next = { ...school.licence, ...licencePatch };
    next.allowedVariants = normalizeAllowedVariants(next.allowedVariants);
    next.studentSeatLimit = Math.max(1, Math.floor(Number(next.studentSeatLimit)));
    next.teacherSeatLimit = Math.max(1, Math.floor(Number(next.teacherSeatLimit)));
    next.startAt = Number(next.startAt);
    next.endAt = Number(next.endAt);
    if (!Number.isFinite(next.startAt) || !Number.isFinite(next.endAt) || next.endAt <= next.startAt) {
      throw new Error("The school licence dates are invalid.");
    }
    school.licence = next;
    recordAudit(store, principal, "school.licence.updated", schoolId, { endAt: next.endAt, status: next.status });
    return buildSchoolSummary(store, school);
  });
}

export async function updateSchoolRecord(principal, schoolId, patch) {
  requireOwner(principal);
  return mutateStore(async (store) => {
    const school = store.schools[schoolId];
    if (!school) throw Object.assign(new Error("School not found."), { statusCode: 404 });
    const name = String(patch?.name ?? school.name).trim().slice(0, 120);
    if (!name) throw Object.assign(new Error("Enter a school name."), { statusCode: 400 });
    const previousAdministratorEmail = String(school.administratorSetup?.email ?? "").trim().toLowerCase();
    const administratorEmail = String(patch?.administratorEmail ?? previousAdministratorEmail).trim().toLowerCase().slice(0, 160);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(administratorEmail)) {
      throw Object.assign(new Error("Enter a valid school administrator email address."), { statusCode: 400 });
    }
    const nextLicence = {
      ...school.licence,
      startAt: patch?.licence?.startAt ?? school.licence.startAt,
      endAt: patch?.licence?.endAt ?? school.licence.endAt,
    };
    nextLicence.startAt = Number(nextLicence.startAt);
    nextLicence.endAt = Number(nextLicence.endAt);
    if (!Number.isFinite(nextLicence.startAt) || !Number.isFinite(nextLicence.endAt) || nextLicence.endAt <= nextLicence.startAt) {
      throw Object.assign(new Error("The school licence dates are invalid."), { statusCode: 400 });
    }
    school.name = name;
    school.licence = nextLicence;
    if (administratorEmail !== previousAdministratorEmail) {
      const previousInvitationCode = school.administratorSetup?.invitationCode;
      if (previousInvitationCode) delete store.invitations[previousInvitationCode];
      const previousAdministrator = Object.values(store.memberships).find((membership) =>
        membership.schoolId === schoolId && membership.role === "school_admin" && membership.email === previousAdministratorEmail
      );
      const nextAdministrator = Object.values(store.memberships).find((membership) =>
        membership.schoolId === schoolId && membership.email === administratorEmail
      );
      if (previousAdministrator && previousAdministrator.membershipId !== nextAdministrator?.membershipId) {
        previousAdministrator.status = "suspended";
      }
      if (nextAdministrator) {
        nextAdministrator.role = "school_admin";
        nextAdministrator.status = "active";
        school.administratorSetup = { ...school.administratorSetup, email: administratorEmail };
        delete school.administratorSetup.invitationCode;
      } else {
        const invitationCode = generateCode(new Set(Object.keys(store.invitations)), 10);
        const expiresAt = Date.now() + 30 * 24 * 60 * 60 * 1000;
        store.invitations[invitationCode] = {
          invitationCode,
          schoolId,
          email: administratorEmail,
          role: "school_admin",
          createdAt: Date.now(),
          expiresAt,
          createdByPrincipalId: principal.principalId,
        };
        school.administratorSetup = { ...school.administratorSetup, email: administratorEmail, invitationCode };
      }
    }
    recordAudit(store, principal, "school.record.updated", schoolId, { name, previousAdministratorEmail, administratorEmail, startAt: nextLicence.startAt, endAt: nextLicence.endAt });
    return buildSchoolSummary(store, school);
  });
}

export async function archiveSchool(principal, schoolId, confirmationName) {
  requireOwner(principal);
  return mutateStore(async (store) => {
    const school = store.schools[schoolId];
    if (!school) throw Object.assign(new Error("School not found."), { statusCode: 404 });
    if (String(confirmationName ?? "").trim() !== school.name) {
      throw Object.assign(new Error("Enter the school name exactly to confirm deletion."), { statusCode: 400 });
    }
    school.archivedAt = Date.now();
    school.archivedPreviousLicenceStatus = school.licence.status;
    school.licence.status = "suspended";
    school.enrolmentOpen = false;
    recordAudit(store, principal, "school.archived", schoolId, { name: school.name });
    return { schoolId, archivedAt: school.archivedAt, recordsPreserved: true };
  });
}

export async function restoreSchool(principal, schoolId) {
  requireOwner(principal);
  return mutateStore(async (store) => {
    const school = store.schools[schoolId];
    if (!school) throw Object.assign(new Error("School not found."), { statusCode: 404 });
    delete school.archivedAt;
    school.licence.status = school.archivedPreviousLicenceStatus === "draft" ? "draft" : "active";
    delete school.archivedPreviousLicenceStatus;
    school.enrolmentOpen = school.enrolmentMode === "shared_code";
    recordAudit(store, principal, "school.restored", schoolId, { name: school.name });
    return buildSchoolSummary(store, school);
  });
}

function listIndependentAccountRegistrations(store) {
  const ownerIssuedEmails = new Set(Object.values(store.individualLicences).map((licence) => String(licence.email ?? "").trim().toLowerCase()));
  const independent = new Map();
  for (const registration of Object.values(store.accountRegistrations)) {
    const email = String(registration.email ?? "").trim().toLowerCase();
    if (!email || ownerIssuedEmails.has(email) || isOwner(registration)) continue;
    if (Object.values(store.memberships).some((membership) => membershipMatchesPrincipal(membership, registration))) continue;
    const current = independent.get(email);
    const variants = new Set([...(current?.appVariants ?? []), ...(registration.appVariants ?? [])]);
    independent.set(email, {
      email,
      appVariants: [...variants].filter((variant) => ["children", "teens", "uni"].includes(variant)).sort(),
      registeredAt: Math.min(current?.registeredAt ?? Infinity, Number(registration.registeredAt) || Date.now()),
      lastSeenAt: Math.max(current?.lastSeenAt ?? 0, Number(registration.lastSeenAt) || 0),
    });
  }
  return [...independent.values()].sort((left, right) => left.email.localeCompare(right.email));
}

export async function getOwnerDashboard(principal) {
  requireOwner(principal);
  const store = await ensureStore();
  const allSchools = Object.values(store.schools).map((school) => buildSchoolSummary(store, school));
  const schools = allSchools.filter((school) => !school.archivedAt);
  const archivedSchools = allSchools.filter((school) => Boolean(school.archivedAt));
  const now = Date.now();
  const thirtyDays = 30 * 24 * 60 * 60 * 1000;
  const individualLicences = Object.values(store.individualLicences).map(buildIndividualLicence);
  const individualSignups = listIndependentAccountRegistrations(store);
  const billingPurchases = Object.values(store.schoolBillingPurchases).sort((left, right) => right.purchasedAt - left.purchasedAt);
  return {
    totals: {
      schools: schools.length,
      activeSchools: schools.filter((school) => school.status === "active").length,
      students: schools.reduce((sum, school) => sum + school.studentCount, 0),
      teachers: schools.reduce((sum, school) => sum + school.teacherCount, 0),
      administrators: schools.reduce((sum, school) => sum + school.adminCount, 0),
      expiringWithin30Days: schools.filter(
        (school) => school.status === "active" && school.licence.endAt >= now && school.licence.endAt <= now + thirtyDays
      ).length,
      individualLicences: individualLicences.length,
      activeIndividualLicences: individualLicences.filter((licence) => licence.status === "active").length,
      schoolBillingPurchases: billingPurchases.length,
    },
    schools: schools.sort((left, right) => left.name.localeCompare(right.name)),
    archivedSchools: archivedSchools.sort((left, right) => left.name.localeCompare(right.name)),
    individualLicences: individualLicences.sort((left, right) => left.email.localeCompare(right.email)),
    individualSignups,
    billingPurchases: billingPurchases.map((purchase) => ({ ...purchase })),
  };
}

export async function listPrincipalMemberships(principal) {
  const store = await ensureStore();
  const memberships = Object.values(store.memberships)
    .filter((membership) => membershipMatchesPrincipal(membership, principal))
    .map((membership) => buildMembership(store, membership))
    .sort((left, right) => left.schoolName.localeCompare(right.schoolName));
  return Promise.all(memberships.map(async (membership) => {
    const [academicPackageEntitlements, administrationLicence] = await Promise.all([
      getAcademicPackageEntitlements(membership.schoolId),
      getAdministrationLicenceEntitlement(membership.schoolId),
    ]);
    return { ...membership, academicPackages: await listActiveAcademicPackageCodes(membership.schoolId), academicPackageEntitlements, administrationLicence };
  }));
}

export async function getPrincipalSchoolIdentity(principal, appVariant) {
  const store = await mutateStore(async (current) => {
    const key = String(principal.principalId ?? "").trim();
    const email = String(principal.email ?? "").trim().toLowerCase();
    if (key && email) {
      const existing = current.accountRegistrations[key];
      const variants = new Set(existing?.appVariants ?? []);
      if (["children", "teens", "uni"].includes(appVariant)) variants.add(appVariant);
      current.accountRegistrations[key] = {
        principalId: key,
        uid: String(principal.uid ?? ""),
        projectId: String(principal.projectId ?? ""),
        email,
        emailVerified: principal.emailVerified === true,
        name: String(principal.name ?? "").trim(),
        appVariants: [...variants],
        registeredAt: existing?.registeredAt ?? Date.now(),
        lastSeenAt: Date.now(),
      };
    }
    return current;
  });
  const administratorMemberships = await Promise.all(Object.values(store.memberships)
    .filter(
      (membership) =>
        membershipMatchesPrincipal(membership, principal) &&
        membership.role === "school_admin" &&
        membership.status === "active"
    )
    .map(async (membership) => {
      const academicPackageEntitlements = await getAcademicPackageEntitlements(membership.schoolId);
      return { ...buildMembership(store, membership), academicPackages: await listActiveAcademicPackageCodes(membership.schoolId), academicPackageEntitlements };
    }));

  const memberships = await Promise.all(Object.values(store.memberships)
    .filter((membership) => membershipMatchesPrincipal(membership, principal))
    .map(async (membership) => {
      const academicPackageEntitlements = await getAcademicPackageEntitlements(membership.schoolId);
      return { ...buildMembership(store, membership), academicPackages: await listActiveAcademicPackageCodes(membership.schoolId), academicPackageEntitlements };
    }));

  return {
    viewer: {
      displayName: principal.name || principal.email || "Quiks user",
      email: principal.email,
    },
    isAppOwner: isOwner(principal),
    administratorMemberships,
    memberships,
  };
}

export async function getSchoolDetails(principal, schoolId) {
  const store = await ensureStore();
  requireSchoolAdmin(store, schoolId, principal);
  const school = store.schools[schoolId];
  if (!school) throw new Error("School not found.");
  if (school.archivedAt) throw Object.assign(new Error("This school has been archived."), { statusCode: 403, code: "school_archived" });
  const [academicPackageEntitlements, administration] = await Promise.all([
    getAcademicPackageEntitlements(schoolId),
    getAdministrationLicenceEntitlement(schoolId),
  ]);
  return {
    viewer: {
      displayName: principal.name || principal.email || "Quiks user",
      email: principal.email,
      role: isOwner(principal) ? "app_owner" : principalIsInstitutionalOwner(store, schoolId, principal) ? "school_owner" : "school_admin",
    },
    school: buildSchoolSummary(store, school),
    access: {
      academicSchool: academicPackageEntitlements["academic.school"],
      administration,
    },
    profileFields: cloneValue(school.profileFields),
    memberships: membershipsForSchool(store, schoolId)
      .map((membership) => buildMembership(store, membership))
      .sort((left, right) => left.displayName.localeCompare(right.displayName)),
    billingHistory: Object.values(store.schoolBillingPurchases)
      .filter((purchase) => purchase.schoolId === schoolId)
      .sort((left, right) => right.purchasedAt - left.purchasedAt)
      .map((purchase) => ({ ...purchase })),
  };
}

export async function getSchoolAdministrationContext(principal, schoolId) {
  const store = await ensureStore();
  requireSchoolAdmin(store, schoolId, principal);
  const school = store.schools[schoolId];
  if (!school) throw Object.assign(new Error("School not found."), { statusCode: 404 });
  if (school.archivedAt) throw Object.assign(new Error("This school has been archived."), { statusCode: 403, code: "school_archived" });
  return {
    principal,
    isAppOwner: isOwner(principal),
    isSchoolOwner: principalIsInstitutionalOwner(store, schoolId, principal),
    school: buildSchoolSummary(store, school),
    memberships: membershipsForSchool(store, schoolId).map((membership) => buildMembership(store, membership)),
  };
}

export async function getStudentSchoolResultsContext(principal, schoolId) {
  const store = await ensureStore();
  const school = typeof schoolId === "string" && Object.hasOwn(store.schools, schoolId) ? store.schools[schoolId] : null;
  const member = school && !school.archivedAt && membershipsForSchool(store, schoolId).find((entry) =>
    entry.role === "student" && entry.status === "active" &&
    (entry.principalId ? entry.principalId === principal?.principalId : principal?.emailVerified && principal.email && entry.email === principal.email)
  );
  if (!member) throw Object.assign(new Error("Sign in with your active student account for this school to view results."), { statusCode: 403 });
  return { school: { id: schoolId, name: school.name }, student: { membershipId: member.membershipId, displayName: member.displayName } };
}

export async function getSchoolReportingContext(principal, schoolId) {
  const store = await ensureStore();
  requireSchoolAdmin(store, schoolId, principal);
  const school = store.schools[schoolId];
  if (!school) throw Object.assign(new Error("School not found."), { statusCode: 404 });
  if (!isOwner(principal)) {
    await requireAcademicPackage(schoolId, "academic.school");
  }
  return { principal, school: cloneValue(school), memberships: cloneValue(membershipsForSchool(store, schoolId)) };
}

export async function getSchoolClassroomContext(principal, schoolId) {
  const store = await ensureStore();
  requireSchoolAdmin(store, schoolId, principal);
  const school = store.schools[schoolId];
  if (!school || getEffectiveLicenceStatus(school.licence) !== "active" || !school.licence.features?.classroom) {
    throw Object.assign(new Error("An active school licence with Classroom enabled is required."), { statusCode: 403 });
  }
  await requireAcademicPackage(schoolId, "academic.school");
  return { principal, school: cloneValue(school), memberships: cloneValue(membershipsForSchool(store, schoolId)) };
}

export async function updateSchoolProfileFields(principal, schoolId, fields) {
  return mutateStore(async (store) => {
    requireSchoolAdmin(store, schoolId, principal);
    const school = requireActiveSchoolLicence(store, schoolId);
    await requireAcademicPackage(schoolId, "academic.school");
    school.profileFields = validateProfileFields(fields);
    recordAudit(store, principal, "school.profile_fields.updated", schoolId, { fieldCount: fields.length });
    return school.profileFields;
  });
}

export async function updateSchoolClassNaming(principal, schoolId, classNaming) {
  return mutateStore(async (store) => {
    requireSchoolAdmin(store, schoolId, principal);
    const school = requireActiveSchoolLicence(store, schoolId);
    await requireAcademicPackage(schoolId, "academic.school");
    school.classNaming = normalizeClassNaming(classNaming);
    recordAudit(store, principal, "school.class_naming.updated", schoolId, school.classNaming);
    return buildSchoolSummary(store, school);
  });
}

const registryPrefix = "registry:";
const registryProgression = (id) => typeof id === "string" && id.startsWith(registryPrefix);
const executingProgressions = new Set();

async function requireProgressionLicence(school) {
  if (!school || school.archivedAt) throw progressionError("This school is unavailable.", 403);
  const licence = await getAdministrationLicenceEntitlement(school.id);
  if (licence.status !== "active" || !licence.activeModules.includes("operations.foundation")) {
    throw progressionError(licence.status === "unavailable"
      ? "The administration licence could not be verified temporarily. Please retry."
      : "An active Operations Foundation licence is required for class progression.", licence.status === "unavailable" ? 503 : 403);
  }
}

async function registryProgressionStudents(client, schoolId, lock = false, personId = null) {
  const { rows } = await client.query(
    `SELECT id, given_name, family_name, custom_fields FROM quiks_school_people
      WHERE school_id = $1 AND person_type = 'student' AND status = 'active'${personId ? " AND id = $2" : ""} ORDER BY id${lock ? " FOR UPDATE" : ""}`, personId ? [schoolId, personId] : [schoolId]);
  return rows.map((row) => ({
    membershipId: registryPrefix + row.id, displayName: `${row.given_name} ${row.family_name}`,
    role: "student", status: "active", profileData: { grade: row.custom_fields?.className },
    gradeChangedAt: row.custom_fields?.classProgressionRevision ?? 0, appliedRun: row.custom_fields?.classProgressionRunId,
  }));
}

async function updateRegistryGrade(client, schoolId, entry, timestamp, actorId, session, runId = null) {
  const id = entry.membershipId.slice(registryPrefix.length);
  await client.query(
    `UPDATE quiks_school_people SET custom_fields = custom_fields || $3::jsonb, updated_at = now()
      WHERE school_id = $1 AND id = $2 AND person_type = 'student' AND status = 'active'`,
    [schoolId, id, JSON.stringify({ className: entry.to, classProgressionRevision: timestamp, classProgressionRunId: runId })]);
  await client.query(
    `INSERT INTO quiks_audit_events (school_id, actor_principal_id, action, entity_type, entity_id, details)
      VALUES ($1, $2, 'student.class_changed', 'student', $3, $4::jsonb)`,
    [schoolId, actorId, id, JSON.stringify({ from: entry.from, to: entry.to, session })]);
}

async function progressionRoster(store, school) {
  return [...membershipsForSchool(store, school.id), ...await withSchoolTransaction(school.id, (client) => registryProgressionStudents(client, school.id))];
}

function progressionView(school, members) {
  const plan = school.gradeProgression ?? null;
  const classNaming = normalizeClassNaming(school.classNaming);
  const candidates = progressionCandidates(members, classNaming.names);
  const students = members.filter((m) => m.role === "student" && m.status === "active").map((m) => ({
    membershipId: m.membershipId, displayName: m.displayName, grade: currentGrade(m),
    source: registryProgression(m.membershipId) ? "registry" : "membership",
  })).sort((a, b) => a.displayName.localeCompare(b.displayName));
  if (!plan) return { plan, candidates, classNaming, students };
  const { entries, ...summary } = plan;
  return { candidates, classNaming, students, plan: { ...summary, selectedCount: entries.length } };
}

export async function schoolGradeProgression(principal, schoolId, body) {
  const access = async (store) => {
    requireSchoolAdmin(store, schoolId, principal);
    if (body.action !== "get" && isOwner(principal)) throw progressionError("Only school administrators can operate class progression.", 403);
    const school = store.schools[schoolId];
    await requireProgressionLicence(school);
    return school;
  };
  if (body.action === "get") {
    const store = await ensureStore();
    const school = await access(store);
    return progressionView(school, await progressionRoster(store, school));
  }
  return mutateStore(async (store) => {
    const school = await access(store);
    const members = await progressionRoster(store, school);
    if (executingProgressions.has(schoolId)) throw progressionError("Promotion is running. Refresh in a moment.", 409);
    const now = Date.now();
    const levels = normalizeClassNaming(school.classNaming).names;
    const plan = school.gradeProgression;
    if (body.action === "naming") {
      if (plan?.status === "scheduled") throw progressionError("Cancel scheduled promotion before changing the class levels.", 409);
      school.classNaming = normalizeClassNaming(body.classNaming);
      recordAudit(store, principal, "school.class_naming.updated", schoolId, school.classNaming);
    } else if (body.action === "move") {
      const student = members.find((member) => member.membershipId === body.membershipId && member.role === "student" && member.status === "active");
      if (!student) throw progressionError("Choose an active student in this school.");
      const from = currentGrade(student);
      if (body.expectedGrade !== from) throw progressionError("The student's class has changed. Refresh and try again.", 409);
      if (!levels.includes(body.to) || from === body.to) throw progressionError("Choose a different level from the school’s class list.");
      if (registryProgression(student.membershipId)) {
        await withSchoolTransaction(schoolId, async (client) => {
          const [live] = await registryProgressionStudents(client, schoolId, true, student.membershipId.slice(registryPrefix.length));
          if (!live || currentGrade(live) !== from || live.gradeChangedAt !== student.gradeChangedAt) throw progressionError("The student's class has changed. Refresh and try again.", 409);
          await updateRegistryGrade(client, schoolId, { membershipId: student.membershipId, from, to: body.to }, now, principal.principalId);
        });
        changeSchoolGrade(student, body.to, now);
      } else {
        changeSchoolGrade(student, body.to, now);
        recordAudit(store, principal, "school.student.grade_changed", schoolId, { membershipId: student.membershipId, from, to: body.to });
      }
    } else if (body.action === "schedule") {
      if (plan?.status === "scheduled") throw progressionError("Cancel the existing schedule before creating a new one.", 409);
      const session = typeof body.session === "string" ? body.session.trim() : "";
      const runAt = body.runAt;
      if (!session || session.length > 80 || !Number.isSafeInteger(runAt) || runAt <= now || runAt > now + 550 * 86400000) {
        throw progressionError("Enter a session name and a future promotion date within the next 18 months.");
      }
      const sessionKey = session.toLowerCase().replace(/\s+/g, " ");
      if (Object.hasOwn(school.completedGradeSessions ?? {}, sessionKey)) throw progressionError("Promotions have already run for this session.", 409);
      const choices = new Map((Array.isArray(body.students) ? body.students : []).map((entry) => [entry?.membershipId, entry]));
      const entries = progressionCandidates(members, levels).filter((entry) => {
        const choice = choices.get(entry.membershipId);
        return choice?.from === entry.from && choice?.to === entry.to && choice?.revision === entry.revision;
      });
      if (!entries.length || entries.length !== choices.size) throw progressionError("The selected placements have changed. Refresh and review the list before scheduling.", 409);
      school.gradeProgression = { id: randomUUID(), session, sessionKey, status: "scheduled", runAt, entries };
      recordAudit(store, principal, "school.grade_progression.scheduled", schoolId, { session, runAt, count: entries.length });
    } else if (body.action === "cancel") {
      if (plan?.status !== "scheduled" || plan.id !== body.planId) throw progressionError("This schedule is no longer active.", 409);
      plan.status = "cancelled";
      recordAudit(store, principal, "school.grade_progression.cancelled", schoolId, { session: plan.session });
    } else throw progressionError("Unknown class progression action.");
    return progressionView(school, members);
  });
}

let gradeProgressionRunning = false;
export async function runDueSchoolGradeProgression() {
  if (gradeProgressionRunning) return;
  gradeProgressionRunning = true;
  try {
    const store = await ensureStore();
    const now = Date.now();
    const actor = { principalId: "system:grade-progression", email: "" };
    for (const school of Object.values(store.schools)) {
      const plan = school.gradeProgression;
      if (plan?.status !== "scheduled" || plan.runAt > now || school.archivedAt) continue;
      try { await requireProgressionLicence(school); } catch { continue; }
      if (school.gradeProgression !== plan || plan.status !== "scheduled" || school.archivedAt) continue;
      executingProgressions.add(school.id);
      try {
      const levels = normalizeClassNaming(school.classNaming).names;
      const registryEntries = plan.entries.filter((entry) => registryProgression(entry.membershipId));
      const registryPromoted = registryEntries.length ? await withSchoolTransaction(school.id, async (client) => {
        const students = await registryProgressionStudents(client, school.id, true);
        const applied = new Set(students.filter((student) => student.appliedRun === plan.id).map((student) => student.membershipId));
        const changes = [];
        applyScheduledProgression({ ...plan, entries: registryEntries }, students, levels, now, (entry) => changes.push(entry));
        for (const entry of changes) await updateRegistryGrade(client, school.id, entry, now, actor.principalId, plan.session, plan.id);
        return registryEntries.filter((entry) => applied.has(entry.membershipId)).length + changes.length;
      }) : 0;
      if (applyScheduledProgression(plan, membershipsForSchool(store, school.id), levels, now, ({ membershipId, from, to }) => {
        recordAudit(store, actor, "school.student.grade_changed", school.id, { membershipId, from, to, session: plan.session });
      })) {
        plan.promoted += registryPromoted;
        plan.skipped -= registryPromoted;
        school.completedGradeSessions = { ...school.completedGradeSessions, [plan.sessionKey]: now };
        recordAudit(store, actor, "school.grade_progression.completed", school.id, { session: plan.session, promoted: plan.promoted, skipped: plan.skipped });
        await persistStore(store);
      }
      } finally { executingProgressions.delete(school.id); }
    }
  } finally { gradeProgressionRunning = false; }
}

export async function updateSchoolCurriculum(principal, schoolId, curriculum) {
  return mutateStore(async (store) => {
    requireSchoolAdmin(store, schoolId, principal);
    const school = requireActiveSchoolLicence(store, schoolId);
    await requireAcademicPackage(schoolId, "academic.school");
    const nextCurricula = Array.from(new Set(
      (Array.isArray(curriculum) ? curriculum : [curriculum])
        .map((item) => String(item ?? "").trim().slice(0, 120))
        .filter(Boolean)
    )).slice(0, 8);
    if (!nextCurricula.length) throw Object.assign(new Error("Choose or enter at least one school curriculum."), { statusCode: 400 });
    school.curricula = nextCurricula;
    school.curriculum = nextCurricula.join(" + ");
    recordAudit(store, principal, "school.curriculum.updated", schoolId, { curricula: nextCurricula });
    return buildSchoolSummary(store, school);
  });
}

export async function inviteSchoolMember(principal, schoolId, email, role) {
  return mutateStore(async (store) => {
    requireSchoolAdmin(store, schoolId, principal);
    if (role === "school_admin") requireInstitutionalOwner(store, schoolId, principal);
    const school = requireActiveSchoolLicence(store, schoolId);
    await requireAcademicPackage(schoolId, "academic.school");
    const normalizedEmail = String(email ?? "").trim().toLowerCase();
    if (!normalizedEmail.includes("@") || !["school_admin", "teacher", "student"].includes(role)) {
      throw new Error("A valid email and school role are required.");
    }
    ensureSeatAvailable(store, school, role);
    const invitationCode = generateCode(new Set(Object.keys(store.invitations)), 10);
    const expiresAt = Date.now() + 14 * 24 * 60 * 60 * 1000;
    store.invitations[invitationCode] = {
      invitationCode,
      schoolId,
      email: normalizedEmail,
      role,
      expiresAt,
      createdAt: Date.now(),
      createdByPrincipalId: principal.principalId,
    };
    recordAudit(store, principal, "school.member.invited", schoolId, { email: normalizedEmail, role });
    return { invitationCode, expiresAt, email: normalizedEmail, role, schoolName: school.name };
  });
}

export async function enrolInSchool(principal, payload) {
  return mutateStore(async (store) => {
    const code = String(payload.schoolCode ?? "").trim().toUpperCase();
    const school = Object.values(store.schools).find((entry) => entry.schoolCode === code);
    if (!school) throw new Error("School code not found.");
    requireActiveSchoolLicence(store, school.id);
    await requireAcademicPackage(school.id, "academic.school");
    const invitationCode = String(payload.invitationCode ?? "").trim().toUpperCase();
    const invitation = invitationCode ? store.invitations[invitationCode] : null;
    const role = invitation?.role ?? (payload.role === "teacher" ? "teacher" : "student");
    if (invitation) {
      if (invitation.schoolId !== school.id || invitation.expiresAt <= Date.now()) {
        throw new Error("This school invitation is invalid or expired.");
      }
      if (invitation.email && principal.email !== invitation.email) {
        throw new Error("Sign in with the email address that received this school invitation.");
      }
    } else if (!school.enrolmentOpen || school.enrolmentMode === "individual_codes") {
      throw new Error("This school requires a unique individual invitation code.");
    }
    if (payload.appVariant && !school.licence.allowedVariants.includes(payload.appVariant)) {
      throw new Error("This Quiks variant is not included in the school's licence.");
    }
    const existing = Object.values(store.memberships).find(
      (membership) => membership.schoolId === school.id && membershipMatchesPrincipal(membership, principal)
    );
    ensureSeatAvailable(store, school, role, existing?.membershipId);
    const profileData = validateProfileData(school, role === "school_admin" ? "teacher" : role, payload.profileData, principal);
    if (role === "student" && existing?.gradeChangedAt && currentGrade(existing)) profileData.grade = currentGrade(existing);
    const now = Date.now();
    const membership = existing ?? {
      membershipId: randomUUID(),
      schoolId: school.id,
      createdAt: now,
    };
    Object.assign(membership, {
      principalId: principal.principalId,
      email: principal.email,
      displayName: String(profileData.fullName ?? principal.name),
      role,
      status: invitation ? "active" : "pending",
      appVariant: payload.appVariant,
      profileData,
      ...(invitation ? { joinedAt: now } : {}),
    });
    store.memberships[membership.membershipId] = membership;
    if (invitation) delete store.invitations[invitationCode];
    recordAudit(store, principal, "school.enrolment.submitted", school.id, { role, status: membership.status });
    return {
      membership: buildMembership(store, membership),
      entitlement: buildEntitlement(store, membership, payload.appVariant ?? "children") ?? {
        schoolId: school.id,
        schoolName: school.name,
        role,
        active: false,
        expiresAt: new Date(school.licence.endAt).toISOString(),
        allowedVariants: school.licence.allowedVariants,
        reason: "not_started",
      },
    };
  });
}

export async function updateMembershipStatus(principal, schoolId, membershipId, status) {
  return mutateStore(async (store) => {
    requireSchoolAdmin(store, schoolId, principal);
    const school = requireActiveSchoolLicence(store, schoolId);
    await requireAcademicPackage(schoolId, "academic.school");
    const membership = store.memberships[membershipId];
    if (!school || !membership || membership.schoolId !== schoolId) throw new Error("School membership not found.");
    if (!['invited', 'pending', 'active', 'suspended'].includes(status)) throw new Error("Invalid membership status.");
    const institutionalOwner = getInstitutionalOwnerMembership(store, schoolId);
    if (institutionalOwner?.membershipId === membershipId && status !== "active") {
      throw Object.assign(new Error("The School Owner account cannot be suspended."), { statusCode: 409 });
    }
    if (status === "active") ensureSeatAvailable(store, school, membership.role, membershipId);
    membership.status = status;
    if (status === "active" && !membership.joinedAt) membership.joinedAt = Date.now();
    recordAudit(store, principal, "school.membership.updated", schoolId, { membershipId, status });
    return buildMembership(store, membership);
  });
}

export async function updateMembershipRole(principal, schoolId, membershipId, role) {
  return mutateStore(async (store) => {
    requireSchoolAdmin(store, schoolId, principal);
    const school = requireActiveSchoolLicence(store, schoolId);
    await requireAcademicPackage(schoolId, "academic.school");
    const membership = store.memberships[membershipId];
    if (!membership || membership.schoolId !== schoolId) throw Object.assign(new Error("School membership not found."), { statusCode: 404 });
    if (!["school_admin", "teacher", "student"].includes(role)) throw Object.assign(new Error("Choose a valid school role."), { statusCode: 400 });
    const institutionalOwner = getInstitutionalOwnerMembership(store, schoolId);
    if (institutionalOwner?.membershipId === membershipId) throw Object.assign(new Error("The School Owner's primary role cannot be changed."), { statusCode: 409 });
    ensureSeatAvailable(store, school, role, membershipId);
    const previousRole = membership.role;
    membership.role = role;
    recordAudit(store, principal, "school.membership.role.updated", schoolId, { membershipId, previousRole, role });
    return buildMembership(store, membership);
  });
}

export async function getInstitutionalEntitlement(principal, appVariant) {
  const store = await ensureStore();
  const entitlements = Object.values(store.memberships)
    .filter((membership) => membershipMatchesPrincipal(membership, principal))
    .map((membership) => buildEntitlement(store, membership, appVariant))
    .filter(Boolean)
    .sort((left, right) => Number(right.active) - Number(left.active) || new Date(right.expiresAt).getTime() - new Date(left.expiresAt).getTime());
  const entitlement = entitlements[0] ?? null;
  if (!entitlement) return null;
  const academicPackageEntitlements = await getAcademicPackageEntitlements(entitlement.schoolId);
  return { ...entitlement, academicPackages: await listActiveAcademicPackageCodes(entitlement.schoolId), academicPackageEntitlements };
}

export async function getOwnerIssuedIndividualEntitlement(principal) {
  const store = await ensureStore();
  const email = String(principal.email ?? "").trim().toLowerCase();
  if (!email) return null;
  const matches = Object.values(store.individualLicences)
    .filter((licence) => licence.email === email)
    .map(buildIndividualLicence)
    .sort((left, right) => right.endAt - left.endAt);
  const licence = matches.find((entry) => entry.status === "active") ?? matches[0];
  if (!licence) return null;
  return {
    licenceId: licence.licenceId,
    active: licence.status === "active",
    expiresAt: new Date(licence.endAt).toISOString(),
    status: licence.status,
  };
}

export async function assertInstitutionalFeature(principal, schoolId, feature, appVariant) {
  const store = await ensureStore();
  const membership = Object.values(store.memberships).find(
    (entry) => entry.schoolId === schoolId && membershipMatchesPrincipal(entry, principal) && entry.status === "active"
  );
  if (!membership) throw new Error("An active school membership is required.");
  const school = store.schools[schoolId];
  const entitlement = buildEntitlement(store, membership, appVariant);
  if (!entitlement?.active) throw inactiveSchoolEntitlementError(entitlement);
  await requireAcademicPackage(schoolId, "academic.school");
  if (!school.licence.features?.[feature]) throw new Error(`The school licence does not include ${feature}.`);
  return { school, membership, entitlement };
}

export async function assertInstitutionalAcademicPackage(principal, profile, packageCode, appVariant) {
  if (!profile?.schoolId && !profile?.schoolMembershipId) return null;
  const store = await ensureStore();
  const membership = Object.values(store.memberships).find((entry) =>
    entry.status === "active" && membershipMatchesPrincipal(entry, principal) &&
    (profile.schoolMembershipId ? entry.membershipId === profile.schoolMembershipId : entry.schoolId === profile.schoolId)
  );
  if (!membership) throw Object.assign(new Error("An active school membership is required."), { statusCode: 403 });
  const entitlement = buildEntitlement(store, membership, appVariant);
  if (!entitlement?.active) throw inactiveSchoolEntitlementError(entitlement);
  await requireAcademicPackage(membership.schoolId, packageCode);
  return { school: store.schools[membership.schoolId], membership, entitlement };
}
