import { Hono } from 'hono';
import { z } from 'zod';
import {
  date,
  day,
  eventDetailsSchema,
  eventSchema,
  goalSchema,
  type EventDetails,
} from '../../../shared/planning/model';
import type { Env } from '../../env';
import { body } from '../../http/body';
import * as repo from './repository';
import {
  expand,
  isOccurrence,
  occurrenceDetails,
  PlanningError,
} from './recurrence';
export const planningRoutes = new Hono<Env>();
const revision = z.number().int().positive();
const conflict = () =>
  new PlanningError(
    'План змінився. Оновіть сторінку та спробуйте ще раз.',
    409,
  );
const mutation = z.object({
  version: revision,
  scope: z.enum(['series', 'occurrence']).default('series'),
  occurrenceStart: z.string().optional(),
  resetOverrides: z.boolean().optional(),
});
async function validateAssignee(
  db: D1Database,
  household: string,
  id: string | null,
  previous?: string | null,
) {
  if (!id || id === previous) return;
  if (!(await repo.approvedMembers(db, household)).some((m) => m.id === id))
    throw new PlanningError('Оберіть учасника сім’ї з чинним доступом.');
}
planningRoutes.get('/api/planning/members', async (c) =>
  c.json(await repo.approvedMembers(c.env.DB, c.get('household'))),
);
planningRoutes.get('/api/planning', async (c) => {
  const start = date.parse(c.req.query('start')),
    end = date.parse(c.req.query('end'));
  if (end < start || day(end).since(day(start)).days > 365)
    throw new PlanningError('Оберіть період до одного календарного року.');
  const [events, goals] = await Promise.all([
    repo.listEvents(c.env.DB, c.get('household')),
    repo.listGoals(c.env.DB, c.get('household'), start, end),
  ]);
  if (events.length > 500 || goals.length > 1000)
    throw new PlanningError('Забагато планів для відображення.', 422);
  const occurrences = events.flatMap((e) => expand(e, start, end));
  if (occurrences.length > 5000)
    throw new PlanningError(
      'Забагато повторень. Оберіть коротший період.',
      422,
    );
  occurrences.sort(
    (a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title),
  );
  return c.json({ occurrences, goals });
});
planningRoutes.get('/api/planning/events/:id', async (c) => {
  const event = await repo.getEvent(
    c.env.DB,
    c.get('household'),
    c.req.param('id'),
  );
  if (!event) throw new PlanningError('Подію не знайдено.', 404);
  return c.json(event);
});
planningRoutes.post('/api/planning/events', async (c) => {
  const data = eventSchema.parse(await body(c));
  await validateAssignee(c.env.DB, c.get('household'), data.assigneeId);
  return c.json(await repo.saveEvent(c.env.DB, c.get('household'), data), 201);
});
planningRoutes.put('/api/planning/events/:id', async (c) => {
  const raw = z
      .object({ data: z.unknown() })
      .passthrough()
      .parse(await body(c)),
    options = mutation.parse(raw);
  const existing = await repo.getEvent(
    c.env.DB,
    c.get('household'),
    c.req.param('id'),
  );
  if (!existing || existing.version !== options.version) throw conflict();
  const { id, version, exceptions, ...original } = existing;
  let data = original,
    overrides = { ...exceptions };
  if (options.scope === 'occurrence') {
    if (
      !options.occurrenceStart ||
      !isOccurrence(existing, options.occurrenceStart)
    )
      throw new PlanningError('Повторення не знайдено.');
    const details = eventDetailsSchema.parse(raw.data),
      base = occurrenceDetails(existing, options.occurrenceStart);
    await validateAssignee(
      c.env.DB,
      c.get('household'),
      details.assigneeId,
      { ...base, ...overrides[options.occurrenceStart] }.assigneeId,
    );
    const diff: Partial<EventDetails> = {};
    for (const field of Object.keys(details) as (keyof EventDetails)[])
      if (details[field] !== base[field])
        Object.assign(diff, { [field]: details[field] });
    overrides[options.occurrenceStart] = diff;
  } else {
    data = eventSchema.parse(raw.data);
    await validateAssignee(
      c.env.DB,
      c.get('household'),
      data.assigneeId,
      original.assigneeId,
    );
    const rescheduled = ['start', 'end', 'allDay', 'recurrence'].some(
      (k) =>
        JSON.stringify(data[k as keyof typeof data]) !==
        JSON.stringify(original[k as keyof typeof original]),
    );
    if (rescheduled && Object.keys(overrides).length) {
      if (!options.resetOverrides)
        throw new PlanningError(
          'Зміна розкладу скине окремі зміни повторень. Підтвердьте скидання.',
        );
      overrides = {};
    }
  }
  if (new TextEncoder().encode(JSON.stringify(overrides)).length > 60000)
    throw new PlanningError('Забагато окремих змін у серії.', 422);
  const saved = await repo.saveEvent(c.env.DB, c.get('household'), data, {
    id,
    version,
    exceptions: overrides,
  });
  if (!saved) throw conflict();
  return c.json(saved);
});
planningRoutes.delete('/api/planning/events/:id', async (c) => {
  const options = mutation.parse(await body(c));
  const existing = await repo.getEvent(
    c.env.DB,
    c.get('household'),
    c.req.param('id'),
  );
  if (!existing || existing.version !== options.version) throw conflict();
  if (options.scope === 'occurrence') {
    if (
      !options.occurrenceStart ||
      !isOccurrence(existing, options.occurrenceStart)
    )
      throw new PlanningError('Повторення не знайдено.');
    const { id, version, exceptions, ...data } = existing;
    exceptions[options.occurrenceStart] = null;
    if (JSON.stringify(exceptions).length > 60000)
      throw new PlanningError('Забагато окремих змін у серії.', 422);
    if (
      !(await repo.saveEvent(c.env.DB, c.get('household'), data, {
        id,
        version,
        exceptions,
      }))
    )
      throw conflict();
  } else if (
    !(await repo.removeEvent(
      c.env.DB,
      c.get('household'),
      existing.id,
      existing.version,
    ))
  )
    throw conflict();
  return c.json({ ok: true });
});
planningRoutes.post('/api/planning/goals', async (c) => {
  const data = goalSchema.parse(await body(c));
  await validateAssignee(c.env.DB, c.get('household'), data.assigneeId);
  return c.json(await repo.saveGoal(c.env.DB, c.get('household'), data), 201);
});
planningRoutes.put('/api/planning/goals/:id', async (c) => {
  const raw = z
      .object({ data: z.unknown() })
      .passthrough()
      .parse(await body(c)),
    version = revision.parse(raw.version),
    data = goalSchema.parse(raw.data);
  const existing = await repo.getGoal(
    c.env.DB,
    c.get('household'),
    c.req.param('id'),
  );
  if (!existing || existing.version !== version) throw conflict();
  await validateAssignee(
    c.env.DB,
    c.get('household'),
    data.assigneeId,
    existing.assigneeId,
  );
  const saved = await repo.saveGoal(
    c.env.DB,
    c.get('household'),
    data,
    existing,
  );
  if (!saved) throw conflict();
  return c.json(saved);
});
planningRoutes.delete('/api/planning/goals/:id', async (c) => {
  const version = z.object({ version: revision }).parse(await body(c)).version;
  if (
    !(await repo.removeGoal(
      c.env.DB,
      c.get('household'),
      c.req.param('id'),
      version,
    ))
  )
    throw conflict();
  return c.json({ ok: true });
});
