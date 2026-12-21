export const PARENT_CHANGE_WINDOW_MS = 24 * 60 * 60 * 1000;

export function canParentChangeLesson(startAt: string | Date, now = new Date()) {
  const start = startAt instanceof Date ? startAt : new Date(startAt);
  return start.getTime() - now.getTime() >= PARENT_CHANGE_WINDOW_MS;
}

export function lessonsOverlap(
  first: { startAt: string | Date; endAt: string | Date },
  second: { startAt: string | Date; endAt: string | Date },
) {
  const firstStart = new Date(first.startAt).getTime();
  const firstEnd = new Date(first.endAt).getTime();
  const secondStart = new Date(second.startAt).getTime();
  const secondEnd = new Date(second.endAt).getTime();
  return firstStart < secondEnd && firstEnd > secondStart;
}

export function reportCycle(conductedLessons: number) {
  const completedCycles = Math.floor(conductedLessons / 5);
  const progress = conductedLessons % 5;
  return {
    completedCycles,
    progress,
    remaining: progress === 0 ? 5 : 5 - progress,
    reportDue: conductedLessons > 0 && progress === 0,
  };
}

export function remainingPackageLessons(transactions: number[]) {
  return transactions.reduce((total, amount) => total + amount, 0);
}

export function effectiveLessonStatus(
  status: "upcoming" | "conducted" | "cancelled" | "rescheduled" | "pending",
  endAt: string | Date,
  now = new Date(),
) {
  if (status === "upcoming" && new Date(endAt).getTime() < now.getTime()) return "pending";
  return status;
}
