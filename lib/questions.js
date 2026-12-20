// Savollar bazasi: data/questions.json faylidan o'qiladi.
// Yangi savol qo'shish uchun faqat o'sha JSON faylni tahrirlang.
const data = require("../data/questions.json");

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

const LETTERS = ["A", "B", "C", "D", "E", "F"];

module.exports = { getSubjects, getSubject, getQuestions, getQuestion, LETTERS };
