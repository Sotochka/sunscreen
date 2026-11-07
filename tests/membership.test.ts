import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import type { Member, Session } from '../src/shared/access';
import type { Bindings } from '../src/server/env';
const keys = vi.hoisted(() => ({ resolver: undefined as unknown }));
vi.mock('jose', async (importOriginal) => {
  const actual = await importOriginal<typeof import('jose')>();
  return { ...actual, createRemoteJWKSet: () => keys.resolver };
});
import app from '../src/server/index';
let privateKey: CryptoKey;
let db: DatabaseSync;
let env: Bindings;
const issuer = 'https://family.cloudflareaccess.com';
beforeAll(async () => {
  const pair = await generateKeyPair('RS256');
  privateKey = pair.privateKey;
  keys.resolver = createLocalJWKSet({
    keys: [{ ...(await exportJWK(pair.publicKey)), kid: 'test', alg: 'RS256' }],
  });
});
beforeEach(() => {
  db = new DatabaseSync(':memory:');
  db.exec(
    readFileSync(
      new URL('../migrations/0001_initial.sql', import.meta.url),
      'utf8',
    ),
  );
  // Existing content must survive the additive membership migration.
  db.exec(
    `INSERT INTO recipes (id, household_id, title, data) VALUES ('existing', 'family', 'Saved recipe', '{"title":"Saved recipe"}');`,
  );
  for (const file of readdirSync(new URL('../migrations/', import.meta.url))
    .filter((f) => f.endsWith('.sql') && f !== '0001_initial.sql')
    .sort()) {
    db.exec(
      readFileSync(new URL(`../migrations/${file}`, import.meta.url), 'utf8'),
    );
  }
  const adapter = {
    prepare(sql: string) {
      return {
        bind(...args: SQLInputValue[]) {
          return {
            async raw() {
              const statement = db.prepare(sql);
              statement.setReturnArrays(true);
              return statement.all(...args);
            },
            async first() {
              return db.prepare(sql).get(...args) ?? null;
            },
            async all() {
              return { results: db.prepare(sql).all(...args) };
            },
            async run() {
              return db.prepare(sql).run(...args);
            },
          };
        },
      };
    },
  };
  env = {
    DB: adapter as unknown as D1Database,
    ASSETS: {} as Fetcher,
    ACCESS_TEAM_DOMAIN: 'family.cloudflareaccess.com',
    ACCESS_AUD: 'test-family',
    OWNER_EMAIL: ' OWNER@example.com ',
  };
});
afterEach(() => db.close());
async function token(
  email: string,
  subject = email,
  overrides: {
    issuer?: string;
    audience?: string;
    expires?: string | number;
  } = {},
) {
  return new SignJWT({ email })
    .setProtectedHeader({ alg: 'RS256', kid: 'test' })
    .setSubject(subject)
    .setIssuer(overrides.issuer ?? issuer)
    .setAudience(overrides.audience ?? 'test-family')
    .setExpirationTime(overrides.expires ?? '1h')
    .sign(privateKey);
}
async function request(
  path: string,
  identity: string,
  method = 'GET',
  body?: unknown,
) {
  return app.request(
    `https://family.example/api${path}`,
    {
      method,
      headers: {
        'Cf-Access-Jwt-Assertion': identity,
        'Content-Type': 'application/json',
        Origin: 'https://family.example',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    env,
  );
}
async function bootstrap(email: string, subject = email) {
  const identity = await token(email, subject);
  const response = await request('/session/bootstrap', identity, 'POST', {});
  expect(response.status).toBe(200);
  return { identity, session: (await response.json()) as Session };
}
async function memberList(identity: string) {
  const response = await request('/members', identity);
  expect(response.status).toBe(200);
  return response.json() as Promise<Member[]>;
}
describe('signed Google identity and D1 membership', () => {
  it('does not make the first visitor the owner and keeps initialization idempotent', async () => {
    const first = await bootstrap('visitor@example.com', 'visitor');
    expect(first.session).toMatchObject({ role: 'member', status: 'pending' });
    await bootstrap('VISITOR@example.com', 'visitor');
    expect(db.prepare('SELECT count(*) AS n FROM members').get()?.n).toBe(1);
    const owner = await bootstrap('owner@example.com', 'owner');
    expect(owner.session).toMatchObject({ role: 'owner', status: 'approved' });
    expect(db.prepare('SELECT title FROM recipes').get()?.title).toBe(
      'Saved recipe',
    );
  });
  it('reports an unregistered identity without creating a request on GET', async () => {
    const res = await request('/session', await token('new@example.com'));
    expect(await res.json()).toMatchObject({
      status: 'unregistered',
      role: 'member',
    });
    expect(db.prepare('SELECT count(*) AS n FROM members').get()?.n).toBe(0);
  });
  it('denies all recipe, menu, and export operations to pending accounts', async () => {
    const user = await bootstrap('pending@example.com');
    for (const [path, method] of [
      ['/recipes', 'GET'],
      ['/recipes/existing', 'GET'],
      ['/recipes', 'POST'],
      ['/recipes/existing', 'PUT'],
      ['/recipes/existing', 'PATCH'],
      ['/menu?start=2026-11-02&end=2026-11-08', 'GET'],
      ['/menu', 'POST'],
      ['/menu/copy', 'POST'],
      ['/menu/x', 'PATCH'],
      ['/menu/x', 'DELETE'],
      ['/export', 'GET'],
    ]) {
      const res = await request(
        path,
        user.identity,
        method,
        method === 'GET' ? undefined : {},
      );
      expect(res.status, `${method} ${path}`).toBe(403);
      expect(await res.json()).toMatchObject({
        code: 'MEMBERSHIP_REQUIRED',
        status: 'pending',
      });
    }
  });
  it('approves a member and revokes access while their signed token remains valid', async () => {
    const owner = await bootstrap('owner@example.com');
    const user = await bootstrap('member@example.com');
    let member = (await memberList(owner.identity)).find(
      (m) => m.email === user.session.email,
    )!;
    expect(
      (
        await request(`/members/${member.id}`, owner.identity, 'PATCH', {
          version: member.version,
          status: 'approved',
        })
      ).status,
    ).toBe(200);
    expect((await request('/recipes', user.identity)).status).toBe(200);
    member = (await memberList(owner.identity)).find(
      (m) => m.id === member.id,
    )!;
    expect(
      (
        await request(`/members/${member.id}`, owner.identity, 'PATCH', {
          version: member.version,
          status: 'revoked',
        })
      ).status,
    ).toBe(200);
    expect((await request('/export', user.identity)).status).toBe(403);
    const again = await bootstrap('member@example.com');
    expect(again.session.status).toBe('revoked');
  });
  it('does not let repeated sign-in reset rejection', async () => {
    const owner = await bootstrap('owner@example.com');
    const user = await bootstrap('rejected@example.com');
    const member = (await memberList(owner.identity)).find(
      (m) => m.email === user.session.email,
    )!;
    await request(`/members/${member.id}`, owner.identity, 'PATCH', {
      version: member.version,
      status: 'rejected',
    });
    expect((await bootstrap('rejected@example.com')).session.status).toBe(
      'rejected',
    );
    expect((await request('/recipes', user.identity)).status).toBe(403);
  });
  it('does not allow approved members to list members or approve themselves', async () => {
    const owner = await bootstrap('owner@example.com');
    const user = await bootstrap('member@example.com');
    const member = (await memberList(owner.identity)).find(
      (m) => m.email === user.session.email,
    )!;
    await request(`/members/${member.id}`, owner.identity, 'PATCH', {
      version: 1,
      status: 'approved',
    });
    expect((await request('/members', user.identity)).status).toBe(403);
    expect(
      (
        await request(`/members/${member.id}`, user.identity, 'PATCH', {
          version: 2,
          status: 'approved',
        })
      ).status,
    ).toBe(403);
  });
  it('rejects owner removal, arbitrary roles, and stale membership updates', async () => {
    const owner = await bootstrap('owner@example.com');
    await bootstrap('member@example.com');
    const members = await memberList(owner.identity);
    const ownerRow = members.find((m) => m.role === 'owner')!;
    const member = members.find((m) => m.role === 'member')!;
    expect(
      (
        await request(`/members/${ownerRow.id}`, owner.identity, 'PATCH', {
          version: ownerRow.version,
          status: 'revoked',
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await request(`/members/${member.id}`, owner.identity, 'PATCH', {
          version: 1,
          status: 'approved',
          role: 'owner',
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await request(`/members/${member.id}`, owner.identity, 'PATCH', {
          version: 1,
          status: 'approved',
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await request(`/members/${member.id}`, owner.identity, 'PATCH', {
          version: 1,
          status: 'rejected',
        })
      ).status,
    ).toBe(409);
  });
  it('rejects expired tokens, wrong issuer, wrong audience, and altered signatures', async () => {
    const valid = await token('owner@example.com');
    const altered = valid.slice(0, valid.lastIndexOf('.') + 1) + 'AAAA';
    for (const identity of [
      await token('owner@example.com', 'owner', { expires: 1 }),
      await token('owner@example.com', 'owner', {
        issuer: 'https://other.cloudflareaccess.com',
      }),
      await token('owner@example.com', 'owner', { audience: 'another-app' }),
      altered,
    ]) {
      expect(
        (await request('/session/bootstrap', identity, 'POST', {})).status,
      ).toBe(401);
    }
    expect(db.prepare('SELECT count(*) AS n FROM members').get()?.n).toBe(0);
  });
  it('returns Ukrainian validation errors for member actions', async () => {
    const owner = await bootstrap('owner@example.com');
    const res = await request('/members/nope', owner.identity, 'PATCH', {
      version: 0,
      status: 'owner',
    });
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toMatch(
      /[А-ЯІЇЄҐа-яіїєґ]/,
    );
  });
});

describe('module route composition', () => {
  it('preserves recipe, menu, conflict, copy, archive, and export behavior', async () => {
    const { identity } = await bootstrap('owner@example.com');
    const input = {
      title: 'Module test',
      description: '',
      servings: 4,
      minutes: 20,
      emoji: '🍝',
      color: 'peach',
      tags: [],
      ingredients: [{ name: 'Pasta', quantity: 200, unit: 'g' }],
      steps: ['Cook pasta'],
      source: '',
    };
    const created = await request('/recipes', identity, 'POST', input);
    expect(created.status).toBe(201);
    const recipe = (await created.json()) as { id: string; version: number };
    const edited = await request(`/recipes/${recipe.id}`, identity, 'PUT', {
      version: recipe.version,
      recipe: { ...input, title: 'Updated module test' },
    });
    expect(edited.status).toBe(200);
    expect(
      (
        await request(`/recipes/${recipe.id}`, identity, 'PUT', {
          version: recipe.version,
          recipe: input,
        })
      ).status,
    ).toBe(409);
    const mealResponse = await request('/menu', identity, 'POST', {
      date: '2026-11-02',
      meal: 'dinner',
      recipeId: recipe.id,
      text: '',
      servings: 4,
    });
    expect(mealResponse.status).toBe(201);
    const meal = (await mealResponse.json()) as { id: string };
    const menu = await request(
      '/menu?start=2026-11-02&end=2026-11-08',
      identity,
    );
    expect(await menu.json()).toMatchObject([
      { id: meal.id, recipe: { title: 'Updated module test' } },
    ]);
    expect(
      (await request('/menu/copy', identity, 'POST', { start: '2026-11-09' }))
        .status,
    ).toBe(200);
    expect(
      (await request('/menu/copy', identity, 'POST', { start: '2026-11-09' }))
        .status,
    ).toBe(409);
    expect(
      (
        await request(`/menu/${meal.id}`, identity, 'PATCH', {
          version: 1,
          date: '2026-11-03',
          meal: 'lunch',
          servings: 2,
        })
      ).status,
    ).toBe(200);
    expect(
      (await request(`/menu/${meal.id}`, identity, 'DELETE', { version: 1 }))
        .status,
    ).toBe(409);
    expect(
      (await request(`/menu/${meal.id}`, identity, 'DELETE', { version: 2 }))
        .status,
    ).toBe(200);
    expect(
      (
        await request(`/recipes/${recipe.id}`, identity, 'PATCH', {
          version: 2,
          archived: true,
        })
      ).status,
    ).toBe(200);
    const exported = await request('/export', identity);
    expect(exported.status).toBe(200);
    expect(await exported.json()).toMatchObject({
      formatVersion: 2,
      recipes: expect.arrayContaining([
        expect.objectContaining({ id: recipe.id }),
      ]),
    });
  });
});

describe('family planning API', () => {
  const eventData = {
    title: 'Family trip',
    notes: 'Together',
    location: 'Kyiv',
    allDay: true,
    start: '2026-11-02',
    end: '2026-11-03',
    assigneeId: null,
    recurrence: { frequency: 'weekly', interval: 1, until: null },
  };
  it('supports recurring edits, conflicts, cancellation, goal completion and export', async () => {
    const { identity } = await bootstrap('owner@example.com');
    const assignees = (await (
      await request('/planning/members', identity)
    ).json()) as { id: string; email: string }[];
    expect(assignees).toHaveLength(1);
    const created = await request('/planning/events', identity, 'POST', {
      ...eventData,
      assigneeId: assignees[0].id,
    });
    expect(created.status).toBe(201);
    const event = (await created.json()) as { id: string; version: number };
    const path = `/planning/events/${event.id}`;
    expect((await request(path, identity)).status).toBe(200);
    const moved = await request(path, identity, 'PUT', {
      version: 1,
      scope: 'occurrence',
      occurrenceStart: '2026-11-02',
      data: {
        ...eventData,
        start: '2026-12-01',
        end: '2026-12-02',
        title: 'Moved trip',
      },
    });
    expect(moved.status).toBe(200);
    expect(
      (await request(path, identity, 'PUT', { version: 1, data: eventData }))
        .status,
    ).toBe(409);
    const calendar = (await (
      await request('/planning?start=2026-12-01&end=2026-12-01', identity)
    ).json()) as { occurrences: { title: string; occurrenceStart: string }[] };
    expect(calendar.occurrences).toMatchObject([
      { title: 'Moved trip', occurrenceStart: '2026-11-02' },
    ]);
    expect(
      (
        await request(path, identity, 'DELETE', {
          version: 2,
          scope: 'occurrence',
          occurrenceStart: '2026-11-09',
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await request(path, identity, 'PUT', {
          version: 3,
          data: { ...eventData, notes: 'New notes' },
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await request(path, identity, 'PUT', {
          version: 4,
          data: { ...eventData, start: '2026-11-03', end: '2026-11-04' },
        })
      ).status,
    ).toBe(400);
    const cancelled = (await (
      await request('/planning?start=2026-11-09&end=2026-11-09', identity)
    ).json()) as { occurrences: unknown[] };
    expect(cancelled.occurrences).toHaveLength(0);
    expect(
      (
        await request(path, identity, 'PUT', {
          version: 4,
          resetOverrides: true,
          data: { ...eventData, start: '2026-11-03', end: '2026-11-04' },
        })
      ).status,
    ).toBe(200);
    const goalData = {
      title: 'Travel together',
      notes: 'One trip',
      period: 'year',
      periodStart: '2026-01-01',
      assigneeId: assignees[0].id,
      completed: false,
    };
    const goal = (await (
      await request('/planning/goals', identity, 'POST', goalData)
    ).json()) as { id: string };
    expect(
      (
        await request(`/planning/goals/${goal.id}`, identity, 'PUT', {
          version: 1,
          data: { ...goalData, completed: true },
        })
      ).status,
    ).toBe(200);
    const goals = (await (
      await request('/planning?start=2026-11-01&end=2026-11-30', identity)
    ).json()) as { goals: unknown[] };
    expect(goals.goals).toMatchObject([
      { title: 'Travel together', completed: true },
    ]);
    const exported = (await (await request('/export', identity)).json()) as {
      formatVersion: number;
      planning: { events: unknown[]; goals: unknown[]; assignees: unknown[] };
    };
    expect(exported.formatVersion).toBe(2);
    expect(exported.planning.events).toHaveLength(1);
    expect(exported.planning.goals).toHaveLength(1);
    expect(exported.planning.assignees).toHaveLength(1);
    expect(
      (
        await request(`/planning/goals/${goal.id}`, identity, 'DELETE', {
          version: 1,
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await request(`/planning/goals/${goal.id}`, identity, 'DELETE', {
          version: 2,
        })
      ).status,
    ).toBe(200);
    expect(
      (await request(path, identity, 'DELETE', { version: 5 })).status,
    ).toBe(200);
  });
  it('enforces membership, household boundaries, assignees, and valid ranges', async () => {
    const pending = await bootstrap('pending@example.com');
    for (const path of [
      '/planning?start=2026-11-01&end=2026-11-30',
      '/planning/members',
    ])
      expect((await request(path, pending.identity)).status).toBe(403);
    expect(
      (await request('/planning/events', pending.identity, 'POST', eventData))
        .status,
    ).toBe(403);
    const { identity } = await bootstrap('owner@example.com');
    expect(
      (
        await request('/planning/events', identity, 'POST', {
          ...eventData,
          assigneeId: 'not-a-member',
        })
      ).status,
    ).toBe(400);
    expect(
      (await request('/planning?start=2026-01-01&end=2027-12-31', identity))
        .status,
    ).toBe(400);
    expect(
      (await request('/planning?start=2026-02-30&end=2026-03-01', identity))
        .status,
    ).toBe(400);
    db.prepare(
      'INSERT INTO planning_events (id,household_id,data,exceptions) VALUES (?,?,?,?)',
    ).run('other', 'another-family', JSON.stringify(eventData), '{}');
    expect((await request('/planning/events/other', identity)).status).toBe(
      404,
    );
    expect(
      (
        await request('/planning/events/other', identity, 'DELETE', {
          version: 1,
        })
      ).status,
    ).toBe(409);
    const calendar = (await (
      await request('/planning?start=2026-11-01&end=2026-11-30', identity)
    ).json()) as { occurrences: unknown[] };
    expect(calendar.occurrences).toHaveLength(0);
  });
  it('preserves plans assigned to revoked members while rejecting new assignments', async () => {
    const owner = await bootstrap('owner@example.com');
    const user = await bootstrap('member@example.com');
    const member = (await memberList(owner.identity)).find(
      (m) => m.email === user.session.email,
    )!;
    await request(`/members/${member.id}`, owner.identity, 'PATCH', {
      version: 1,
      status: 'approved',
    });
    const created = await request('/planning/events', user.identity, 'POST', {
      ...eventData,
      assigneeId: member.id,
    });
    expect(created.status).toBe(201);
    const event = (await created.json()) as { id: string };
    await request(`/members/${member.id}`, owner.identity, 'PATCH', {
      version: 2,
      status: 'revoked',
    });
    expect(
      (
        await request('/planning/events', owner.identity, 'POST', {
          ...eventData,
          assigneeId: member.id,
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await request(`/planning/events/${event.id}`, owner.identity, 'PUT', {
          version: 1,
          data: {
            ...eventData,
            assigneeId: member.id,
            title: 'Keep assignment',
          },
        })
      ).status,
    ).toBe(200);
    const approved = (await (
      await request('/planning/members', owner.identity)
    ).json()) as { id: string }[];
    expect(approved.some((m) => m.id === member.id)).toBe(false);
  });
});
