import type { Hono } from 'hono';
import { ZodError } from 'zod';
import { t, validationMessage } from '../../shared/i18n';
import type { Env } from '../env';
import { PlanningError } from '../modules/planning/recurrence';
export function configureErrors(app: Hono<Env>) {
  app.all('/api', (c) => c.json({ error: t('API route not found.') }, 404));
  app.all('/api/*', (c) => c.json({ error: t('API route not found.') }, 404));
  app.onError((err, c) => {
    if (err instanceof PlanningError)
      return c.json({ error: err.message }, err.status);
    if (err instanceof ZodError)
      return c.json(
        {
          error: validationMessage(err),
        },
        400,
      );
    if (err instanceof SyntaxError)
      return c.json({ error: t('Invalid JSON data.') }, 400);
    if (err.message === 'BODY_TOO_LARGE')
      return c.json({ error: t('This request is too large.') }, 413);
    console.error('Request failed', c.req.method, c.req.path);
    return c.json(
      {
        error: t(
          'Something went wrong saving your family table. Please try again.',
        ),
      },
      500,
    );
  });
}
