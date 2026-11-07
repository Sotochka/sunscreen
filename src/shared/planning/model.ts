import { z } from 'zod';
import { Temporal } from '@js-temporal/polyfill';
import { dateSchema } from '../model';
export const timeZone = 'Europe/Kyiv';
export const day = (value: string) =>
  Temporal.PlainDate.from(value.slice(0, 10));
export const shiftDay = (value: string, days: number) =>
  day(value).add({ days }).toString();
export const weekStart = (value: string) =>
  shiftDay(value, 1 - day(value).dayOfWeek);
export const today = () => Temporal.Now.plainDateISO(timeZone).toString();
export const date = dateSchema.refine(
  (s) => s >= '1900-01-01' && s <= '2100-12-31',
  'Оберіть дату між 1900 і 2100 роками.',
);
export function instant(value: string) {
  const local = Temporal.PlainDateTime.from(value);
  const zoned = local.toZonedDateTime(timeZone, { disambiguation: 'earlier' });
  if (!zoned.toPlainDateTime().equals(local))
    throw new Error('Цього часу не існує через перехід на літній час.');
  return zoned.toInstant().epochMilliseconds;
}
const localTime = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
  .refine((s) => {
    try {
      instant(s);
      return date.safeParse(s.slice(0, 10)).success;
    } catch {
      return false;
    }
  }, 'Оберіть дійсні дату й час за Києвом.');
export const detailsObject = z.object({
  title: z.string().trim().min(1).max(200),
  notes: z.string().trim().max(4000).default(''),
  location: z.string().trim().max(300).default(''),
  allDay: z.boolean(),
  start: z.string(),
  end: z.string(),
  assigneeId: z.string().max(100).nullable().default(null),
});
function validSchedule(v: z.infer<typeof detailsObject>) {
  const schema = v.allDay ? date : localTime;
  return (
    schema.safeParse(v.start).success &&
    schema.safeParse(v.end).success &&
    v.end > v.start
  );
}
export const eventDetailsSchema = detailsObject.refine(
  validSchedule,
  'Перевірте початок і кінець події. Час — за Києвом.',
);
export const recurrenceSchema = z
  .object({
    frequency: z.enum(['daily', 'weekly', 'monthly', 'yearly']),
    interval: z.number().int().min(1).max(99).default(1),
    until: date.nullable().default(null),
  })
  .strict();
export const eventSchema = detailsObject
  .extend({ recurrence: recurrenceSchema.nullable().default(null) })
  .refine(validSchedule, 'Перевірте початок і кінець події. Час — за Києвом.')
  .refine(
    (v) => !v.recurrence?.until || v.recurrence.until >= v.start.slice(0, 10),
    'Повторення не може закінчитися раніше початку.',
  );
export type EventDetails = z.infer<typeof eventDetailsSchema>;
export type EventInput = z.infer<typeof eventSchema>;
export type Exceptions = Record<string, Partial<EventDetails> | null>;
export type PlanningEvent = EventInput & {
  id: string;
  version: number;
  exceptions: Exceptions;
};
export type Occurrence = EventInput & {
  eventId: string;
  version: number;
  occurrenceStart: string;
};
export const goalObject = z.object({
  title: z.string().trim().min(1).max(200),
  notes: z.string().trim().max(4000).default(''),
  period: z.enum(['year', 'month', 'week']),
  periodStart: date,
  assigneeId: z.string().max(100).nullable().default(null),
  completed: z.boolean().default(false),
});
export const goalSchema = goalObject.refine(
  (g) =>
    g.period === 'year'
      ? g.periodStart.endsWith('-01-01')
      : g.period === 'month'
        ? g.periodStart.endsWith('-01')
        : weekStart(g.periodStart) === g.periodStart,
  'Оберіть початок року, місяця або тижня.',
);
export type GoalInput = z.infer<typeof goalSchema>;
export type Goal = GoalInput & { id: string; version: number };
export function periodEnd(goal: Pick<GoalInput, 'period' | 'periodStart'>) {
  return day(goal.periodStart)
    .add(
      goal.period === 'year'
        ? { years: 1 }
        : goal.period === 'month'
          ? { months: 1 }
          : { weeks: 1 },
    )
    .subtract({ days: 1 })
    .toString();
}
export type Assignee = { id: string; email: string };
export type PlanningData = { occurrences: Occurrence[]; goals: Goal[] };
export type CalendarView = 'year' | 'month' | 'week';
export function visibleRange(value: string, view: CalendarView) {
  const d = day(value);
  const start =
    view === 'year'
      ? `${d.year}-01-01`
      : view === 'month'
        ? d.with({ day: 1 }).toString()
        : weekStart(value);
  const end =
    view === 'year'
      ? `${d.year}-12-31`
      : view === 'month'
        ? d.with({ day: d.daysInMonth }).toString()
        : shiftDay(start, 6);
  return { start, end };
}
