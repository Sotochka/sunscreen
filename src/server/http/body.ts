export async function body(c: { req: { text: () => Promise<string> } }) {
  const raw = await c.req.text();
  if (new TextEncoder().encode(raw).length > 65536)
    throw new Error('BODY_TOO_LARGE');
  return JSON.parse(raw);
}
