import { addDays, addMonths, format, startOfMonth, startOfWeek } from 'date-fns';
import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';
export type CalendarView = 'Day' | 'Week' | 'Month' | 'Agenda';
export const calendarDate = (value: string | Date, timezone: string) => formatInTimeZone(value, timezone, 'yyyy-MM-dd');
export const localDate = (value: string) => new Date(`${value}T12:00:00`);
export const shiftDate = (value: string, days: number) => format(addDays(localDate(value), days), 'yyyy-MM-dd');
export function moveCalendar(value: string, view: CalendarView, direction: number) {
  return view === 'Month' ? format(addMonths(localDate(value), direction), 'yyyy-MM-dd') : shiftDate(value, direction * (view === 'Day' ? 1 : view === 'Week' ? 7 : 30));
}
export function calendarDays(value: string, view: CalendarView) {
  const date = localDate(value);
  const start = view === 'Month' ? startOfWeek(startOfMonth(date), { weekStartsOn: 1 }) : view === 'Week' ? startOfWeek(date, { weekStartsOn: 1 }) : date;
  return Array.from({ length: view === 'Month' ? 42 : view === 'Week' ? 7 : view === 'Day' ? 1 : 30 }, (_, i) => format(addDays(start, i), 'yyyy-MM-dd'));
}
export const zonedLessonStart = (date: string, time: string, timezone: string) => fromZonedTime(`${date}T${time}:00`, timezone).toISOString();
export function recurrenceDates(start: string, end: string, weekday: number, interval: number) {
  const anchor = startOfWeek(localDate(start), { weekStartsOn: 1 });
  const result: string[] = [];
  for (let date = localDate(start); date <= localDate(end); date = addDays(date, 1)) {
    const day = date.getDay() || 7;
    const weeks = Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(anchor.getFullYear(), anchor.getMonth(), anchor.getDate())) / 604800000);
    if (day === weekday && weeks % interval === 0) result.push(format(date, 'yyyy-MM-dd'));
  }
  return result;
}
