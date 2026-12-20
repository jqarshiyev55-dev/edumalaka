// GET /api/subjects — fanlar röyxati
const { getSubjects } = require("../lib/questions");

module.exports = (req, res) => {
  res.status(200).json({ subjects: getSubjects() });
};
