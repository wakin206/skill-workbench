import Fastify from 'fastify';
import { db } from './db.ts';
import { scanLocalSkills } from './scanners/local.ts';

const app = Fastify({ logger: true });
const PORT = Number(process.env.PORT ?? 8787);

app.get('/api/health', async () => ({ ok: true, ts: Date.now() }));

app.get('/api/skills', async () => {
  return db
    .prepare(
      'SELECT id, name, display_name, description, version, source, installed FROM skills ORDER BY display_name'
    )
    .all();
});

const start = async () => {
  const t0 = Date.now();
  try {
    const stats = scanLocalSkills();
    app.log.info(`local scan: ${JSON.stringify(stats)} (${Date.now() - t0}ms)`);
  } catch (err) {
    app.log.error({ err }, 'local scan failed');
  }
  await app.listen({ port: PORT, host: '127.0.0.1' });
  app.log.info(`skill-workbench server on http://127.0.0.1:${PORT}`);
};

start();
