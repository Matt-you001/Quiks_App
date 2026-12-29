import type { SchoolReportPrintSheet, SchoolReportTemplate } from "../types/school-results";

export const defaultReportTemplate: SchoolReportTemplate = {
  templateId: "classic", name: "Classic",
  heading: "Student Academic Report", accentColor: "#0E5C63",
  footerNote: "Please contact the school if you have questions about this report.",
  showClass: true, showStudentClass: true, showAdmissionNumber: true, showActivityType: false, showSubmittedDate: false,
  showCalculation: true, showTeacherComment: true, showSignatures: true, showAverage: true, showClassPosition: false,
  orientation: "portrait", customFields: [], ratingSections: [],
};

export function escapeHtml(value: unknown) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[character]!);
}

export function ordinal(value: number) {
  const remainder100 = value % 100;
  if (remainder100 >= 11 && remainder100 <= 13) return `${value}th`;
  if (value % 10 === 1) return `${value}st`;
  if (value % 10 === 2) return `${value}nd`;
  if (value % 10 === 3) return `${value}rd`;
  return `${value}th`;
}

export function resolveReportTemplateField(report: SchoolReportPrintSheet, field: SchoolReportTemplate["customFields"][number]) {
  if (field.source === "average") return `${report.average}%`;
  if (field.source === "studentName") return report.studentName;
  if (field.source === "class") return report.studentClassName ?? "";
  if (field.source === "admissionNumber") return report.studentAdmissionNumber ?? "";
  if (field.source === "reportTitle") return report.title;
  return report.customFieldValues?.[field.fieldId] ?? field.defaultValue;
}

export function reportSheetHtml(report: SchoolReportPrintSheet) {
  const template = { ...defaultReportTemplate, ...report.template };
  const headers = ["Subject", "Activity", ...(template.showClass ? ["Class"] : []), ...(template.showActivityType ? ["Type"] : []), ...(template.showSubmittedDate ? ["Date"] : []), "Report mark"];
  const rows = report.rows.map((row) => `<tr><td>${escapeHtml(row.subject)}</td><td>${escapeHtml(row.title)}</td>${template.showClass ? `<td>${escapeHtml(row.className)}</td>` : ""}${template.showActivityType ? `<td>${escapeHtml(row.type)}</td>` : ""}${template.showSubmittedDate ? `<td>${escapeHtml(row.submittedAt != null ? new Date(row.submittedAt).toLocaleDateString() : "")}</td>` : ""}<td>${escapeHtml(row.adjustedScore ?? row.score)}%</td></tr>`).join("");
  const customFields = template.customFields.length ? `<div class="additional-fields">${template.customFields.map((field) => `<div><strong>${escapeHtml(field.label)}:</strong> ${escapeHtml(resolveReportTemplateField(report, field) ?? "")}</div>`).join("")}</div>` : "";
  const ratingSections = template.ratingSections.map((section) => `<section class="ratings"><h3>${escapeHtml(section.title)}</h3><table><thead><tr><th>Item</th><th>Entry</th></tr></thead><tbody>${section.items.map((item) => `<tr><td>${escapeHtml(item.label)}</td><td>${escapeHtml(report.ratingValues?.[`${section.sectionId}:${item.itemId}`] ?? "")}</td></tr>`).join("")}</tbody></table></section>`).join("");
  const signature = (name: string | undefined, label: string) => `<div class="signature"><div class="line">${escapeHtml(name || "")}</div><strong>${escapeHtml(label)}</strong><div>Date: __________________</div></div>`;
  const logo = template.logoDataUrl && /^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(template.logoDataUrl)
    ? `<div class="school-logo"><img src="${escapeHtml(template.logoDataUrl)}" alt="${escapeHtml(template.logoAltText || "School logo")}"></div>`
    : report.reportId === "sample-report" ? `<div class="school-logo-placeholder"><strong>School Logo</strong><span>Upload your school logo in the template setup</span></div>` : "";
  const classPosition = template.showClassPosition
    ? ` &nbsp; <strong>Class Position:</strong> ${report.classPosition && report.classSize ? `${escapeHtml(ordinal(report.classPosition))} of ${escapeHtml(report.classSize)}` : "Not available"}`
    : "";
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(report.title)}</title><style>
    @page{size:A4 ${template.orientation === "landscape" ? "landscape" : "portrait"};margin:18mm}:root{--accent:${/^#[0-9a-f]{6}$/i.test(template.accentColor) ? template.accentColor : defaultReportTemplate.accentColor}}body{font-family:Arial,sans-serif;color:#183c48;font-size:12px;border-top:7px solid var(--accent);padding-top:16px}h1,h2{text-align:center;margin:4px}h1{color:var(--accent)}.school-logo{text-align:center;margin:0 auto 8px}.school-logo img{display:inline-block;max-width:110px;max-height:90px;object-fit:contain}.school-logo-placeholder{width:120px;height:76px;margin:0 auto 10px;border:2px dashed #8aa1aa;border-radius:8px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;color:#587180;gap:5px}.school-logo-placeholder span{font-size:9px;line-height:1.2;padding:0 6px}.report-heading{text-transform:uppercase;letter-spacing:1px}.meta{text-align:center;margin:12px 0 22px}table{width:100%;border-collapse:collapse;margin:18px 0}th,td{border:1px solid #8aa1aa;padding:8px;text-align:left}th{background:#eaf4f6;color:var(--accent)}.average{font-size:16px;font-weight:bold;color:var(--accent)}.additional-fields{display:grid;grid-template-columns:repeat(2,1fr);gap:8px 28px;border:1px solid #8aa1aa;padding:12px;margin:16px 0}.ratings{break-inside:avoid}.ratings h3{color:var(--accent);margin-bottom:0}.ratings table{margin-top:8px}.comment{border:1px solid #8aa1aa;min-height:60px;padding:10px;line-height:1.5}.signatures{display:flex;gap:50px;margin-top:60px}.signature{flex:1;text-align:center}.line{border-bottom:1px solid #183c48;min-height:24px;margin-bottom:7px}.footer{margin-top:40px;text-align:center;color:#587180;font-size:10px}@media print{button{display:none}}
  </style></head><body>${logo}<h1>${escapeHtml(report.schoolName)}</h1><h2 class="report-heading">${escapeHtml(template.heading)}</h2><h2>${escapeHtml(report.title)}</h2><div class="meta"><strong>Student:</strong> ${escapeHtml(report.studentName)}${template.showStudentClass && report.studentClassName ? ` &nbsp; <strong>Class:</strong> ${escapeHtml(report.studentClassName)}` : ""}${template.showAdmissionNumber && report.studentAdmissionNumber ? ` &nbsp; <strong>Admission No:</strong> ${escapeHtml(report.studentAdmissionNumber)}` : ""}${classPosition}</div>
  <table><thead><tr>${headers.map((header) => `<th>${escapeHtml(header)}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table>
  ${template.showAverage ? `<p class="average">Average: ${escapeHtml(report.average)}%</p>` : ""}${template.showCalculation ? `<p>${escapeHtml(report.calculation)}</p>` : ""}${customFields}${ratingSections}${template.showTeacherComment ? `<h3>Teacher's comment</h3><div class="comment">${escapeHtml(report.comment || "No additional comment.")}</div>` : ""}
  ${template.showSignatures ? `<div class="signatures">${signature(report.teacherName, "Class Teacher's signature")}${signature(report.principalName, "Principal / Head Teacher's signature")}</div>` : ""}${template.footerNote ? `<div class="footer">${escapeHtml(template.footerNote)}</div>` : ""}</body></html>`;
}
