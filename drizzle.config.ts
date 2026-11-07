import { defineConfig } from 'drizzle-kit';

// Generation is offline. Wrangler remains the only migration runner.
export default defineConfig({
  schema: './src/server/database/schema.ts',
  out: './drizzle',
  dialect: 'sqlite',
});
