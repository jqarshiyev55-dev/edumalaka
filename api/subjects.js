// GET /api/subjects — fanlar ro'yxati
const { getSubjects } = require("../lib/questions");

module.exports = (req, res) => {
  res.status(200).json({ subjects: getSubjects() });
};
