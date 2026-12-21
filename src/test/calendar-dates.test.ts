import { expect,it } from 'vitest';
import { recurrenceDates,zonedLessonStart,calendarDays,moveCalendar } from '@/lib/calendar-dates';
it('anchors every second Monday to the starting week',()=>{expect(recurrenceDates('2026-12-07','2027-01-04',1,2)).toEqual(['2026-12-07','2026-12-21','2027-01-04']);});
it('keeps local recurring time across daylight saving changes',()=>{expect(zonedLessonStart('2027-03-22','16:00','Europe/London')).toBe('2027-03-22T16:00:00.000Z');expect(zonedLessonStart('2027-03-29','16:00','Europe/London')).toBe('2027-03-29T15:00:00.000Z');});
it('uses one day, seven days, a month grid, and a 30-day agenda',()=>{expect(calendarDays('2026-12-04','Day')).toHaveLength(1);expect(calendarDays('2026-12-04','Week')).toHaveLength(7);expect(calendarDays('2026-12-04','Month')).toHaveLength(42);expect(calendarDays('2026-12-04','Agenda')).toHaveLength(30);expect(moveCalendar('2026-12-04','Month',1)).toBe('2027-01-04');});
