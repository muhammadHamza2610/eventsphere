import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mysql from 'mysql2/promise';
import { env } from '../config/env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function initDatabase() {
  const schemaPath = path.resolve(__dirname, '../../../database/schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');

  const conn = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    multipleStatements: true,
    charset: 'utf8mb4',
  });

  try {
    console.log(`[DB Init] Applying schema from ${schemaPath}...`);
    await conn.query(sql);
    const [tables] = await conn.query(
      `SELECT COUNT(*) AS cnt FROM information_schema.tables WHERE table_schema = ?`,
      [env.db.database]
    );
    console.log(`[DB Init] Done! Database "${env.db.database}" now has ${tables[0].cnt} tables.`);
  } finally {
    await conn.end();
  }
}

initDatabase().catch((err) => {
  console.error('[DB Init] Failed:', err.message);
  process.exit(1);
});
