'use strict';
const express = require('express');
const { requireAuth } = require('../lib/auth');
const { teacherCourseIds } = require('../lib/access');

module.exports = (db) => {
  const router = express.Router();
  router.use(requireAuth);

  router.get('/', (req, res) => {
    const isTeacher = req.user.role === 'teacher';
    const ids = isTeacher ? teacherCourseIds(db, req.user) : [];
    const courseFilter = isTeacher
      ? `AND c.id IN (${ids.length ? ids.map(() => '?').join(',') : 'NULL'})`
      : '';
    const inCourses = isTeacher
      ? `AND e.course_id IN (${ids.length ? ids.map(() => '?').join(',') : 'NULL'})`
      : '';
    const p = isTeacher ? ids : [];

    const studentScope = isTeacher ? `JOIN enrollments e ON e.student_id = s.id ${inCourses}` : '';

    const kpis = isTeacher
      ? {
          students: db.prepare(`SELECT COUNT(DISTINCT s.id) AS c FROM students s
                                JOIN enrollments e ON e.student_id = s.id
                                WHERE e.course_id IN (${ids.length ? ids.map(() => '?').join(',') : 'NULL'})
                                  AND s.status = 'active'`).get(...ids).c,
          courses: ids.length,
          sessions_this_week: db.prepare(`SELECT COUNT(DISTINCT a.session_date) AS c FROM attendance a
                                          JOIN enrollments e ON e.id = a.enrollment_id
                                          WHERE e.course_id IN (${ids.length ? ids.map(() => '?').join(',') : 'NULL'})
                                            AND a.session_date >= date('now','-7 day')`).get(...ids).c,
          teachers: null,
        }
      : {
          students: db.prepare("SELECT COUNT(*) AS c FROM students WHERE status = 'active'").get().c,
          teachers: db.prepare("SELECT COUNT(*) AS c FROM teachers WHERE status = 'active'").get().c,
          courses: db.prepare('SELECT COUNT(*) AS c FROM courses').get().c,
          sessions_this_week: db.prepare(`SELECT COUNT(DISTINCT session_date) AS c FROM attendance
                                          WHERE session_date >= date('now','-7 day')`).get().c,
        };

    const attendanceRate = db.prepare(`
      SELECT ROUND(100.0 * SUM(CASE WHEN a.status IN ('present','late') THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0), 1) AS rate
      FROM attendance a JOIN enrollments e ON e.id = a.enrollment_id
      JOIN courses c ON c.id = e.course_id
      WHERE a.session_date >= date('now', '-29 day') ${courseFilter}`).get(...p).rate;

    const avgGrade = db.prepare(`
      SELECT ROUND(AVG(x.percentage), 1) AS avg FROM v_enrollment_scores x
      JOIN courses c ON c.id = x.course_id
      WHERE x.percentage IS NOT NULL ${courseFilter}`).get(...p).avg;

    const byCourse = db.prepare(`
      SELECT c.id, c.code, c.name, c.class_name, t.full_name AS teacher_name,
             (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) AS students,
             (SELECT ROUND(AVG(x.percentage), 1) FROM v_enrollment_scores x
                JOIN enrollments e ON e.id = x.enrollment_id WHERE e.course_id = c.id) AS avg_grade,
             (SELECT ROUND(100.0 * SUM(CASE WHEN a.status IN ('present','late') THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0), 1)
                FROM attendance a JOIN enrollments e ON e.id = a.enrollment_id WHERE e.course_id = c.id) AS attendance_rate
      FROM courses c LEFT JOIN teachers t ON t.id = c.teacher_id
      WHERE 1 = 1 ${courseFilter}
      ORDER BY avg_grade IS NULL, avg_grade DESC`).all(...p);

    const dailyAttendance = db.prepare(`
      SELECT a.session_date AS date, COUNT(*) AS total,
             SUM(CASE WHEN a.status IN ('present','late') THEN 1 ELSE 0 END) AS attended
      FROM attendance a JOIN enrollments e ON e.id = a.enrollment_id
      JOIN courses c ON c.id = e.course_id
      WHERE a.session_date >= date('now', '-55 day') ${courseFilter}
      GROUP BY a.session_date ORDER BY a.session_date`).all(...p);

    const byClass = db.prepare(`
      SELECT s.class_name AS class_name, COUNT(DISTINCT s.id) AS students
      FROM students s ${studentScope}
      WHERE s.status = 'active'
      GROUP BY s.class_name ORDER BY s.class_name`).all(...p);

    const breakdown = db.prepare(`
      SELECT a.status, COUNT(*) AS count
      FROM attendance a JOIN enrollments e ON e.id = a.enrollment_id
      JOIN courses c ON c.id = e.course_id
      WHERE a.session_date >= date('now', '-29 day') ${courseFilter}
      GROUP BY a.status`).all(...p);

    const atRisk = db.prepare(`
      SELECT * FROM (
        SELECT s.id, s.full_name, s.class_name,
               (SELECT ROUND(100.0 * SUM(CASE WHEN a.status IN ('present','late') THEN 1 ELSE 0 END) / NULLIF(COUNT(*),0), 1)
                  FROM attendance a JOIN enrollments e ON e.id = a.enrollment_id WHERE e.student_id = s.id) AS attendance_rate,
               (SELECT ROUND(AVG(x.percentage), 1) FROM v_enrollment_scores x WHERE x.student_id = s.id) AS avg_grade
        FROM students s
        WHERE s.status = 'active'
        ${isTeacher ? `AND EXISTS (SELECT 1 FROM enrollments e2 WHERE e2.student_id = s.id AND e2.course_id IN (${ids.length ? ids.map(() => '?').join(',') : 'NULL'}))` : ''}
      )
      WHERE (attendance_rate IS NOT NULL AND attendance_rate < 85) OR (avg_grade IS NOT NULL AND avg_grade < 62)
      ORDER BY COALESCE(avg_grade, 100) ASC, COALESCE(attendance_rate, 100) ASC
      LIMIT 6`).all(...(isTeacher ? ids : []));

    const activity = db.prepare(`
      SELECT id, user_name, action, entity, entity_label, created_at FROM activity_log
      ${isTeacher ? 'WHERE user_id = ?' : ''}
      ORDER BY id DESC LIMIT 6`).all(...(isTeacher ? [req.user.id] : []));

    res.json({
      data: {
        role: req.user.role,
        scope_label: isTeacher ? (req.user.teacher ? `مقررات ${req.user.teacher.full_name}` : 'مقرراتي') : 'المدرسة كلها',
        kpis: { ...kpis, attendance_rate: attendanceRate, avg_grade: avgGrade },
        by_course: byCourse,
        attendance_trend: dailyAttendance,
        by_class: byClass,
        attendance_breakdown: breakdown,
        at_risk: atRisk,
        activity,
        generated_at: new Date().toISOString(),
      },
    });
  });

  return router;
};
