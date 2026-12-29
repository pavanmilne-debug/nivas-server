const fs = require('fs');
const path = require('path');
const { createPostgresStore } = require('../lib/postgres');

async function main() {
  const file = process.env.DATA_FILE || path.join(__dirname, '..', 'data', 'db.json');
  const db = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!Number.isInteger(db.version) || !Array.isArray(db.leads)) {
    throw new Error('The data file must contain an integer version and a leads array.');
  }
  if (db.state !== null && (!db.state || !['props', 'rooms', 'res', 'inv', 'pay', 'log'].every(key => Array.isArray(db.state[key])))) {
    throw new Error('The data file contains an invalid application state.');
  }
  const store = createPostgresStore(process.env.DATABASE_URL);
  await store.ensureReady();
  const current = (await store.sql`SELECT version, state FROM nivas_app_state WHERE id = 1`)[0];
  if (db.state !== null && (current.state !== null || Number(current.version) !== 0)) {
    throw new Error('The target database already has application state; migration stopped to avoid overwriting it.');
  }
  for (const lead of db.leads) {
    await store.sql`INSERT INTO nivas_enquiries (ref, name, phone, branch, date)
      VALUES (${lead.ref}::uuid, ${lead.name}, ${lead.phone}, ${lead.branch}, ${lead.date})
      ON CONFLICT (ref) DO NOTHING`;
  }
  if (current.state === null && Number(current.version) === 0 && (db.state !== null || db.version !== 0)) {
    const rows = await store.sql`UPDATE nivas_app_state
      SET version = ${db.version}, state = ${db.state === null ? null : JSON.stringify(db.state)}::jsonb
      WHERE id = 1 AND state IS NULL AND version = 0
      RETURNING id`;
    if (!rows.length) throw new Error('Application state changed during migration; rerun after checking the target database.');
  }
  console.log(`Migrated ${db.state === null ? 'no application state' : 'application state'} and ${db.leads.length} enquiries.`);
}

main().catch(error => {
  console.error('Data migration failed:', error.message);
  process.exitCode = 1;
});
