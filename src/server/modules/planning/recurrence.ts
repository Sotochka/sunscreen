import { RRule } from 'rrule';
import { Temporal } from '@js-temporal/polyfill';
import {
  day,
  instant,
  shiftDay,
  type EventDetails,
  type PlanningEvent,
  type Occurrence,
} from '../../../shared/planning/model';
export class PlanningError extends Error {
  constructor(
    message: string,
    public status: 400 | 404 | 409 | 422 = 400,
  ) {
    super(message);
  }
}
const floating = (s: string) =>
  new Date(`${s.length === 10 ? s + 'T00:00' : s}:00Z`);
const key = (d: Date, allDay: boolean) =>
  d.toISOString().slice(0, allDay ? 10 : 16);
function rule(event: PlanningEvent) {
  const recurrence = event.recurrence!;
  return new RRule(
    {
      dtstart: floating(event.start),
      freq: {
        daily: RRule.DAILY,
        weekly: RRule.WEEKLY,
        monthly: RRule.MONTHLY,
        yearly: RRule.YEARLY,
      }[recurrence.frequency],
      interval: recurrence.interval,
      until: recurrence.until
        ? new Date(`${recurrence.until}T23:59:59Z`)
        : undefined,
    },
    true,
  );
}
export function isOccurrence(event: PlanningEvent, original: string) {
  if (original === event.start) return true;
  if (
    !event.recurrence ||
    !/^\d{4}-\d\d-\d\d(?:T\d\d:\d\d)?$/.test(original) ||
    original.length !== event.start.length
  )
    return false;
  const d = floating(original);
  return (
    !Number.isNaN(d.getTime()) && rule(event).between(d, d, true).length === 1
  );
}
export function occurrenceDetails(
  event: PlanningEvent,
  start: string,
): EventDetails {
  const duration = Temporal.PlainDateTime.from(
    event.end.length === 10 ? `${event.end}T00:00` : event.end,
  ).since(
    Temporal.PlainDateTime.from(
      event.start.length === 10 ? `${event.start}T00:00` : event.start,
    ),
  );
  const end = Temporal.PlainDateTime.from(
    start.length === 10 ? `${start}T00:00` : start,
  )
    .add(duration)
    .toString()
    .slice(0, event.allDay ? 10 : 16);
  return {
    title: event.title,
    notes: event.notes,
    location: event.location,
    assigneeId: event.assigneeId,
    allDay: event.allDay,
    start,
    end,
  };
}
export function overlaps(event: EventDetails, start: string, end: string) {
  return (
    event.start < shiftDay(end, 1) &&
    event.end > (event.allDay ? start : `${start}T00:00`)
  );
}
export function expand(
  event: PlanningEvent,
  start: string,
  end: string,
): Occurrence[] {
  const result: Occurrence[] = [];
  // Include starts before the window when a multi-day event overlaps it.
  const durationDays = day(event.end).since(day(event.start)).days + 1;
  const candidates = new Set<string>([
    event.start,
    ...Object.keys(event.exceptions),
  ]);
  if (event.recurrence) {
    const dates = rule(event).between(
      floating(shiftDay(start, -durationDays)),
      new Date(`${end}T23:59:59Z`),
      true,
      (_, i) => {
        if (i >= 5000)
          throw new PlanningError(
            'Забагато повторень. Оберіть коротший період.',
            422,
          );
        return true;
      },
    );
    dates.forEach((d) => candidates.add(key(d, event.allDay)));
  }
  for (const original of candidates) {
    const override = event.exceptions[original];
    if (override === null) continue;
    const details = { ...occurrenceDetails(event, original), ...override };
    if (!details.allDay) {
      try {
        instant(details.start);
        instant(details.end);
      } catch {
        continue;
      }
    }
    if (overlaps(details, start, end))
      result.push({
        ...details,
        recurrence: event.recurrence,
        eventId: event.id,
        version: event.version,
        occurrenceStart: original,
      });
  }
  return result;
}
