import test from "node:test";
import assert from "node:assert/strict";
import { processSchoolResults } from "./school-results.mjs";
import { draftSchoolReportComment } from "./school-report-comment.mjs";
import { schoolResultsRequest } from "./school-results-api.mjs";

function fixture() {
  const now = Date.now();
  return {
    store: {
      submissions: {},
      schoolResults: {
        result: {
          resultId: "result", schoolId: "school", studentMembershipId: "student", studentName: "Student",
          classId: "class", className: "Year 8", activityId: "activity", title: "Fractions Test",
          subject: "Mathematics", type: "test", appVariant: "teens", assessmentMode: "standard",
          score: 78, submittedAt: now, teacherSubmittedAt: now, attemptNumber: 1,
          scoreSource: "server_calculated", gradingStatus: "finalized",
        },
      },
    },
    scope: {
      school: { id: "school", name: "Example School" },
      principal: { principalId: "admin", name: "Administrator" },
      memberships: [{ membershipId: "student", role: "student", status: "active", displayName: "Student", email: "student@example.com", profileData: {} }],
    },
  };
}

test("schools can select and edit a report template that is snapshotted into new reports", () => {
  const { store, scope } = fixture();
  const initial = processSchoolResults(store, "template", scope);
  assert.deepEqual(initial.templates.map((template) => template.templateId), ["classic", "modern", "compact"]);
  const modern = { ...initial.templates[1], heading: "Our Progress Report", accentColor: "#336699", showSubmittedDate: false, showClassPosition: true, orientation: "landscape", customFields: [{ fieldId: "position", label: "Class position note", source: "custom", defaultValue: "" }] };
  const saved = processSchoolResults(store, "template-update", scope, { template: modern });
  assert.equal(saved.activeTemplateId, "modern");
  assert.equal(saved.templates[1].heading, "Our Progress Report");
  let report = processSchoolResults(store, "create", scope, { studentMembershipId: "student", title: "First Term", filters: {} }).report;
  assert.equal(report.template.templateId, "modern");
  assert.equal(report.template.heading, "Our Progress Report");
  assert.equal(report.template.orientation, "landscape");
  assert.equal(report.template.showClassPosition, true);
  assert.equal(report.classPosition, 1);
  assert.equal(report.classSize, 1);
  report = processSchoolResults(store, "update", scope, { reportId: report.reportId, revision: report.revision, customFieldValues: { position: "3rd" }, ratingValues: { "learner-habits:attendance": "Excellent" }, adjustments: [] }).report;
  assert.equal(report.customFieldValues.position, "3rd");
  assert.equal(report.ratingValues["learner-habits:attendance"], "Excellent");
});

test("reports calculate class position against comparable students in the same class", () => {
  const { store, scope } = fixture();
  const base = store.schoolResults.result;
  store.schoolResults.second = {
    ...base,
    resultId: "second",
    studentMembershipId: "student-2",
    studentName: "Second Student",
    activityId: "activity-2",
    score: 92,
  };
  scope.memberships.push({ membershipId: "student-2", role: "student", status: "active", displayName: "Second Student", email: "second@example.com", profileData: {} });
  const report = processSchoolResults(store, "create", scope, { studentMembershipId: "student", title: "First Term", filters: {} }).report;
  assert.equal(report.classPosition, 2);
  assert.equal(report.classSize, 2);
});

test("generated report comments can be stored and remain editable", () => {
  const { store, scope } = fixture();
  let report = processSchoolResults(store, "create", scope, { studentMembershipId: "student", title: "First Term", filters: {} }).report;
  report = processSchoolResults(store, "set-generated-comment", scope, { reportId: report.reportId, comment: "A constructive draft.", generatedBy: "ai" }).report;
  assert.equal(report.comment, "A constructive draft.");
  report = processSchoolResults(store, "update", scope, { reportId: report.reportId, revision: report.revision, comment: "Teacher edited this comment.", adjustments: [] }).report;
  assert.equal(report.comment, "Teacher edited this comment.");
});

test("custom report sections support free-text entries, not only ratings", () => {
  const { store, scope } = fixture();
  const initial = processSchoolResults(store, "template", scope);
  const classic = {
    ...initial.templates[0],
    ratingSections: [{
      sectionId: "school-observations", title: "School observations", inputType: "text", scale: [],
      items: [{ itemId: "club", label: "Club participation" }, { itemId: "note", label: "Additional note" }],
    }],
  };
  processSchoolResults(store, "template-update", scope, { template: classic });
  let report = processSchoolResults(store, "create", scope, { studentMembershipId: "student", title: "First Term", filters: {} }).report;
  report = processSchoolResults(store, "update", scope, {
    reportId: report.reportId, revision: report.revision, adjustments: [],
    ratingValues: { "school-observations:club": "Science and robotics club", "school-observations:note": "Shows leadership during group work." },
  }).report;
  assert.equal(report.template.ratingSections[0].inputType, "text");
  assert.equal(report.ratingValues["school-observations:club"], "Science and robotics club");
});

test("creating a report automatically persists the generated teacher comment", async () => {
  const { store, scope } = fixture();
  const result = await schoolResultsRequest(scope.principal, "create", {
    schoolId: scope.school.id, studentMembershipId: "student", title: "First Term", filters: {},
  }, {
    context: async () => scope,
    operation: async (operation, currentScope, payload) => processSchoolResults(store, operation, currentScope, payload),
    generateComment: async () => ({ comment: "The student has shown steady progress.", generatedBy: "ai" }),
  });
  assert.equal(result.report.comment, "The student has shown steady progress.");
  assert.equal(result.report.audit.at(-1).action, "teacher_comment_ai_drafted");
});

test("AI comment drafting sends only score analysis and returns provider text", async () => {
  const originalKey = process.env.OPENAI_API_KEY;
  const originalModel = process.env.OPENAI_MODEL;
  const originalReasoningEffort = process.env.OPENAI_REASONING_EFFORT;
  process.env.OPENAI_API_KEY = "test-key";
  delete process.env.OPENAI_MODEL;
  delete process.env.OPENAI_REASONING_EFFORT;
  const fetcher = async (_url, request) => {
    const body = JSON.parse(request.body);
    assert.equal(body.store, false);
    assert.equal(body.model, "gpt-6-luna");
    assert.deepEqual(body.reasoning, { effort: "low" });
    assert.ok(!body.input.includes("student@example.com"));
    return { ok: true, json: async () => ({ output_text: "The student has made good progress and should continue practising fractions." }) };
  };
  const result = await draftSchoolReportComment({ average: 78, rows: [{ subject: "Mathematics", title: "Fractions", type: "test", adjustedScore: 78 }], email: "student@example.com" }, fetcher);
  assert.equal(result.generatedBy, "ai");
  assert.match(result.comment, /good progress/);
  if (originalKey === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = originalKey;
  if (originalModel === undefined) delete process.env.OPENAI_MODEL; else process.env.OPENAI_MODEL = originalModel;
  if (originalReasoningEffort === undefined) delete process.env.OPENAI_REASONING_EFFORT; else process.env.OPENAI_REASONING_EFFORT = originalReasoningEffort;
});
