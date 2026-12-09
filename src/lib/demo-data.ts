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

const atOffset = (days: number, hour: number) => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  date.setUTCHours(hour, 0, 0, 0);
  return date.toISOString();
};

export const demoStudents: Student[] = [
  { id: "10000000-0000-4000-8000-000000000001", full_name: "Emma Smith", email: "emma@example.com", timezone: "Europe/London", preferred_language: "English", enrollment_date: "2026-07-03", active: true, internal_notes: "Enjoys visual projects and creative challenges." },
  { id: "10000000-0000-4000-8000-000000000002", full_name: "Noah Williams", email: "noah@example.com", timezone: "Europe/London", preferred_language: "English", enrollment_date: "2026-08-12", active: true },
  { id: "10000000-0000-4000-8000-000000000003", full_name: "Sophia Brown", email: "sophia@example.com", timezone: "Europe/Berlin", preferred_language: "English", enrollment_date: "2026-09-06", active: true },
  { id: "10000000-0000-4000-8000-000000000004", full_name: "Liam Johnson", email: "liam@example.com", timezone: "America/New_York", preferred_language: "English", enrollment_date: "2026-10-19", active: true },
];

export const demoCourses: Course[] = [
  { id: "a0000000-0000-4000-8000-000000000001", name: "Python Foundations", description: "Build confident problem-solving skills through creative Python projects.", category: "Programming", difficulty_level: "Beginner", estimated_hours: 32, active: true, color: "emerald" },
  { id: "a0000000-0000-4000-8000-000000000002", name: "Scratch Programming", description: "Learn coding foundations through stories, games, and animation.", category: "Programming", difficulty_level: "Beginner", estimated_hours: 20, active: true, color: "amber" },
  { id: "a0000000-0000-4000-8000-000000000003", name: "Web Development", description: "Design and build responsive websites with HTML, CSS, and JavaScript.", category: "Web", difficulty_level: "Intermediate", estimated_hours: 40, active: true, color: "blue" },
  { id: "a0000000-0000-4000-8000-000000000004", name: "Roblox Studio", description: "Create imaginative Roblox worlds and script game mechanics with Lua.", category: "Game development", difficulty_level: "Intermediate", estimated_hours: 28, active: true, color: "violet" },
  { id: "a0000000-0000-4000-8000-000000000005", name: "Artificial Intelligence", description: "Explore machine learning ideas through practical, age-appropriate projects.", category: "Technology", difficulty_level: "Advanced", estimated_hours: 24, active: true, color: "rose" },
];

export const demoLessons: Lesson[] = [
  { id: "30000000-0000-4000-8000-000000000001", student_id: demoStudents[0]!.id, course_id: demoCourses[0]!.id, scheduled_start_at: atOffset(1, 15), scheduled_end_at: atOffset(1, 16), status: "upcoming", meeting_link: "https://meet.jit.si/itland-learning" },
  { id: "30000000-0000-4000-8000-000000000002", student_id: demoStudents[1]!.id, course_id: demoCourses[2]!.id, scheduled_start_at: atOffset(2, 17), scheduled_end_at: atOffset(2, 18), status: "upcoming", meeting_link: "https://meet.jit.si/itland-learning" },
  { id: "30000000-0000-4000-8000-000000000003", student_id: demoStudents[2]!.id, course_id: demoCourses[1]!.id, scheduled_start_at: atOffset(3, 16), scheduled_end_at: atOffset(3, 17), status: "upcoming" },
  { id: "30000000-0000-4000-8000-000000000004", student_id: demoStudents[3]!.id, course_id: demoCourses[3]!.id, scheduled_start_at: atOffset(4, 14), scheduled_end_at: atOffset(4, 15), status: "upcoming" },
  { id: "30000000-0000-4000-8000-000000000005", student_id: demoStudents[0]!.id, course_id: demoCourses[0]!.id, scheduled_start_at: atOffset(-2, 15), scheduled_end_at: atOffset(-2, 16), status: "conducted" },
  { id: "30000000-0000-4000-8000-000000000006", student_id: demoStudents[1]!.id, course_id: demoCourses[2]!.id, scheduled_start_at: atOffset(-3, 17), scheduled_end_at: atOffset(-3, 18), status: "conducted" },
  { id: "30000000-0000-4000-8000-000000000007", student_id: demoStudents[2]!.id, course_id: demoCourses[1]!.id, scheduled_start_at: atOffset(-4, 16), scheduled_end_at: atOffset(-4, 17), status: "conducted" },
  { id: "30000000-0000-4000-8000-000000000008", student_id: demoStudents[3]!.id, course_id: demoCourses[3]!.id, scheduled_start_at: atOffset(-5, 14), scheduled_end_at: atOffset(-5, 15), status: "cancelled", changed_by_role: "parent" },
];

export const demoParents = [
  { id: "20000000-0000-4000-8000-000000000001", full_name: "David Smith", email: "david@example.com", phone: "+44 7700 900101", children: [demoStudents[0]!, demoStudents[3]!], preferred_language: "English", active: true },
  { id: "20000000-0000-4000-8000-000000000002", full_name: "Olivia Williams", email: "olivia@example.com", phone: "+44 7700 900102", children: [demoStudents[1]!], preferred_language: "English", active: true },
  { id: "20000000-0000-4000-8000-000000000003", full_name: "James Brown", email: "james@example.com", phone: "+44 7700 900103", children: [demoStudents[2]!], preferred_language: "English", active: true },
];

export const balances: Record<string, number> = {
  [demoStudents[0]!.id]: 3,
  [demoStudents[1]!.id]: 2,
  [demoStudents[2]!.id]: 8,
  [demoStudents[3]!.id]: 6,
};

export const courseProgress: Record<string, number> = {
  [demoStudents[0]!.id]: 68,
  [demoStudents[1]!.id]: 45,
  [demoStudents[2]!.id]: 82,
  [demoStudents[3]!.id]: 36,
};

export function studentName(id: string) {
  return demoStudents.find((student) => student.id === id)?.full_name ?? "Student";
}

export function courseName(id: string) {
  return demoCourses.find((course) => course.id === id)?.name ?? "Course";
}

export function initials(name: string) {
  return name.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase();
}
