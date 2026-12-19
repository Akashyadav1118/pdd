/**
 * Starts a local persistent PostgreSQL server (via @electric-sql/pglite + @electric-sql/pglite-socket)
 * on 127.0.0.1:5432 for local development when native PostgreSQL/Docker is unavailable.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, '..');
const dataDir = path.join(backendRoot, '.pgdata');
const migrationFile = path.join(
  backendRoot,
  'prisma',
  'migrations',
  '20261211000000_init',
  'migration.sql',
);

async function main() {
  fs.mkdirSync(dataDir, { recursive: true });
  const db = new PGlite(dataDir);
  await db.waitReady;

  // Apply initial schema migration if User table does not yet exist
  const check = await db.query(
    `SELECT to_regclass('public."User"') AS tbl;`,
  );
  if (!check.rows[0]?.tbl) {
    console.log('Applying initial Prisma PostgreSQL migration to local PGlite...');
    const sql = fs.readFileSync(migrationFile, 'utf8');
    await db.exec(sql);
    console.log('Migration applied.');
  }

  const server = new PGLiteSocketServer({
    db,
    port: 5432,
    host: '127.0.0.1',
    maxConnections: 20,
  });

  await server.start();
  console.log('Local PGlite PostgreSQL server listening on 127.0.0.1:5432');

  const shutdown = async () => {
    await server.stop();
    await db.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Failed to start local PGlite PostgreSQL server:', err);
  process.exit(1);
});
