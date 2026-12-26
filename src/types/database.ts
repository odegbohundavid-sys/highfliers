export type UserRole = "participant" | "admin";
export type ParticipantStatus = "green" | "amber" | "red";
export type GoalStatus = "active" | "completed" | "paused";
export type MissType = "study" | "session" | "check_in";
export type NotificationType = "info" | "reminder" | "alert" | "success";
export type AttendanceStatus = "present" | "absent" | "excused" | "late";

export interface ApprovedEmail {
  id: string;
  email: string;
  role: UserRole;
  full_name: string | null;
  cohort: number;
  is_active: boolean;
  added_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserRecord {
  id: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  must_change_password: boolean;
  created_at: string;
  updated_at: string;
}

export interface Testimonial {
  id: string;
  name: string;
  department_or_level: string;
  quote: string;
  photo_path: string | null;
  consent_confirmed: boolean;
  is_published: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface GradeScaleEntry {
  grade: string;
  points: number;
  min_score: number;
  max_score: number;
}

export type ApplicationStatus =
  | "pending"
  | "shortlisted"
  | "accepted"
  | "rejected";

export type RepeatedCoursePolicy = "latest_replaces" | "all_attempts_count";
export type ResultVerificationStatus =
  | "pending"
  | "verified"
  | "needs_correction";

export interface ProgramSetting {
  id: number;
  whatsapp_group_link: string | null;
  grade_scale: GradeScaleEntry[] | null;
  repeated_course_policy: RepeatedCoursePolicy;
  registration_cohort: number;
  registration_is_open: boolean;
  registration_opens_at: string | null;
  registration_closes_at: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface RegistrationStatus {
  cohort: number;
  is_open: boolean;
  opens_at: string | null;
  closes_at: string | null;
  currently_open: boolean;
}

export interface ResultCourseEntry {
  code: string;
  title?: string;
  units: number;
  grade: string;
  is_repeated?: boolean;
}

export interface SemesterResult {
  id: string;
  user_id: string;
  semester_label: string;
  level: number;
  courses: ResultCourseEntry[];
  result_file_path: string | null;
  result_file_name: string | null;
  result_file_size_bytes: number | null;
  matches_upload_confirmed: boolean;
  consent_confirmed: boolean;
  verification_status: ResultVerificationStatus;
  verified_by: string | null;
  verified_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ResultComment {
  id: string;
  semester_result_id: string;
  user_id: string;
  author_id: string | null;
  comment: string;
  created_at: string;
  updated_at: string;
}

export interface Application {
  id: string;
  cohort: number;
  full_name: string;
  email: string;
  phone_whatsapp: string;
  school: string;
  matric_number: string;
  faculty: string;
  department: string;
  level: number;
  cgpa: number | null;
  courses_needing_help: string;
  program_expectations: string;
  main_challenge: string;
  commits_12h_80pct: boolean;
  data_consent: boolean;
  status: ApplicationStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CourseTarget {
  code: string;
  title?: string;
  units: number;
  target_grade: string;
  actual_grade?: string | null;
  is_repeated?: boolean;
  allocated_weekly_hours?: number;
}

export interface StudyDaySlot {
  day:
    | "Monday"
    | "Tuesday"
    | "Wednesday"
    | "Thursday"
    | "Friday"
    | "Saturday"
    | "Sunday";
  enabled: boolean;
  start_time: string;
  end_time: string;
}

export interface Profile {
  id: string;
  user_id: string;
  full_name: string;
  school: string | null;
  faculty: string | null;
  department: string | null;
  level: number | null;
  phone_number: string | null;
  whatsapp_number: string | null;
  cohort: number;
  status: ParticipantStatus;
  programme_total_units: number | null;
  target_cgpa: number | null;
  results_consent_confirmed: boolean;
  onboarding_completed: boolean;
  onboarding_step: number;
  seat_accepted_at: string | null;
  data_consent_at: string | null;
  notifications_enabled: boolean;
  pwa_installed_acknowledged: boolean;
  whatsapp_joined_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Goal {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  target_metric: string | null;
  target_cgpa: number | null;
  target_gpa: number | null;
  current_cgpa: number | null;
  completed_units: number | null;
  registration_form_path: string | null;
  courses: CourseTarget[];
  contract_signed_name: string | null;
  contract_signed_at: string | null;
  week_number: number | null;
  status: GoalStatus;
  target_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface StudyPlan {
  id: string;
  user_id: string;
  week_number: number | null;
  title: string;
  planned_hours: number;
  schedule: Record<string, unknown>;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface StudyLog {
  id: string;
  user_id: string;
  study_plan_id: string | null;
  log_date: string;
  duration_minutes: number;
  course_or_topic: string;
  notes: string | null;
  completed: boolean;
  created_at: string;
  updated_at: string;
}

export interface RestDay {
  id: string;
  user_id: string;
  rest_date: string;
  reason: string | null;
  created_at: string;
}

export interface Miss {
  id: string;
  user_id: string;
  missed_date: string;
  miss_type: MissType;
  reason: string | null;
  resolved: boolean;
  resolved_at: string | null;
  recorded_by: string | null;
  created_at: string;
}

export interface Notification {
  id: string;
  user_id: string;
  title: string;
  body: string;
  type: NotificationType;
  is_read: boolean;
  read_at: string | null;
  link: string | null;
  dedupe_key: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface PushSubscriptionRecord {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  created_at: string;
}

export interface Review {
  id: string;
  user_id: string;
  reviewer_id: string | null;
  week_number: number;
  rating: number | null;
  hours_achieved: number;
  work_completed: string | null;
  next_week_tasks: string[];
  summary: string | null;
  mentor_feedback: string | null;
  status: ParticipantStatus;
  submitted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Session {
  id: string;
  title: string;
  description: string | null;
  week_number: number | null;
  scheduled_at: string;
  duration_minutes: number;
  meeting_link: string | null;
  host_name: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Attendance {
  id: string;
  session_id: string;
  user_id: string;
  status: AttendanceStatus;
  check_in_at: string | null;
  notes: string | null;
  marked_by: string | null;
  created_at: string;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  is_pinned: boolean;
  published_at: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export type ResourceType = "pdf" | "docx" | "pptx" | "audio" | "link";
export type ResourceStatus = "pending" | "approved" | "rejected";

export interface Resource {
  id: string;
  title: string;
  description: string | null;
  category: string;
  course_or_topic: string | null;
  resource_type: ResourceType;
  url: string | null;
  file_path: string | null;
  file_name: string | null;
  file_size_bytes: number | null;
  mime_type: string | null;
  uploader_name: string | null;
  status: ResourceStatus;
  rights_confirmed: boolean;
  reviewed_by: string | null;
  reviewed_at: string | null;
  week_number: number | null;
  is_published: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}
