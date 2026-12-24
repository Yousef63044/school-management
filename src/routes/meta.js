'use strict';
const express = require('express');

const ASSESSMENT_LABELS = {
  quiz: 'اختبار قصير', homework: 'واجب', project: 'مشروع', monthly: 'اختبار شهري', final: 'اختبار نهائي',
};
const ATTENDANCE_LABELS = { present: 'حاضر', absent: 'غائب', late: 'متأخر', excused: 'بعذر' };

module.exports = (db) => {
  const router = express.Router();

  router.get('/', (req, res) => {
    const classes = db.prepare(`
      SELECT class_name AS name, COUNT(*) AS students FROM students
      WHERE status = 'active' GROUP BY class_name ORDER BY class_name
    `).all();
    const terms = db.prepare('SELECT DISTINCT term FROM courses ORDER BY term').all().map((r) => r.term);
    const subjects = db.prepare('SELECT DISTINCT subject FROM teachers ORDER BY subject').all().map((r) => r.subject);
    res.json({
      data: {
        classes: classes.map((c) => c.name),
        class_stats: classes,
        terms,
        subjects,
        assessments: Object.entries(ASSESSMENT_LABELS).map(([key, label]) => ({ key, label })),
        attendance_statuses: Object.entries(ATTENDANCE_LABELS).map(([key, label]) => ({ key, label })),
      },
    });
  });

  return router;
};

module.exports.ASSESSMENT_LABELS = ASSESSMENT_LABELS;
module.exports.ATTENDANCE_LABELS = ATTENDANCE_LABELS;
