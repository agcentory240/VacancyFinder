// Применение SQL-миграций из server/src/db/migrations по порядку имён.
// Уже применённые миграции не перезапускаются и не редактируются.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { closeDb, getDb } from './client.js';

const MIGRATIONS_DIR = fileURLToPath(new URL('./migrations', import.meta.url));

export function migrate(): string[] {
  const db = getDb();

  db.exec(`
    CREATE TABLE IF NOT EXISTS _migrations (
      name TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
  `);

  const appliedRows = db.prepare('SELECT name FROM _migrations').all() as Array<{ name: string }>;
  const applied = new Set(appliedRows.map((row) => row.name));

  const files = readdirSync(MIGRATIONS_DIR)
    .filter((file) => file.endsWith('.sql'))
    .sort();

  const executed: string[] = [];

  for (const file of files) {
    if (applied.has(file)) continue;

    const sql = readFileSync(`${MIGRATIONS_DIR}/${file}`, 'utf8');

    db.exec('BEGIN');
    try {
      db.exec(sql);
      db.prepare('INSERT INTO _migrations (name, applied_at) VALUES (?, ?)').run(
        file,
        new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
      );
      db.exec('COMMIT');
      executed.push(file);
    } catch (error) {
      db.exec('ROLLBACK');
      throw new Error(`Миграция ${file} не применена: ${String(error)}`, { cause: error });
    }
  }

  return executed;
}

// Запуск как CLI: npm run db:migrate -w server
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const executed = migrate();
  closeDb();
  // eslint-disable-next-line no-console
  console.log(
    executed.length ? `Применены миграции: ${executed.join(', ')}` : 'Новых миграций нет',
  );
}
