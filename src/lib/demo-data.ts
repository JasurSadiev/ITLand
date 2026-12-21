export type Student = {
  id: string;
  full_name: string;
  email: string | null;
  phone?: string | null;
  date_of_birth?: string | null;
  profile_id?: string | null;
  timezone: string;
  preferred_language: string;
  enrollment_date: string;
  active: boolean;
  avatar_url?: string | null;
  internal_notes?: string | null;
};

export type Course = {
  id: string;
  name: string;
  description: string;
  category: string;
  difficulty_level: string;
  estimated_hours: number;
  active: boolean;
  color: string;
};

export type Lesson = {
  id: string;
  created_at?: string;
  student_id: string;
  course_id: string;
  scheduled_start_at: string;
  scheduled_end_at: string;
  original_start_at?: string;
  original_end_at?: string;
  status: "upcoming" | "conducted" | "cancelled" | "rescheduled" | "pending";
  changed_by_role?: "admin" | "parent" | "student" | null;
  meeting_link?: string | null;
  notes?: string | null;
  recurring_schedule_id?: string | null;
  recurrence_slot_id?: string | null;
  occurrence_on?: string | null;
};

export function initials(name: string) {
  return name.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase();
}
