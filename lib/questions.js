// Savollar bazasi: data/questions.json faylidan öqiladi.
// Yangi savol qöşiş uçun faqat öşa JSON faylni tahrirlang.
const data = require("../data/questions.json");

const LETTERS = ["A", "B", "C", "D", "E", "F"];

function getSubjects() {
  return data.subjects.map((s) => ({
    ...s,
    count: (data.questions[s.key] || []).length,
  }));
}

function getSubject(key) {
  return data.subjects.find((s) => s.key === key) || null;
}

function getQuestions(subjectKey) {
  return data.questions[subjectKey] || [];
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

// Variantlar tartibi: har savol uçun alohida aralaştiriladi.
// Natija: körsatiladigan örinlar böyiça asl variant raqamlari.
function optionOrder(question, seed, questionId) {
  return mixed(question.options.length, seed * 7919 + questionId * 104729 + 1);
}

module.exports = {
  LETTERS, getSubjects, getSubject, getQuestions, getQuestion,
  newSeed, testOrder, optionOrder,
};
