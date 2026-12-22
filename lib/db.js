// Maʼlumotlar bazasi (Neon Postgres). Vercel'da Neon ulanganda DATABASE_URL özi paydo böladi.
// Jadvallar birinçi murojaatda avtomatik yaratiladi — qöl bilan hec nima qiliş şart emas.
const { neon, types } = require("@neondatabase/serverless");

// DATE turini matn (YYYY-MM-DD) körinişida qoldiramiz: vaqt mintaqasi xatolarining oldini oladi
types.setTypeParser(1082, (v) => v);

const URL = process.env.DATABASE_URL || process.env.POSTGRES_URL || "";
let sql = null;
let ready = null;

function hasDb() {
  return Boolean(URL) || Boolean(global.__testQuery);
}

async function raw(text, params = []) {
  if (global.__testQuery) return global.__testQuery(text, params); // faqat sinov uçun
  if (!sql) sql = neon(URL);
  return sql.query(text, params);
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS teachers (
    id SERIAL PRIMARY KEY,
    tg_id BIGINT UNIQUE NOT NULL,
    tg_username TEXT,
    full_name TEXT,
    tuman TEXT,
    maktab TEXT,
    subject TEXT,
    step TEXT NOT NULL DEFAULT 'name',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS assignments (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    subject TEXT NOT NULL,
    q_count INT NOT NULL,
    deadline DATE NOT NULL,
    pass_pct INT NOT NULL DEFAULT 60,
    target TEXT NOT NULL DEFAULT 'subject',
    reminded BOOLEAN NOT NULL DEFAULT false,
    reported BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS attempts (
    id SERIAL PRIMARY KEY,
    assignment_id INT NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
    teacher_id INT NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
    seed INT NOT NULL,
    pos INT NOT NULL DEFAULT 0,
    score INT NOT NULL DEFAULT 0,
    total INT NOT NULL,
    status TEXT NOT NULL DEFAULT 'in_progress',
    answers JSONB NOT NULL DEFAULT '{}'::jsonb,
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    finished_at TIMESTAMPTZ,
    UNIQUE (assignment_id, teacher_id)
  )`,
  `CREATE TABLE IF NOT EXISTS admins (
    tg_id BIGINT PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
];

async function q(text, params) {
  if (!ready) {
    ready = (async () => { for (const s of SCHEMA) await raw(s); })();
    ready.catch(() => { ready = null; });
  }
  await ready;
  return raw(text, params);
}

module.exports = { q, hasDb };
