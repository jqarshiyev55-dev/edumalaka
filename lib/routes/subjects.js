// GET /api/subjects — fanlar röyxati
const { refreshBank, getSubjects } = require("../questions");

module.exports = async (req, res) => {
  await refreshBank();
  res.status(200).json({ subjects: getSubjects() });
};
