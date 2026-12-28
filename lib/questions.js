// Savollar bazasi: data/questions.json fayli + boşqaruv sahifasidan Excel orqali yuklangan savollar (maʼlumotlar bazasida).
// Fayldagi savollar birinçi turadi, yuklanganlari ulardan keyin qöşiladi.
const data = require("../data/questions.json");
const { q: dbq, hasDb } = require("./db");

let extra = {};          // { fan: [savol, ...] } — bazadan
let edits = {};          // { fan: { raqam: savol } } — fayldagi savollarning tahrirlangan nusxalari
let loadedAt = 0;
const merged = {};
function qs(key) {
  if (!merged[key]) {
    const e = edits[key] || {};
    merged[key] = (data.questions[key] || []).map((x, i) => e[i] || x).concat(extra[key] || []);
  }
  return merged[key];
}
// Har sörov boşida çaqiriladi; bazani 60 soniyada bir marta yangilaydi
async function refreshBank(force) {
  if (!hasDb() || (!force && Date.now() - loadedAt < 60000)) return;
  try {
    const rows = await dbq(`SELECT id, subject, topic, question, options, answer, image FROM bank_questions ORDER BY id`);
    const next = {};
    for (const r of rows) (next[r.subject] = next[r.subject] || []).push({ q: r.question, options: r.options, answer: r.answer, _bid: r.id, ...(r.topic ? { topic: r.topic } : {}), ...(r.image ? { image: r.image } : {}) });
    let er = [];
    try { er = await dbq(`SELECT subject, idx, topic, question, options, answer, image FROM question_edits`); } catch { /* jadval hali yöq */ }
    const ne = {};
    for (const r of er) (ne[r.subject] = ne[r.subject] || {})[r.idx] = { q: r.question, options: r.options, answer: r.answer, ...(r.topic ? { topic: r.topic } : {}), ...(r.image ? { image: r.image } : {}) };
    extra = next;
    edits = ne;
    for (const k of Object.keys(merged)) delete merged[k];
    loadedAt = Date.now();
  } catch (err) { console.error("Savollar bazasini öqib bölmadi:", err.message); }
}

const LETTERS = ["A", "B", "C", "D", "E", "F"];

function getSubjects() {
  return data.subjects.map((s) => ({
    ...s,
    count: qs(s.key).length,
    topics: getTopics(s.key),
  }));
}

// Fan mavzulari: bankdagi tartibda (birinçi uçragan joyi böyiça), har biridagi savollar soni bilan
function getTopics(key) {
  const out = [];
  for (const q of qs(key)) {
    const name = q.topic || "Umumiy";
    const t = out.find((x) => x.name === name);
    if (t) t.count++; else out.push({ name, count: 1 });
  }
  return out;
}

// Mavzu savollari: [{id, ...savol}]
function topicQuestionIds(key, topic) {
  return qs(key).map((q, id) => ((q.topic || "Umumiy") === topic ? id : -1)).filter((id) => id >= 0);
}

function getSubject(key) {
  return data.subjects.find((s) => s.key === key) || null;
}

function getQuestions(subjectKey) {
  return qs(subjectKey);
}

function getQuestion(subjectKey, index) {
  const list = getQuestions(subjectKey);
  return list[index] || null;
}

// Uruğ (seed) asosidagi tasodifiy sonlar: bir xil seed — bir xil tartib.
// Bu Telegram botga maʼlumotlar bazasisiz test holatini saqlaşga imkon beradi.
function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mixed(n, seed) {
  const arr = Array.from({ length: n }, (_, i) => i);
  const r = rng(seed);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function newSeed() {
  return 1 + Math.floor(Math.random() * 999999);
}

// Testdagi savollar tartibi: bankdan tasodifiy `count` ta savol (asl raqamlari)
function testOrder(subjectKey, seed, count) {
  const total = getQuestions(subjectKey).length;
  return mixed(total, seed).slice(0, Math.min(count, total));
}

// Mavzu testi: shu mavzu savollaridan tasodifiy tartib
function topicOrder(subjectKey, topic, seed, count) {
  const ids = topicQuestionIds(subjectKey, topic);
  return mixed(ids.length, seed).slice(0, Math.min(count, ids.length)).map((k) => ids[k]);
}

// Variantlar tartibi: har savol uçun alohida aralaştiriladi.
// Natija: körsatiladigan örinlar böyiça asl variant raqamlari.
function optionOrder(question, seed, questionId) {
  return mixed(question.options.length, seed * 7919 + questionId * 104729 + 1);
}

// Hamma öqituvçilar uçun umumiy bloklar (fan emas)
const COMMON = ["ped", "kasb"];
function isCommon(key) { return COMMON.includes(key); }

module.exports = { COMMON, isCommon,
  LETTERS, refreshBank, fileQuestions: (k) => data.questions[k] || [], getSubjects, getSubject, getQuestions, getQuestion,
  newSeed, testOrder, optionOrder, getTopics, topicQuestionIds, topicOrder,
};
