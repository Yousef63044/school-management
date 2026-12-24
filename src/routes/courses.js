'use strict';
const express = require('express');
const { ApiError } = require('../lib/errors');
const v = require('../lib/validate');
const { requireAuth, requireRole } = require('../lib/auth');
const { assertCourseAccess } = require('../lib/access');
const { logActivity } = require('../lib/log');

const SELECT_COURSE = `
  SELECT c.id, c.code, c.name, c.class_name, c.term, c.weekly_hours, c.room, c.capacity,
         c.teacher_id, t.full_name AS teacher_name, t.subject AS teacher_subject,
         (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) AS students_count,
         (SELECT ROUND(AVG(x.percentage), 1) FROM v_enrollment_scores x
            JOIN enrollments e ON e.id = x.enrollment_id WHERE e.course_id = c.id) AS avg_grade,
         (SELECT ROUND(100.0 * SUM(CASE WHEN a.status IN ('present','late') THEN 1 ELSE 0 END) / COUNT(*), 1)
            FROM attendance a JOIN enrollments e ON e.id = a.enrollment_id
           WHERE e.course_id = c.id) AS attendance_rate
  FROM courses c LEFT JOIN teachers t ON t.id = c.teacher_id`;

module.exports = (db) => {
  const router = express.Router();
  router.use(requireAuth);

  router.get('/', (req, res) => {
    const where = [];
    const params = [];
    if (req.user.role === 'teacher') {
      where.push('c.teacher_id = ?');
      params.push(req.user.teacher_id || -1);
    }
    const q = (req.query.q || '').trim();
    if (q) { where.push('(c.name LIKE ? OR c.code LIKE ?)'); params.push(`%${q}%`, `%${q}%`); }
    if (req.query.class_name) { where.push('c.class_name = ?'); params.push(req.query.class_name); }
    if (req.query.teacher_id) { where.push('c.teacher_id = ?'); params.push(Number(req.query.teacher_id)); }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const rows = db.prepare(`${SELECT_COURSE} ${whereSql} ORDER BY c.class_name, c.name COLLATE NOCASE`).all(...params);
    res.json({ data: rows, meta: { total: rows.length } });
  });

  router.get('/:id', (req, res) => {
    const id = v.idParam(req.params.id, 'معرّف المقرر');
    assertCourseAccess(db, req.user, id);
    const course = db.prepare(`${SELECT_COURSE} WHERE c.id = ?`).get(id);
    if (!course) throw ApiError.notFound('المقرر غير موجود');

    const roster = db.prepare(`
      SELECT s.id AS student_id, s.student_no, s.full_name, e.id AS enrollment_id,
             x.percentage, x.graded_count, y.attendance_rate, y.absent, y.sessions
      FROM enrollments e
      JOIN students s ON s.id = e.student_id
      LEFT JOIN v_enrollment_scores x ON x.enrollment_id = e.id
      LEFT JOIN v_enrollment_attendance y ON y.enrollment_id = e.id
      WHERE e.course_id = ? ORDER BY s.full_name COLLATE NOCASE`).all(id);

    const assessments = db.prepare(`
      SELECT g.assessment, g.title, g.max_score, COUNT(*) AS graded,
             ROUND(AVG(100.0 * g.score / g.max_score), 1) AS avg_percentage
      FROM grades g JOIN enrollments e ON e.id = g.enrollment_id
      WHERE e.course_id = ? GROUP BY g.assessment, g.title, g.max_score
      ORDER BY MIN(g.graded_at)`).all(id);

    const recentSessions = db.prepare(`
      SELECT a.session_date,
             SUM(CASE WHEN a.status IN ('present','late') THEN 1 ELSE 0 END) AS attended,
             COUNT(*) AS total
      FROM attendance a JOIN enrollments e ON e.id = a.enrollment_id
      WHERE e.course_id = ? GROUP BY a.session_date ORDER BY a.session_date DESC LIMIT 8`).all(id);

    res.json({ data: { course, roster, assessments, recent_sessions: recentSessions } });
  });

  router.post('/', requireRole('admin'), (req, res) => {
    const body = req.body || {};
    const val = new v.Validator(body);
    const payload = {
      code: val.str('code', { label: 'رمز المقرر', required: true, max: 20 }).toUpperCase(),
      name: val.str('name', { label: 'اسم المقرر', required: true, max: 120 }),
      teacher_id: val.int('teacher_id', { label: 'المعلم', min: 1 }),
      class_name: val.str('class_name', { label: 'الصف', required: true, max: 60 }),
      term: val.str('term', { label: 'الفصل الدراسي', required: true, max: 60 }),
      weekly_hours: val.int('weekly_hours', { label: 'الحصص الأسبوعية', min: 1, max: 12 }) || 3,
      room: val.str('room', { label: 'القاعة', max: 40 }),
      capacity: val.int('capacity', { label: 'السعة', min: 1, max: 60 }) || 30,
    };
    val.throwIfErrors();
    if (db.prepare('SELECT 1 FROM courses WHERE code = ?').get(payload.code)) {
      throw ApiError.conflict('رمز المقرر مستخدم بالفعل', { code: 'رمز المقرر مستخدم بالفعل' });
    }
    if (payload.teacher_id && !db.prepare('SELECT 1 FROM teachers WHERE id = ?').get(payload.teacher_id)) {
      throw ApiError.validation({ teacher_id: 'المعلم غير موجود' });
    }
    const info = db.prepare(`INSERT INTO courses (code, name, teacher_id, class_name, term, weekly_hours, room, capacity)
                             VALUES (@code, @name, @teacher_id, @class_name, @term, @weekly_hours, @room, @capacity)`).run(payload);
    // تسجيل طلاب الصف تلقائيًا
    const added = db.prepare(`INSERT OR IGNORE INTO enrollments (student_id, course_id)
                              SELECT id, ? FROM students WHERE class_name = ? AND status = 'active'`)
      .run(info.lastInsertRowid, payload.class_name).changes;
    logActivity(db, req.user, 'create', 'course', `إضافة المقرر ${payload.name} (${payload.code})`);
    res.status(201).json({
      data: { course: db.prepare(`${SELECT_COURSE} WHERE c.id = ?`).get(info.lastInsertRowid), enrolled_students: added },
    });
  });

  router.patch('/:id', requireRole('admin'), (req, res) => {
    const id = v.idParam(req.params.id, 'معرّف المقرر');
    const existing = db.prepare('SELECT * FROM courses WHERE id = ?').get(id);
    if (!existing) throw ApiError.notFound('المقرر غير موجود');
    const body = req.body || {};
    const val = new v.Validator(body);
    const patch = {};
    if ('code' in body) patch.code = val.str('code', { label: 'رمز المقرر', required: true, max: 20 }).toUpperCase();
    if ('name' in body) patch.name = val.str('name', { label: 'اسم المقرر', required: true, max: 120 });
    if ('teacher_id' in body) patch.teacher_id = val.int('teacher_id', { label: 'المعلم', min: 1 });
    if ('class_name' in body) patch.class_name = val.str('class_name', { label: 'الصف', required: true, max: 60 });
    if ('term' in body) patch.term = val.str('term', { label: 'الفصل الدراسي', required: true, max: 60 });
    if ('weekly_hours' in body) patch.weekly_hours = val.int('weekly_hours', { label: 'الحصص الأسبوعية', min: 1, max: 12 });
    if ('room' in body) patch.room = val.str('room', { label: 'القاعة', max: 40 });
    if ('capacity' in body) patch.capacity = val.int('capacity', { label: 'السعة', min: 1, max: 60 });
    val.throwIfErrors();
    if (!Object.keys(patch).length) throw ApiError.badRequest('لا توجد حقول للتحديث');
    if (patch.code && db.prepare('SELECT 1 FROM courses WHERE code = ? AND id <> ?').get(patch.code, id)) {
      throw ApiError.conflict('رمز المقرر مستخدم بالفعل', { code: 'رمز المقرر مستخدم بالفعل' });
    }
    const sets = Object.keys(patch).map((k) => `${k} = @${k}`).join(', ');
    db.prepare(`UPDATE courses SET ${sets} WHERE id = @id`).run({ ...patch, id });
    logActivity(db, req.user, 'update', 'course', `تحديث المقرر ${patch.name || existing.name}`);
    res.json({ data: { course: db.prepare(`${SELECT_COURSE} WHERE c.id = ?`).get(id) } });
  });

  router.delete('/:id', requireRole('admin'), (req, res) => {
    const id = v.idParam(req.params.id, 'معرّف المقرر');
    const existing = db.prepare('SELECT name FROM courses WHERE id = ?').get(id);
    if (!existing) throw ApiError.notFound('المقرر غير موجود');
    db.prepare('DELETE FROM courses WHERE id = ?').run(id);
    logActivity(db, req.user, 'delete', 'course', `حذف المقرر ${existing.name}`);
    res.json({ data: { deleted: true, id } });
  });

  /* سجل الطلاب في المقرر */
  router.post('/:id/students', requireRole('admin'), (req, res) => {
    const courseId = v.idParam(req.params.id, 'معرّف المقرر');
    const studentId = v.int(req.body || {}, 'student_id', { label: 'الطالب', required: true, min: 1 });
    if (!db.prepare('SELECT 1 FROM courses WHERE id = ?').get(courseId)) throw ApiError.notFound('المقرر غير موجود');
    if (!db.prepare('SELECT 1 FROM students WHERE id = ?').get(studentId)) throw ApiError.notFound('الطالب غير موجود');
    const info = db.prepare('INSERT OR IGNORE INTO enrollments (student_id, course_id) VALUES (?, ?)').run(studentId, courseId);
    if (!info.changes) throw ApiError.conflict('الطالب مسجل في هذا المقرر بالفعل');
    logActivity(db, req.user, 'create', 'enrollment', 'إضافة طالب إلى مقرر');
    res.status(201).json({ data: { enrolled: true } });
  });

  router.delete('/:id/students/:studentId', requireRole('admin'), (req, res) => {
    const courseId = v.idParam(req.params.id, 'معرّف المقرر');
    const studentId = v.idParam(req.params.studentId, 'معرّف الطالب');
    const info = db.prepare('DELETE FROM enrollments WHERE course_id = ? AND student_id = ?').run(courseId, studentId);
    if (!info.changes) throw ApiError.notFound('التسجيل غير موجود');
    logActivity(db, req.user, 'delete', 'enrollment', 'إزالة طالب من مقرر');
    res.json({ data: { removed: true } });
  });

  return router;
};
