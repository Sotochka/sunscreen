import { describe, it, expect } from 'vitest';
import {
  day,
  eventSchema,
  goalSchema,
  instant,
  periodEnd,
  visibleRange,
  weekStart,
  type PlanningEvent,
} from '../src/shared/planning/model';
import {
  expand,
  isOccurrence,
  occurrenceDetails,
} from '../src/server/modules/planning/recurrence';
const event = (changes: Partial<PlanningEvent> = {}): PlanningEvent => ({
  id: 'event',
  version: 1,
  title: 'Family time',
  notes: '',
  location: '',
  assigneeId: null,
  allDay: true,
  start: '2026-01-01',
  end: '2026-01-02',
  recurrence: null,
  exceptions: {},
  ...changes,
});
describe('planning dates and recurrence', () => {
  it('uses Monday weeks across years and leap-year ranges', () => {
    expect(weekStart('2027-01-01')).toBe('2026-12-28');
    expect(visibleRange('2028-02-10', 'month')).toEqual({
      start: '2028-02-01',
      end: '2028-02-29',
    });
    expect(visibleRange('2027-01-01', 'week')).toEqual({
      start: '2026-12-28',
      end: '2027-01-03',
    });
    expect(periodEnd({ period: 'year', periodStart: '2028-01-01' })).toBe(
      '2028-12-31',
    );
  });
  it('requires canonical goal periods and valid event schedules', () => {
    expect(
      goalSchema.safeParse({
        title: 'Travel',
        period: 'month',
        periodStart: '2026-11-02',
      }).success,
    ).toBe(false);
    expect(
      goalSchema.safeParse({
        title: 'Travel',
        period: 'week',
        periodStart: '2026-11-02',
      }).success,
    ).toBe(true);
    expect(eventSchema.safeParse(event({ end: '2026-01-01' })).success).toBe(
      false,
    );
    expect(eventSchema.safeParse(event({ start: '2026-02-30' })).success).toBe(
      false,
    );
  });
  it('includes multi-day overlaps, excludes exclusive end dates and exact midnight', () => {
    const trip = event({ start: '2026-01-01', end: '2026-01-05' });
    expect(expand(trip, '2026-01-03', '2026-01-04')).toHaveLength(1);
    expect(expand(trip, '2026-01-05', '2026-01-05')).toHaveLength(0);
    expect(
      expand(
        event({
          allDay: false,
          start: '2026-01-01T23:00',
          end: '2026-01-02T00:00',
        }),
        '2026-01-02',
        '2026-01-02',
      ),
    ).toHaveLength(0);
  });
  it('skips invalid month dates and leap days instead of clamping', () => {
    const monthly = event({
      start: '2026-01-31',
      end: '2026-02-01',
      recurrence: { frequency: 'monthly', interval: 1, until: null },
    });
    expect(
      expand(monthly, '2026-02-01', '2026-03-31').map((e) => e.start),
    ).toEqual(['2026-03-31']);
    const leap = event({
      start: '2024-02-29',
      end: '2024-03-01',
      recurrence: { frequency: 'yearly', interval: 1, until: null },
    });
    expect(expand(leap, '2025-01-01', '2025-12-31')).toHaveLength(0);
    expect(expand(leap, '2028-01-01', '2028-12-31')[0].start).toBe(
      '2028-02-29',
    );
  });
  it('honors intervals and inclusive end dates', () => {
    const daily = event({
      recurrence: { frequency: 'daily', interval: 2, until: '2026-01-05' },
    });
    expect(
      expand(daily, '2026-01-01', '2026-01-10').map((e) => e.start),
    ).toEqual(['2026-01-01', '2026-01-03', '2026-01-05']);
    expect(isOccurrence(daily, '2026-01-02')).toBe(false);
    expect(isOccurrence(daily, '2026-01-05')).toBe(true);
  });
  it('keeps Kyiv wall-clock times across DST and rejects nonexistent local times', () => {
    const recurring = event({
      allDay: false,
      start: '2026-03-22T09:00',
      end: '2026-03-22T10:00',
      recurrence: { frequency: 'weekly', interval: 1, until: null },
    });
    const dates = expand(recurring, '2026-03-22', '2026-04-05');
    expect(dates.map((e) => e.start)).toEqual([
      '2026-03-22T09:00',
      '2026-03-29T09:00',
      '2026-04-05T09:00',
    ]);
    expect(instant(dates[1].start) - instant(dates[0].start)).toBe(
      (7 * 24 - 1) * 3600000,
    );
    expect(() => instant('2026-03-29T03:30')).toThrow();
    expect(new Date(instant('2026-10-25T03:30')).toISOString()).toBe(
      '2026-10-25T00:30:00.000Z',
    );
  });
  it('moves exceptions into and out of a window, keeps identity and skips cancellations', () => {
    const recurring = event({
      recurrence: { frequency: 'weekly', interval: 1, until: null },
      exceptions: {
        '2026-01-01': {
          start: '2026-02-03',
          end: '2026-02-04',
          title: 'Moved',
        },
        '2026-01-08': null,
        '2026-02-05': { start: '2026-03-01', end: '2026-03-02' },
      },
    });
    expect(expand(recurring, '2026-01-01', '2026-01-08')).toHaveLength(0);
    const moved = expand(recurring, '2026-02-01', '2026-02-05');
    expect(moved).toHaveLength(1);
    expect(moved[0]).toMatchObject({
      title: 'Moved',
      occurrenceStart: '2026-01-01',
      start: '2026-02-03',
    });
  });
  it('uses the original duration for overnight and multi-day repeats', () => {
    const recurring = event({
      allDay: false,
      start: '2026-01-01T23:00',
      end: '2026-01-03T01:00',
    });
    expect(occurrenceDetails(recurring, '2026-02-01T23:00').end).toBe(
      '2026-02-03T01:00',
    );
  });
});
