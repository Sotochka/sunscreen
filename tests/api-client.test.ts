import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, onAccessFailure } from '../src/client/lib/api';
import {
  refreshSession,
  session,
  setSession,
  sessionError,
} from '../src/client/modules/access/session';
import { t } from '../src/shared/i18n';
afterEach(() => {
  vi.unstubAllGlobals();
  setSession(undefined);
});
describe('Access responses and session gating', () => {
  it('handles an HTML Google/Access login page without leaking JSON parsing errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('<html>Sign in</html>', {
          headers: { 'Content-Type': 'text/html' },
        }),
      ),
    );
    await expect(api('/recipes')).rejects.toMatchObject({
      status: 401,
      code: 'AUTH_REQUIRED',
      message: t('Your session expired. Please sign in again.'),
    });
  });
  it('handles a redirect to the Access sign-in page', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(null, {
          status: 302,
          headers: { Location: 'https://team.cloudflareaccess.com' },
        }),
      ),
    );
    await expect(api('/session')).rejects.toMatchObject({
      code: 'AUTH_REQUIRED',
    });
  });
  it('clears family approval immediately when a data request reports revocation', async () => {
    setSession({
      email: 'member@example.com',
      role: 'member',
      status: 'approved',
      household: 'Family',
      development: false,
    });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        Response.json(
          {
            error: t('Membership approval is required.'),
            code: 'MEMBERSHIP_REQUIRED',
            status: 'revoked',
          },
          { status: 403 },
        ),
      ),
    );
    await expect(api('/recipes')).rejects.toMatchObject({
      status: 403,
      code: 'MEMBERSHIP_REQUIRED',
    });
    expect(session()?.status).toBe('revoked');
  });
  it('initializes a new identity as pending without fetching family data', async () => {
    const fetch = vi.fn().mockResolvedValue(
      Response.json({
        email: 'new@example.com',
        role: 'member',
        status: 'pending',
        development: false,
        household: 'Family',
      }),
    );
    vi.stubGlobal('fetch', fetch);
    await refreshSession(true);
    expect(session()?.status).toBe('pending');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][0]).toBe('/api/session/bootstrap');
  });
  it('preserves configuration errors instead of treating them as membership denial', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          Response.json(
            { error: 'Налаштуйте доступ.', code: 'AUTH_NOT_CONFIGURED' },
            { status: 503 },
          ),
        ),
    );
    await refreshSession(true);
    expect(session()).toBeUndefined();
    expect(sessionError()).toMatchObject({
      code: 'AUTH_NOT_CONFIGURED',
      status: 503,
    });
  });
  it('shows Ukrainian connection errors when the server is unavailable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new TypeError('Failed to fetch')),
    );
    await expect(api('/recipes')).rejects.toMatchObject({
      message: t('Could not connect. Please try again.'),
      status: 0,
    });
  });
});
