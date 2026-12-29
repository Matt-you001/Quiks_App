import { Platform } from "react-native";
import * as Print from "expo-print";
import { reportSheetHtml } from "./school-report-print";
import type { SchoolReportPrintSheet } from "../types/school-results";

export async function printSchoolReport(report: SchoolReportPrintSheet) {
  const html = reportSheetHtml(report);
  if (Platform.OS !== "web") {
    await Print.printAsync({ html });
    return;
  }
  const preview = window.open("", "_blank");
  if (!preview) throw new Error("Allow pop-ups for Quiks to open the report for printing or saving as PDF.");
  preview.opener = null;
  preview.document.open();
  preview.document.write(html.replace("</body>", '<button type="button" onclick="window.print()" style="position:fixed;right:18px;bottom:18px;padding:12px">Print / Save as PDF</button></body>'));
  preview.document.close();
  preview.focus();
}
