import { describe, expect, it } from 'vitest';
import app from '../src/server/index';
const environment = {
  DB: {
    prepare: () => ({ bind: () => ({ first: async () => null }) }),
  } as unknown as D1Database,
  ASSETS: {} as Fetcher,
};
describe('private family access', () => {
  it('fails closed when production authentication is not configured', async () => {
    const res = await app.request(
      'https://family.example/api/recipes',
      {},
      environment,
    );
    expect(res.status).toBe(503);
  });
  it('does not allow local development authentication on a production hostname', async () => {
    const res = await app.request(
      'https://family.example/api/recipes',
      {},
      { ...environment, DEV_AUTH: 'true' },
    );
    expect(res.status).toBe(503);
  });
  it('requires a signed assertion when production is configured', async () => {
    const res = await app.request(
      'https://family.example/api/session',
      {},
      {
        ...environment,
        ACCESS_TEAM_DOMAIN: 'family.cloudflareaccess.com',
        ACCESS_AUD: 'family',
        OWNER_EMAIL: 'member@example.com',
      },
    );
    expect(res.status).toBe(401);
  });
  it('rejects forged identity headers', async () => {
    const res = await app.request(
      'https://family.example/api/session',
      {
        headers: {
          'Cf-Access-Jwt-Assertion': 'not.a.token',
          'Cf-Access-Authenticated-User-Email': 'member@example.com',
        },
      },
      {
        ...environment,
        ACCESS_TEAM_DOMAIN: 'family.cloudflareaccess.com',
        ACCESS_AUD: 'family',
        OWNER_EMAIL: 'member@example.com',
      },
    );
    expect(res.status).toBe(401);
  });
  it('rejects cross-origin mutations before accessing data', async () => {
    const res = await app.request(
      'http://localhost/api/recipes',
      {
        method: 'POST',
        headers: {
          origin: 'https://another.example',
          'Content-Type': 'application/json',
        },
        body: '{}',
      },
      { ...environment, DEV_AUTH: 'true' },
    );
    expect(res.status).toBe(403);
  });
  it('does not let browser form submissions mutate recipes', async () => {
    const res = await app.request(
      'http://localhost/api/recipes',
      { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: '{}' },
      { ...environment, DEV_AUTH: 'true' },
    );
    expect(res.status).toBe(415);
  });
  it('allows the explicitly configured local session', async () => {
    const res = await app.request(
      'http://localhost/api/session',
      {},
      { ...environment, DEV_AUTH: 'true' },
    );
    expect(res.status).toBe(200);
    expect(((await res.json()) as { development: boolean }).development).toBe(
      true,
    );
  });
});
