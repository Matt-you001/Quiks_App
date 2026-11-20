export interface SchoolClassRecord {
  classId: string;
  className: string;
  appVariant: "children" | "teens" | "uni";
  subjectId: string | null;
  subjectName: string | null;
  classCode: string | null;
  teacherAccessCode: string | null;
  teacherName: string;
  codePolicy: "shared" | "teacher_generated";
  awaitingTeacher: boolean;
  studentCount: number;
  activityCount: number;
  noteCount: number;
}
export interface SchoolClassDetails {
  classroom: SchoolClassRecord;
  members: { membershipId: string; name: string; role: string; status: string }[];
  activities: { id: string; title: string; subjectName: string; type: string; questionCount: number; questions: import("./app").Question[]; administratorReviewRequired?: boolean; reviewStatus?: import("./app").ClassroomActivityReviewStatus; reviewComment?: string; reviewRequestedAt?: number; reviewedAt?: number; reviewerName?: string }[];
  results: { resultId: string; activityId: string; studentMembershipId: string; studentName: string; score: number; submittedAt: number; teacherSubmittedAt?: number; schoolRecordedAt?: number; attemptNumber: number; type: string; title: string; subject: string; submissionSource?: "teacher_activity" | "teacher_manual" }[];
  notes: import("./app").ClassroomLessonNote[];
  messages: { messageId: string; senderName: string; text: string; createdAt: number }[];
  audit: { action: string; principalId: string; at: number }[];
}
