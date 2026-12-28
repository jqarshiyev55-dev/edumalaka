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
  // 5-bosqiç: şaxsiy natijalar, metodistga savollar, xizmat yozuvlari
  `ALTER TABLE teachers ADD COLUMN IF NOT EXISTS awaiting TEXT`,
  `CREATE TABLE IF NOT EXISTS results (
    id SERIAL PRIMARY KEY,
    teacher_id INT NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
    mode TEXT NOT NULL,
    subject TEXT NOT NULL,
    topic TEXT,
    score INT NOT NULL,
    total INT NOT NULL,
    seconds INT,
    weak JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS results_teacher ON results (teacher_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS qa (
    id SERIAL PRIMARY KEY,
    teacher_id INT REFERENCES teachers(id) ON DELETE SET NULL,
    subject TEXT,
    topic TEXT,
    question TEXT NOT NULL,
    answer TEXT,
    is_public BOOLEAN NOT NULL DEFAULT true,
    answered_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS bank_questions (
    id SERIAL PRIMARY KEY,
    subject TEXT NOT NULL,
    topic TEXT,
    question TEXT NOT NULL,
    options JSONB NOT NULL,
    answer INT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS meta (
    key TEXT PRIMARY KEY,
    value TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  // 6-bosqiç: xodimlar (rahbariyat, metodistlar), biriktiriş, röyxat, metodik yordam
  `CREATE TABLE IF NOT EXISTS staff (
    id SERIAL PRIMARY KEY,
    login TEXT UNIQUE NOT NULL,
    pass_hash TEXT NOT NULL,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL,
    subjects TEXT[] NOT NULL DEFAULT '{}',
    tg_id BIGINT,
    active BOOLEAN NOT NULL DEFAULT true,
    token_ver INT NOT NULL DEFAULT 1,
    failed INT NOT NULL DEFAULT 0,
    locked_until TIMESTAMPTZ,
    last_login TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `ALTER TABLE teachers ALTER COLUMN tg_id DROP NOT NULL`,
  `ALTER TABLE teachers ADD COLUMN IF NOT EXISTS login TEXT UNIQUE`,
  `ALTER TABLE teachers ADD COLUMN IF NOT EXISTS pass_hash TEXT`,
  `ALTER TABLE teachers ADD COLUMN IF NOT EXISTS failed INT NOT NULL DEFAULT 0`,
  `ALTER TABLE teachers ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ`,
  `ALTER TABLE teachers ADD COLUMN IF NOT EXISTS token_ver INT NOT NULL DEFAULT 1`,
  `ALTER TABLE teachers ADD COLUMN IF NOT EXISTS metodist_id INT REFERENCES staff(id) ON DELETE SET NULL`,
  `CREATE TABLE IF NOT EXISTS roster (
    id SERIAL PRIMARY KEY,
    full_name TEXT NOT NULL,
    tuman TEXT,
    maktab TEXT,
    subject TEXT,
    phone TEXT,
    note TEXT,
    teacher_id INT REFERENCES teachers(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS notes (
    id SERIAL PRIMARY KEY,
    staff_id INT REFERENCES staff(id) ON DELETE SET NULL,
    teacher_id INT NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
    text TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS admins (
    tg_id BIGINT PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  // 8-bosqiç: metodist topşiriqlari va savollarni tahrirlaş
  `ALTER TABLE assignments ADD COLUMN IF NOT EXISTS metodist_id INT REFERENCES staff(id) ON DELETE SET NULL`,
  `CREATE TABLE IF NOT EXISTS question_edits (
    subject TEXT NOT NULL,
    idx INT NOT NULL,
    topic TEXT,
    question TEXT NOT NULL,
    options JSONB NOT NULL,
    answer INT NOT NULL,
    staff_id INT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (subject, idx)
  )`,
  `ALTER TABLE bank_questions ADD COLUMN IF NOT EXISTS staff_id INT`,
  `ALTER TABLE bank_questions ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ`,
  // 9-bosqiç: fayllar, vazifalar (matn va fayl bilan javob), rasmli savollar
  `CREATE TABLE IF NOT EXISTS files (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    mime TEXT NOT NULL,
    size INT NOT NULL,
    data BYTEA NOT NULL,
    owner_kind TEXT NOT NULL,
    owner_id INT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `ALTER TABLE assignments ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'test'`,
  `ALTER TABLE assignments ADD COLUMN IF NOT EXISTS body TEXT`,
  `ALTER TABLE assignments ADD COLUMN IF NOT EXISTS files JSONB`,
  `CREATE TABLE IF NOT EXISTS submissions (
    id SERIAL PRIMARY KEY,
    assignment_id INT NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
    teacher_id INT NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
    text TEXT,
    files JSONB,
    status TEXT NOT NULL DEFAULT 'submitted',
    grade INT,
    feedback TEXT,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    checked_at TIMESTAMPTZ,
    UNIQUE (assignment_id, teacher_id)
  )`,
  `ALTER TABLE bank_questions ADD COLUMN IF NOT EXISTS image TEXT`,
  `ALTER TABLE question_edits ADD COLUMN IF NOT EXISTS image TEXT`,
  // 11-bosqiç: vaqtinçalik parol va rahbariyat xabarlari
  `ALTER TABLE staff ADD COLUMN IF NOT EXISTS must_change BOOLEAN NOT NULL DEFAULT false`,
  `CREATE TABLE IF NOT EXISTS staff_msgs (
    id SERIAL PRIMARY KEY,
    from_id INT REFERENCES staff(id) ON DELETE SET NULL,
    from_name TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'xabar',
    title TEXT NOT NULL,
    body TEXT,
    deadline DATE,
    to_all BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS staff_msg_to (
    msg_id INT NOT NULL REFERENCES staff_msgs(id) ON DELETE CASCADE,
    staff_id INT NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
    read_at TIMESTAMPTZ,
    done_at TIMESTAMPTZ,
    reply TEXT,
    PRIMARY KEY (msg_id, staff_id)
  )`,
  // 12-bosqiç: test masʼuli, metodist telefoni, parolni tiklaş, savolga eʼtiroz
  `ALTER TABLE staff ADD COLUMN IF NOT EXISTS phone TEXT`,
  `ALTER TABLE staff ADD COLUMN IF NOT EXISTS direction TEXT`,
  `ALTER TABLE teachers ADD COLUMN IF NOT EXISTS reset_count INT NOT NULL DEFAULT 0`,
  `ALTER TABLE teachers ADD COLUMN IF NOT EXISTS reset_code TEXT`,
  `ALTER TABLE teachers ADD COLUMN IF NOT EXISTS reset_exp TIMESTAMPTZ`,
  `ALTER TABLE teachers ADD COLUMN IF NOT EXISTS reset_tries INT NOT NULL DEFAULT 0`,
  `ALTER TABLE teachers ADD COLUMN IF NOT EXISTS reset_window TIMESTAMPTZ`,
  `CREATE TABLE IF NOT EXISTS question_reports (
    id SERIAL PRIMARY KEY,
    subject TEXT NOT NULL,
    qid INT,
    question TEXT,
    body TEXT NOT NULL,
    teacher_id INT REFERENCES teachers(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'new',
    reply TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`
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
