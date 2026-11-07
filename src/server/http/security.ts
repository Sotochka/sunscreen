import type { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { t } from '../../shared/i18n';
import type { Env } from '../env';
export function configureSecurity(app: Hono<Env>) {
  app.use('/api/*', async (c, next) => {
    c.header('Cache-Control', 'no-store');
    c.header('X-Content-Type-Options', 'nosniff');
    // No cross-origin mutation, including browser form submissions.
    if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
      const origin = c.req.header('origin');
      const url = new URL(c.req.url);
      const local = ['localhost', '127.0.0.1'].includes(url.hostname);
      const allowed =
        origin === url.origin ||
        (c.env.DEV_AUTH === 'true' &&
          local &&
          ['http://127.0.0.1:5173', 'http://localhost:5173'].includes(
            origin ?? '',
          ));
      if (origin && !allowed)
        return c.json(
          { error: t('This request came from another site.') },
          403,
        );
      if (c.req.header('sec-fetch-site') === 'cross-site')
        return c.json(
          { error: t('Cross-site requests are not allowed.') },
          403,
        );
      if (!c.req.header('content-type')?.includes('application/json'))
        return c.json({ error: t('Send JSON data.') }, 415);
      if (Number(c.req.header('content-length')) > 65536)
        return c.json({ error: t('This request is too large.') }, 413);
    }
    await next();
  });
  app.use(
    '/api/*',
    bodyLimit({
      maxSize: 65536,
      onError: (c) => c.json({ error: t('This request is too large.') }, 413),
    }),
  );
}
