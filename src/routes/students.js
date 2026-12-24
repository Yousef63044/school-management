'use strict';
const express = require('express');
const { ApiError } = require('../lib/errors');
const v = require('../lib/validate');
const { requireAuth, requireRole } = require('../lib/auth');
const { logActivity } = require('../lib/log');

const SORTS = {
  name: 's.full_name COLLATE NOCASE',
  class_name: 's.class_name',
  student_no: 's.student_no',
  newest: 's.id DESC',
};

const SELECT_STUDENT = `
  SELECT s.id, s.student_no, s.full_name, s.gender, s.birth_date, s.class_name,
         s.guardian_name, s.guardian_phone, s.status, s.enrolled_at,
         (SELECT ROUND(100.0 * SUM(CASE WHEN a.status IN ('present','late') THEN 1 ELSE 0 END) / COUNT(*), 1)
            FROM attendance a JOIN enrollments e ON e.id = a.enrollment_id
           WHERE e.student_id = s.id) AS attendance_rate,
         (SELECT ROUND(AVG(x.percentage), 1) FROM v_enrollment_scores x WHERE x.student_id = s.id) AS avg_grade,
         (SELECT COUNT(*) FROM enrollments e WHERE e.student_id = s.id) AS courses_count
  FROM students s`;

module.exports = (db) => {
  const router = express.Router();
  router.use(requireAuth);

  router.get('/', (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const perPage = Math.min(100, Math.max(5, Number(req.query.per_page) || 20));
    const where = [];
    const params = [];

    if (req.user.role === 'teacher') {
      if (!req.user.teacher_id) throw ApiError.forbidden();
      where.push(`EXISTS (SELECT 1 FROM enrollments e JOIN courses c ON c.id = e.course_id
                          WHERE e.student_id = s.id AND c.teacher_id = ?)`);
      params.push(req.user.teacher_id);
    }
    const q = (req.query.q || '').trim();
    if (q) {
      where.push('(s.full_name LIKE ? OR s.student_no LIKE ? OR s.guardian_phone LIKE ?)');
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }
    if (req.query.class_name) { where.push('s.class_name = ?'); params.push(req.query.class_name); }
    if (req.query.status) { where.push('s.status = ?'); params.push(req.query.status); }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const orderSql = SORTS[req.query.sort] || SORTS.name;

    const total = db.prepare(`SELECT COUNT(*) AS c FROM students s ${whereSql}`).get(...params).c;
    const rows = db.prepare(`${SELECT_STUDENT} ${whereSql} ORDER BY ${orderSql} LIMIT ? OFFSET ?`)
      .all(...params, perPage, (page - 1) * perPage);

    res.json({
      data: rows,
      meta: { page, per_page: perPage, total, pages: Math.max(1, Math.ceil(total / perPage)) },
    });
  });

  router.get('/:id', (req, res) => {
    const id = v.idParam(req.params.id, 'معرّف الطالب');
    const student = db.prepare(`${SELECT_STUDENT} WHERE s.id = ?`).get(id);
    if (!student) throw ApiError.notFound('الطالب غير موجود');
    if (req.user.role === 'teacher') {
      const shares = db.prepare(`SELECT 1 FROM enrollments e JOIN courses c ON c.id = e.course_id
                                 WHERE e.student_id = ? AND c.teacher_id = ?`).get(id, req.user.teacher_id);
      if (!shares) throw ApiError.forbidden('هذا الطالب ليس في مقرراتك');
    }

    const enrollments = db.prepare(`
      SELECT e.id AS enrollment_id, c.id AS course_id, c.code, c.name, c.class_name, c.term,
             t.full_name AS teacher_name,
             x.percentage, y.attendance_rate, y.sessions, y.absent
      FROM enrollments e
      JOIN courses c ON c.id = e.course_id
      LEFT JOIN teachers t ON t.id = c.teacher_id
      LEFT JOIN v_enrollment_scores x ON x.enrollment_id = e.id
      LEFT JOIN v_enrollment_attendance y ON y.enrollment_id = e.id
      WHERE e.student_id = ? ORDER BY c.name`).all(id);

    const grades = db.prepare(`
      SELECT g.id, g.assessment, g.title, g.score, g.max_score, g.graded_at,
             c.code AS course_code, c.name AS course_name
      FROM grades g
      JOIN enrollments e ON e.id = g.enrollment_id
      JOIN courses c ON c.id = e.course_id
      WHERE e.student_id = ? ORDER BY g.graded_at DESC, g.id DESC LIMIT 40`).all(id);

    const attendance = db.prepare(`
      SELECT a.id, a.session_date, a.status, a.note, c.code AS course_code, c.name AS course_name
      FROM attendance a
      JOIN enrollments e ON e.id = a.enrollment_id
      JOIN courses c ON c.id = e.course_id
      WHERE e.student_id = ? ORDER BY a.session_date DESC, a.id DESC LIMIT 24`).all(id);

    const breakdown = db.prepare(`
      SELECT a.status, COUNT(*) AS count FROM attendance a
      JOIN enrollments e ON e.id = a.enrollment_id
      WHERE e.student_id = ? GROUP BY a.status`).all(id);

    res.json({ data: { student, enrollments, grades, attendance, attendance_breakdown: breakdown } });
  });

  router.post('/', requireRole('admin'), (req, res) => {
    const body = req.body || {};
    const val = new v.Validator(body);
    const payload = {
      full_name: val.str('full_name', { label: 'اسم الطالب', required: true, max: 120 }),
      gender: val.oneOf('gender', ['male', 'female'], { label: 'الجنس', required: true }),
      class_name: val.str('class_name', { label: 'الصف', required: true, max: 60 }),
      birth_date: val.date('birth_date', { label: 'تاريخ الميلاد' }),
      guardian_name: val.str('guardian_name', { label: 'اسم ولي الأمر', max: 120 }),
      guardian_phone: val.phone('guardian_phone', { label: 'هاتف ولي الأمر' }),
      status: val.oneOf('status', ['active', 'graduated', 'withdrawn'], { label: 'الحالة' }) || 'active',
      enrolled_at: val.date('enrolled_at', { label: 'تاريخ التسجيل' }) || new Date().toISOString().slice(0, 10),
    };
    val.throwIfErrors();
    const studentNo = val.str('student_no', { label: 'رقم الطالب', max: 20 }) || nextStudentNo(db);
    if (db.prepare('SELECT 1 FROM students WHERE student_no = ?').get(studentNo)) {
      throw ApiError.conflict('رقم الطالب مستخدم بالفعل', { student_no: 'رقم الطالب مستخدم بالفعل' });
    }

    const info = db.prepare(`INSERT INTO students
      (student_no, full_name, gender, birth_date, class_name, guardian_name, guardian_phone, status, enrolled_at)
      VALUES (@student_no, @full_name, @gender, @birth_date, @class_name, @guardian_name, @guardian_phone, @status, @enrolled_at)`)
      .run({ ...payload, student_no: studentNo });

    let enrolled = 0;
    if (body.enroll_class_courses !== false) {
      const courses = db.prepare('SELECT id FROM courses WHERE class_name = ?').all(payload.class_name);
      const ins = db.prepare('INSERT OR IGNORE INTO enrollments (student_id, course_id) VALUES (?, ?)');
      for (const c of courses) { ins.run(info.lastInsertRowid, c.id); enrolled += 1; }
    }
    logActivity(db, req.user, 'create', 'student', `إضافة الطالب ${payload.full_name}`);
    const student = db.prepare(`${SELECT_STUDENT} WHERE s.id = ?`).get(info.lastInsertRowid);
    res.status(201).json({ data: { student, enrolled_courses: enrolled } });
  });

  router.patch('/:id', requireRole('admin'), (req, res) => {
    const id = v.idParam(req.params.id, 'معرّف الطالب');
    const existing = db.prepare('SELECT * FROM students WHERE id = ?').get(id);
    if (!existing) throw ApiError.notFound('الطالب غير موجود');
    const body = req.body || {};
    const val = new v.Validator(body);
    const patch = {};
    if ('full_name' in body) patch.full_name = val.str('full_name', { label: 'اسم الطالب', required: true, max: 120 });
    if ('gender' in body) patch.gender = val.oneOf('gender', ['male', 'female'], { label: 'الجنس', required: true });
    if ('class_name' in body) patch.class_name = val.str('class_name', { label: 'الصف', required: true, max: 60 });
    if ('birth_date' in body) patch.birth_date = val.date('birth_date', { label: 'تاريخ الميلاد' });
    if ('guardian_name' in body) patch.guardian_name = val.str('guardian_name', { label: 'اسم ولي الأمر', max: 120 });
    if ('guardian_phone' in body) patch.guardian_phone = val.phone('guardian_phone', { label: 'هاتف ولي الأمر' });
    if ('status' in body) patch.status = val.oneOf('status', ['active', 'graduated', 'withdrawn'], { label: 'الحالة', required: true });
    if ('student_no' in body) {
      const no = val.str('student_no', { label: 'رقم الطالب', required: true, max: 20 });
      const clash = db.prepare('SELECT 1 FROM students WHERE student_no = ? AND id <> ?').get(no, id);
      if (clash) throw ApiError.conflict('رقم الطالب مستخدم بالفعل', { student_no: 'رقم الطالب مستخدم بالفعل' });
      patch.student_no = no;
    }
    val.throwIfErrors();
    if (!Object.keys(patch).length) throw ApiError.badRequest('لا توجد حقول للتحديث');

    const sets = Object.keys(patch).map((k) => `${k} = @${k}`).join(', ');
    db.prepare(`UPDATE students SET ${sets} WHERE id = @id`).run({ ...patch, id });
    logActivity(db, req.user, 'update', 'student', `تحديث بيانات الطالب ${patch.full_name || existing.full_name}`);
    res.json({ data: { student: db.prepare(`${SELECT_STUDENT} WHERE s.id = ?`).get(id) } });
  });

  router.delete('/:id', requireRole('admin'), (req, res) => {
    const id = v.idParam(req.params.id, 'معرّف الطالب');
    const existing = db.prepare('SELECT full_name FROM students WHERE id = ?').get(id);
    if (!existing) throw ApiError.notFound('الطالب غير موجود');
    db.prepare('DELETE FROM students WHERE id = ?').run(id);
    logActivity(db, req.user, 'delete', 'student', `حذف الطالب ${existing.full_name}`);
    res.json({ data: { deleted: true, id } });
  });

  return router;
};

function nextStudentNo(db) {
  const row = db.prepare("SELECT student_no FROM students WHERE student_no LIKE 'S-%' ORDER BY id DESC LIMIT 1").get();
  const n = row ? Number(String(row.student_no).replace(/\D/g, '')) + 1 : 1001;
  return `S-${n}`;
}
