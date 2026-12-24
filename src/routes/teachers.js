'use strict';
const express = require('express');
const { ApiError } = require('../lib/errors');
const v = require('../lib/validate');
const { requireAuth, requireRole } = require('../lib/auth');
const { logActivity } = require('../lib/log');

const SELECT_TEACHER = `
  SELECT t.id, t.full_name, t.email, t.phone, t.subject, t.hire_date, t.status,
         (SELECT COUNT(*) FROM courses c WHERE c.teacher_id = t.id) AS courses_count,
         (SELECT COUNT(DISTINCT e.student_id) FROM courses c
            JOIN enrollments e ON e.course_id = c.id WHERE c.teacher_id = t.id) AS students_count
  FROM teachers t`;

module.exports = (db) => {
  const router = express.Router();
  router.use(requireAuth);

  router.get('/', (req, res) => {
    const where = [];
    const params = [];
    const q = (req.query.q || '').trim();
    if (q) {
      where.push('(t.full_name LIKE ? OR t.subject LIKE ? OR t.email LIKE ?)');
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }
    if (req.query.status) { where.push('t.status = ?'); params.push(req.query.status); }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const rows = db.prepare(`${SELECT_TEACHER} ${whereSql} ORDER BY t.full_name COLLATE NOCASE`).all(...params);
    res.json({ data: rows, meta: { total: rows.length } });
  });

  router.get('/:id', (req, res) => {
    const id = v.idParam(req.params.id, 'معرّف المعلم');
    const teacher = db.prepare(`${SELECT_TEACHER} WHERE t.id = ?`).get(id);
    if (!teacher) throw ApiError.notFound('المعلم غير موجود');
    const courses = db.prepare(`
      SELECT c.id, c.code, c.name, c.class_name, c.term, c.weekly_hours,
             (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) AS students_count,
             (SELECT ROUND(AVG(x.percentage), 1) FROM v_enrollment_scores x
                JOIN enrollments e ON e.id = x.enrollment_id WHERE e.course_id = c.id) AS avg_grade
      FROM courses c WHERE c.teacher_id = ? ORDER BY c.name`).all(id);
    res.json({ data: { teacher, courses } });
  });

  router.post('/', requireRole('admin'), (req, res) => {
    const body = req.body || {};
    const val = new v.Validator(body);
    const payload = {
      full_name: val.str('full_name', { label: 'اسم المعلم', required: true, max: 120 }),
      email: val.email('email', { label: 'البريد الإلكتروني' }),
      phone: val.phone('phone', { label: 'الهاتف' }),
      subject: val.str('subject', { label: 'المادة', required: true, max: 60 }),
      hire_date: val.date('hire_date', { label: 'تاريخ التعيين' }),
      status: val.oneOf('status', ['active', 'inactive'], { label: 'الحالة' }) || 'active',
    };
    val.throwIfErrors();
    if (db.prepare('SELECT 1 FROM teachers WHERE email = ?').get(payload.email)) {
      throw ApiError.conflict('البريد الإلكتروني مستخدم بالفعل', { email: 'البريد الإلكتروني مستخدم بالفعل' });
    }
    const info = db.prepare(`INSERT INTO teachers (full_name, email, phone, subject, hire_date, status)
                             VALUES (@full_name, @email, @phone, @subject, @hire_date, @status)`).run(payload);
    logActivity(db, req.user, 'create', 'teacher', `إضافة المعلم ${payload.full_name}`);
    res.status(201).json({ data: { teacher: db.prepare(`${SELECT_TEACHER} WHERE t.id = ?`).get(info.lastInsertRowid) } });
  });

  router.patch('/:id', requireRole('admin'), (req, res) => {
    const id = v.idParam(req.params.id, 'معرّف المعلم');
    const existing = db.prepare('SELECT * FROM teachers WHERE id = ?').get(id);
    if (!existing) throw ApiError.notFound('المعلم غير موجود');
    const body = req.body || {};
    const val = new v.Validator(body);
    const patch = {};
    if ('full_name' in body) patch.full_name = val.str('full_name', { label: 'اسم المعلم', required: true, max: 120 });
    if ('email' in body) patch.email = val.email('email', { label: 'البريد الإلكتروني' });
    if ('phone' in body) patch.phone = val.phone('phone', { label: 'الهاتف' });
    if ('subject' in body) patch.subject = val.str('subject', { label: 'المادة', required: true, max: 60 });
    if ('hire_date' in body) patch.hire_date = val.date('hire_date', { label: 'تاريخ التعيين' });
    if ('status' in body) patch.status = val.oneOf('status', ['active', 'inactive'], { label: 'الحالة', required: true });
    val.throwIfErrors();
    if (!Object.keys(patch).length) throw ApiError.badRequest('لا توجد حقول للتحديث');
    if (patch.email && db.prepare('SELECT 1 FROM teachers WHERE email = ? AND id <> ?').get(patch.email, id)) {
      throw ApiError.conflict('البريد الإلكتروني مستخدم بالفعل', { email: 'البريد الإلكتروني مستخدم بالفعل' });
    }
    const sets = Object.keys(patch).map((k) => `${k} = @${k}`).join(', ');
    db.prepare(`UPDATE teachers SET ${sets} WHERE id = @id`).run({ ...patch, id });
    logActivity(db, req.user, 'update', 'teacher', `تحديث بيانات المعلم ${patch.full_name || existing.full_name}`);
    res.json({ data: { teacher: db.prepare(`${SELECT_TEACHER} WHERE t.id = ?`).get(id) } });
  });

  router.delete('/:id', requireRole('admin'), (req, res) => {
    const id = v.idParam(req.params.id, 'معرّف المعلم');
    const existing = db.prepare('SELECT full_name FROM teachers WHERE id = ?').get(id);
    if (!existing) throw ApiError.notFound('المعلم غير موجود');
    db.prepare('DELETE FROM teachers WHERE id = ?').run(id);
    logActivity(db, req.user, 'delete', 'teacher', `حذف المعلم ${existing.full_name}`);
    res.json({ data: { deleted: true, id } });
  });

  return router;
};
