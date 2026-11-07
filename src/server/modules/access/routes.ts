import type { Context, Hono } from 'hono';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { z } from 'zod';
import type { Member, Session } from '../../../shared/access';
import { t } from '../../../shared/i18n';
import type { Env } from '../../env';
import type { MemberRow } from './repository';
import {
  findMembership,
  initializeMembership,
  listMembers,
  updateMember,
} from './repository';
const jwks = new Map<string, ReturnType<typeof createRemoteJWKSet>>();
const household = 'family';
export const normalizeEmail = (email: string) => email.trim().toLowerCase();
function ownerEmail(c: Context<Env>) {
  return c.get('development')
    ? 'family@localhost'
    : normalizeEmail(c.env.OWNER_EMAIL ?? '');
}
function serializeMember(row: MemberRow, owner: string): Member {
  return {
    id: row.id,
    email: row.email,
    status: row.status,
    version: row.version,
    role: normalizeEmail(row.email) === owner ? 'owner' : 'member',
    requestedAt: row.requested_at,
    decidedAt: row.decided_at,
  };
}
async function membership(c: Context<Env>) {
  const identity = c.get('identity');
  return findMembership(c.env.DB, household, identity.issuer, identity.subject);
}
async function initialize(c: Context<Env>) {
  const identity = c.get('identity');
  // Repeated sign-in must never reset a member's rejection or revocation.
  await initializeMembership(
    c.env.DB,
    crypto.randomUUID(),
    household,
    identity.issuer,
    identity.subject,
    identity.email,
    identity.owner ? 'approved' : 'pending',
    identity.owner,
  );
  return (await membership(c))!;
}
function session(
  c: Context<Env>,
  member: MemberRow | null | undefined,
): Session {
  return {
    email: c.get('identity').email,
    household: t('Our family'),
    development: c.get('development'),
    role: c.get('identity').owner ? 'owner' : 'member',
    status: member?.status ?? 'unregistered',
  };
}
export function configureAccess(app: Hono<Env>) {
  app.use('/api/*', async (c, next) => {
    const local = ['localhost', '127.0.0.1'].includes(
      new URL(c.req.url).hostname,
    );
    const development = c.env.DEV_AUTH === 'true' && local;
    c.set('development', development);
    c.set('household', household);
    if (development) {
      c.set('identity', {
        issuer: 'local://development',
        subject: 'local-owner',
        email: 'family@localhost',
        owner: true,
      });
    } else {
      if (
        !c.env.ACCESS_TEAM_DOMAIN ||
        !c.env.ACCESS_AUD ||
        !z.string().email().safeParse(c.env.OWNER_EMAIL?.trim()).success
      )
        return c.json(
          {
            error: t(
              'Family access is not configured yet. See the deployment guide.',
            ),
            code: 'AUTH_NOT_CONFIGURED',
          },
          503,
        );
      const token = c.req.header('Cf-Access-Jwt-Assertion');
      if (!token)
        return c.json(
          {
            error: t('Please sign in through family access.'),
            code: 'AUTH_REQUIRED',
          },
          401,
        );
      try {
        const issuer = `https://${c.env.ACCESS_TEAM_DOMAIN}`;
        if (!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer))
          throw new Error('Invalid issuer');
        if (!jwks.has(issuer))
          jwks.set(
            issuer,
            createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`)),
          );
        const { payload } = await jwtVerify(token, jwks.get(issuer)!, {
          issuer,
          audience: c.env.ACCESS_AUD,
          algorithms: ['RS256'],
        });
        if (
          !payload.sub ||
          !z.string().email().safeParse(payload.email).success
        )
          throw new Error('Invalid identity');
        const email = normalizeEmail(payload.email as string);
        c.set('identity', {
          issuer,
          subject: payload.sub,
          email,
          owner: email === ownerEmail(c),
        });
      } catch {
        return c.json(
          {
            error: t('Your session expired. Please sign in again.'),
            code: 'AUTH_REQUIRED',
          },
          401,
        );
      }
    }
    await next();
  });
  app.get('/api/session', async (c) => c.json(session(c, await membership(c))));
  app.post('/api/session/bootstrap', async (c) =>
    c.json(session(c, await initialize(c))),
  );
  // Every family-data operation rechecks D1, even while the Google session is valid.
  app.use('/api/*', async (c, next) => {
    const member = await membership(c);
    if (member?.status !== 'approved')
      return c.json(
        {
          error: t('Membership approval is required.'),
          code: 'MEMBERSHIP_REQUIRED',
          status: member?.status ?? 'unregistered',
        },
        403,
      );
    await next();
  });
  app.use('/api/members/*', async (c, next) => {
    if (!c.get('identity').owner)
      return c.json(
        {
          error: t('Only the owner can manage members.'),
          code: 'OWNER_REQUIRED',
        },
        403,
      );
    await next();
  });
  // Hono's wildcard middleware also matches the collection path; guard explicitly as defense in depth.
  app.get('/api/members', async (c) => {
    if (!c.get('identity').owner)
      return c.json(
        {
          error: t('Only the owner can manage members.'),
          code: 'OWNER_REQUIRED',
        },
        403,
      );
    const rows = await listMembers(c.env.DB, household);
    return c.json(rows.map((row) => serializeMember(row, ownerEmail(c))));
  });
  app.patch('/api/members/:id', async (c) => {
    if (!c.get('identity').owner)
      return c.json(
        {
          error: t('Only the owner can manage members.'),
          code: 'OWNER_REQUIRED',
        },
        403,
      );
    const input = z
      .object({
        version: z.number().int().positive(),
        status: z.enum(['approved', 'rejected', 'revoked']),
      })
      .strict()
      .parse(await c.req.json());
    const row = await updateMember(
      c.env.DB,
      input.status,
      c.req.param('id'),
      household,
      input.version,
      ownerEmail(c),
    );
    return row
      ? c.json(serializeMember(row, ownerEmail(c)))
      : c.json(
          {
            error: t('Member changed or is the owner. Refresh the list.'),
            code: 'MEMBER_CONFLICT',
          },
          409,
        );
  });
}
