function createPostgresStore(connectionString) {
  if (!connectionString) throw new Error('Set DATABASE_URL to your Neon Postgres connection string on Vercel.');
  const { neon } = require('@neondatabase/serverless');
  const sql = neon(connectionString);
  let ready;

  async function ensureReady() {
    if (!ready) {
      ready = (async () => {
        await sql`CREATE TABLE IF NOT EXISTS nivas_app_state (
          id smallint PRIMARY KEY CHECK (id = 1),
          version integer NOT NULL DEFAULT 0,
          state jsonb
        )`;
        await sql`INSERT INTO nivas_app_state (id, version, state)
          VALUES (1, 0, NULL) ON CONFLICT (id) DO NOTHING`;
        await sql`CREATE TABLE IF NOT EXISTS nivas_enquiries (
          id bigserial PRIMARY KEY,
          ref uuid NOT NULL UNIQUE,
          name text NOT NULL,
          phone text NOT NULL,
          branch text NOT NULL,
          date date NOT NULL
        )`;
        await sql`CREATE TABLE IF NOT EXISTS nivas_users (
          id bigserial PRIMARY KEY,
          email text NOT NULL,
          full_name text NOT NULL,
          role text NOT NULL,
          property_id integer,
          resident_id integer,
          password_hash text NOT NULL,
          password_salt text NOT NULL,
          active boolean NOT NULL DEFAULT true,
          created_at timestamptz NOT NULL DEFAULT NOW()
        )`;
        await sql`CREATE UNIQUE INDEX IF NOT EXISTS nivas_users_email_unique
          ON nivas_users (LOWER(email))`;
        await sql`CREATE TABLE IF NOT EXISTS nivas_sessions (
          token_hash text PRIMARY KEY,
          expires_at timestamptz NOT NULL,
          account_id bigint REFERENCES nivas_users(id) ON DELETE CASCADE
        )`;
        await sql`ALTER TABLE nivas_sessions ADD COLUMN IF NOT EXISTS
          account_id bigint REFERENCES nivas_users(id) ON DELETE CASCADE`;
        await sql`CREATE TABLE IF NOT EXISTS nivas_password_resets (
          token_hash text PRIMARY KEY,
          account_id bigint NOT NULL REFERENCES nivas_users(id) ON DELETE CASCADE,
          expires_at timestamptz NOT NULL
        )`;
        await sql`CREATE TABLE IF NOT EXISTS nivas_rate_limits (
          rate_key text PRIMARY KEY,
          window_started timestamptz NOT NULL,
          attempts integer NOT NULL
        )`;
      })();
    }
    await ready;
  }

  return { sql, ensureReady };
}

module.exports = { createPostgresStore };
