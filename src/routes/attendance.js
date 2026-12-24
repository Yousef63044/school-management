'use strict';
const express = require('express');
const { ApiError } = require('../lib/errors');
const v = require('../lib/validate');
const { requireAuth, requireRole } = require('../lib/auth');
const { teacherCourseIds, assertCourseAccess } = require('../lib/access');
const { logActivity } = require('../lib/log');

module.exports = (db) => {
  const router = express.Router();
  router.use(requireAuth);

  function courseOrThrow(courseId) {
    const course = db.prepare('SELECT id, code, name, class_name FROM courses WHERE id = ?').get(courseId);
    if (!course) throw ApiError.notFound('المقرر غير موجود');
    return course;
  }

  /** كشف الحصة: قائمة الطلاب مع حالة الحضور المسجّلة (أو null). */
  router.get('/session', (req, res) => {
    const courseId = v.idParam(req.query.course_id, 'معرّف المقرر');
    assertCourseAccess(db, req.user, courseId);
    const course = courseOrThrow(courseId);
    const date = v.date(req.query, 'date', { label: 'التاريخ' }) || new Date().toISOString().slice(0, 10);
    const roster = db.prepare(`
      SELECT s.id AS student_id, s.full_name, s.student_no, e.id AS enrollment_id,
             a.status, a.note, a.id AS attendance_id
      FROM enrollments e
      JOIN students s ON s.id = e.student_id
      LEFT JOIN attendance a ON a.enrollment_id = e.id AND a.session_date = ?
      WHERE e.course_id = ? AND s.status = 'active'
      ORDER BY s.full_name COLLATE NOCASE`).all(date, courseId);
    res.json({ data: { course, date, roster } });
  });

  /** حفظ الحصة كاملة (upsert لكل طالب). */
  router.post('/session', requireRole('admin', 'teacher'), (req, res) => {
    const body = req.body || {};
    const val = new v.Validator(body);
    const courseId = val.int('course_id', { label: 'المقرر', required: true, min: 1 });
    assertCourseAccess(db, req.user, courseId);
    courseOrThrow(courseId);
    const date = val.date('date', { label: 'التاريخ', required: true });
    val.throwIfErrors();
    const records = Array.isArray(body.records) ? body.records : null;
    if (!records || !records.length) throw ApiError.validation({ records: 'لا توجد سجلات للحفظ' });

    const findEnrollment = db.prepare('SELECT id FROM enrollments WHERE course_id = ? AND student_id = ?');
    const upsert = db.prepare(`
      INSERT INTO attendance (enrollment_id, session_date, status, note, recorded_by)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (enrollment_id, session_date)
      DO UPDATE SET status = excluded.status, note = excluded.note, recorded_by = excluded.recorded_by`);

    let saved = 0;
    const errors = [];
    db.transaction(() => {
      for (const rec of records) {
        const studentId = Number(rec.student_id);
        if (!v.ATTENDANCE.includes(rec.status)) {
          errors.push({ student_id: studentId, message: 'حالة حضور غير صالحة' });
          continue;
        }
        const enrollment = findEnrollment.get(courseId, studentId);
        if (!enrollment) { errors.push({ student_id: studentId, message: 'الطالب غير مسجل' }); continue; }
        upsert.run(enrollment.id, date, rec.status, rec.note ? String(rec.note).slice(0, 200) : null, req.user.id);
        saved += 1;
      }
    })();
    logActivity(db, req.user, 'update', 'attendance', `تسجيل حضور ${saved} طالبًا — ${date}`);
    res.json({ data: { saved, errors, date, course_id: courseId } });
  });

  /** قائمة سجلات الحضور مع فلاتر. */
  router.get('/', (req, res) => {
    const where = [];
    const params = [];
    if (req.user.role === 'teacher') {
      const ids = teacherCourseIds(db, req.user);
      where.push(`c.id IN (${ids.length ? ids.map(() => '?').join(',') : 'NULL'})`);
      params.push(...ids);
    }
    if (req.query.course_id) { where.push('c.id = ?'); params.push(Number(req.query.course_id)); }
    if (req.query.student_id) { where.push('s.id = ?'); params.push(Number(req.query.student_id)); }
    if (req.query.status) { where.push('a.status = ?'); params.push(req.query.status); }
    if (req.query.from) { where.push('a.session_date >= ?'); params.push(v.date(req.query, 'from', { label: 'من تاريخ', required: true })); }
    if (req.query.to) { where.push('a.session_date <= ?'); params.push(v.date(req.query, 'to', { label: 'إلى تاريخ', required: true })); }
    const page = Math.max(1, Number(req.query.page) || 1);
    const perPage = Math.min(200, Math.max(5, Number(req.query.per_page) || 50));
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const base = `FROM attendance a
      JOIN enrollments e ON e.id = a.enrollment_id
      JOIN students s ON s.id = e.student_id
      JOIN courses c ON c.id = e.course_id`;
    const total = db.prepare(`SELECT COUNT(*) AS c ${base} ${whereSql}`).get(...params).c;
    const rows = db.prepare(`
      SELECT a.id, a.session_date, a.status, a.note, s.id AS student_id, s.full_name AS student_name,
             s.student_no, c.id AS course_id, c.code AS course_code, c.name AS course_name
      ${base} ${whereSql} ORDER BY a.session_date DESC, s.full_name LIMIT ? OFFSET ?`)
      .all(...params, perPage, (page - 1) * perPage);
    res.json({ data: rows, meta: { page, per_page: perPage, total, pages: Math.max(1, Math.ceil(total / perPage)) } });
  });

  /** ملخّص حضور المقرر: نسبة كل طالب + الحصص المتاحة. */
  router.get('/summary', (req, res) => {
    const courseId = v.idParam(req.query.course_id, 'معرّف المقرر');
    assertCourseAccess(db, req.user, courseId);
    const course = courseOrThrow(courseId);
    const sessions = db.prepare(`
      SELECT a.session_date, COUNT(*) AS total,
             SUM(CASE WHEN a.status IN ('present','late') THEN 1 ELSE 0 END) AS attended,
             SUM(CASE WHEN a.status = 'absent' THEN 1 ELSE 0 END) AS absent
      FROM attendance a JOIN enrollments e ON e.id = a.enrollment_id
      WHERE e.course_id = ? GROUP BY a.session_date ORDER BY a.session_date DESC`).all(courseId);
    const students = db.prepare(`
      SELECT s.id AS student_id, s.full_name, s.student_no,
             y.sessions, y.attended, y.absent, y.late, y.excused, y.attendance_rate
      FROM enrollments e
      JOIN students s ON s.id = e.student_id
      LEFT JOIN v_enrollment_attendance y ON y.enrollment_id = e.id
      WHERE e.course_id = ? ORDER BY COALESCE(y.attendance_rate, 101), s.full_name`).all(courseId);
    res.json({ data: { course, sessions, students } });
  });

  return router;
};
