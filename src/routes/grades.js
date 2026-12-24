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

  const select = `
    SELECT g.id, g.enrollment_id, g.assessment, g.title, g.score, g.max_score, g.graded_at,
           ROUND(100.0 * g.score / g.max_score, 1) AS percentage,
           s.id AS student_id, s.full_name AS student_name, s.student_no,
           c.id AS course_id, c.code AS course_code, c.name AS course_name
    FROM grades g
    JOIN enrollments e ON e.id = g.enrollment_id
    JOIN students s ON s.id = e.student_id
    JOIN courses c ON c.id = e.course_id`;

  function scope(req) {
    if (req.user.role === 'teacher') {
      const ids = teacherCourseIds(db, req.user);
      return { sql: `c.id IN (${ids.length ? ids.map(() => '?').join(',') : 'NULL'})`, params: ids };
    }
    return { sql: '1 = 1', params: [] };
  }

  router.get('/', (req, res) => {
    const s = scope(req);
    const where = [s.sql];
    const params = [...s.params];
    if (req.query.course_id) { where.push('c.id = ?'); params.push(Number(req.query.course_id)); }
    if (req.query.student_id) { where.push('s.id = ?'); params.push(Number(req.query.student_id)); }
    if (req.query.assessment) { where.push('g.assessment = ?'); params.push(req.query.assessment); }
    const page = Math.max(1, Number(req.query.page) || 1);
    const perPage = Math.min(200, Math.max(5, Number(req.query.per_page) || 50));
    const whereSql = `WHERE ${where.join(' AND ')}`;
    const total = db.prepare(`SELECT COUNT(*) AS c FROM grades g
      JOIN enrollments e ON e.id = g.enrollment_id JOIN courses c ON c.id = e.course_id
      JOIN students s ON s.id = e.student_id ${whereSql}`).get(...params).c;
    const rows = db.prepare(`${select} ${whereSql} ORDER BY g.graded_at DESC, g.id DESC LIMIT ? OFFSET ?`)
      .all(...params, perPage, (page - 1) * perPage);
    res.json({ data: rows, meta: { page, per_page: perPage, total, pages: Math.max(1, Math.ceil(total / perPage)) } });
  });

  /** الحفظ الجماعي لشاشة إدخال الدرجات: upsert لكل طالب. */
  router.post('/bulk', requireRole('admin', 'teacher'), (req, res) => {
    const body = req.body || {};
    const val = new v.Validator(body);
    const courseId = val.int('course_id', { label: 'المقرر', required: true, min: 1 });
    assertCourseAccess(db, req.user, courseId);
    const assessment = val.oneOf('assessment', v.ASSESSMENTS, { label: 'نوع التقييم', required: true });
    const title = val.str('title', { label: 'عنوان التقييم', required: true, max: 80 });
    const maxScore = val.num('max_score', { label: 'الدرجة العظمى', required: true, min: 1, max: 200 });
    const gradedAt = val.date('graded_at', { label: 'تاريخ التقييم' }) || new Date().toISOString().slice(0, 10);
    val.throwIfErrors();
    const entries = Array.isArray(body.entries) ? body.entries : null;
    if (!entries || !entries.length) throw ApiError.validation({ entries: 'لا توجد درجات للحفظ' });

    const findEnrollment = db.prepare('SELECT id FROM enrollments WHERE course_id = ? AND student_id = ?');
    const upsert = db.prepare(`
      INSERT INTO grades (enrollment_id, assessment, title, score, max_score, graded_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (enrollment_id, assessment, title)
      DO UPDATE SET score = excluded.score, max_score = excluded.max_score,
                    graded_at = excluded.graded_at, created_by = excluded.created_by`);

    let saved = 0;
    const errors = [];
    db.transaction(() => {
      for (const entry of entries) {
        const studentId = Number(entry.student_id);
        const score = entry.score === '' || entry.score === null || entry.score === undefined ? null : Number(entry.score);
        if (score === null) continue;
        if (!Number.isFinite(score) || score < 0 || score > maxScore) {
          errors.push({ student_id: studentId, message: `الدرجة يجب أن تكون بين 0 و${maxScore}` });
          continue;
        }
        const enrollment = findEnrollment.get(courseId, studentId);
        if (!enrollment) { errors.push({ student_id: studentId, message: 'الطالب غير مسجل في المقرر' }); continue; }
        upsert.run(enrollment.id, assessment, title, score, maxScore, gradedAt, req.user.id);
        saved += 1;
      }
    })();
    if (saved) logActivity(db, req.user, 'update', 'grades', `حفظ درجات «${title}» — ${saved} طالبًا`);
    res.json({ data: { saved, errors } });
  });

  router.post('/', requireRole('admin', 'teacher'), (req, res) => {
    const body = req.body || {};
    const val = new v.Validator(body);
    const assessment = val.oneOf('assessment', v.ASSESSMENTS, { label: 'نوع التقييم', required: true });
    const title = val.str('title', { label: 'عنوان التقييم', required: true, max: 80 });
    const score = val.num('score', { label: 'الدرجة', required: true, min: 0, max: 200 });
    const maxScore = val.num('max_score', { label: 'الدرجة العظمى', required: true, min: 1, max: 200 });
    val.throwIfErrors();
    if (score > maxScore) throw ApiError.validation({ score: 'الدرجة أكبر من الدرجة العظمى' });

    let enrollmentId = val.int('enrollment_id', { label: 'التسجيل', min: 1 });
    if (!enrollmentId) {
      const studentId = val.int('student_id', { label: 'الطالب', required: true, min: 1 });
      const courseId = val.int('course_id', { label: 'المقرر', required: true, min: 1 });
      assertCourseAccess(db, req.user, courseId);
      const row = db.prepare('SELECT id FROM enrollments WHERE student_id = ? AND course_id = ?').get(studentId, courseId);
      if (!row) throw ApiError.notFound('الطالب غير مسجل في هذا المقرر');
      enrollmentId = row.id;
    } else {
      const row = db.prepare('SELECT course_id FROM enrollments WHERE id = ?').get(enrollmentId);
      if (!row) throw ApiError.notFound('التسجيل غير موجود');
      assertCourseAccess(db, req.user, row.course_id);
    }
    const gradedAt = val.date('graded_at', { label: 'تاريخ التقييم' }) || new Date().toISOString().slice(0, 10);
    try {
      const info = db.prepare(`INSERT INTO grades (enrollment_id, assessment, title, score, max_score, graded_at, created_by)
                               VALUES (?, ?, ?, ?, ?, ?, ?)`)
        .run(enrollmentId, assessment, title, score, maxScore, gradedAt, req.user.id);
      logActivity(db, req.user, 'create', 'grades', `إضافة درجة «${title}»`);
      res.status(201).json({ data: { grade: db.prepare(`${select} WHERE g.id = ?`).get(info.lastInsertRowid) } });
    } catch (err) {
      if (String(err.message).includes('UNIQUE')) {
        throw ApiError.conflict('توجد درجة بهذا العنوان لهذا الطالب بالفعل', { title: 'الدرجة موجودة' });
      }
      throw err;
    }
  });

  router.patch('/:id', requireRole('admin', 'teacher'), (req, res) => {
    const id = v.idParam(req.params.id, 'معرّف الدرجة');
    const existing = db.prepare(`${select} WHERE g.id = ?`).get(id);
    if (!existing) throw ApiError.notFound('الدرجة غير موجودة');
    assertCourseAccess(db, req.user, existing.course_id);
    const body = req.body || {};
    const val = new v.Validator(body);
    const patch = {};
    if ('assessment' in body) patch.assessment = val.oneOf('assessment', v.ASSESSMENTS, { label: 'نوع التقييم', required: true });
    if ('title' in body) patch.title = val.str('title', { label: 'عنوان التقييم', required: true, max: 80 });
    if ('score' in body) patch.score = val.num('score', { label: 'الدرجة', required: true, min: 0, max: 200 });
    if ('max_score' in body) patch.max_score = val.num('max_score', { label: 'الدرجة العظمى', required: true, min: 1, max: 200 });
    if ('graded_at' in body) patch.graded_at = val.date('graded_at', { label: 'تاريخ التقييم', required: true });
    val.throwIfErrors();
    if (!Object.keys(patch).length) throw ApiError.badRequest('لا توجد حقول للتحديث');
    const next = { score: patch.score ?? existing.score, max_score: patch.max_score ?? existing.max_score };
    if (next.score > next.max_score) throw ApiError.validation({ score: 'الدرجة أكبر من الدرجة العظمى' });
    const sets = Object.keys(patch).map((k) => `${k} = @${k}`).join(', ');
    db.prepare(`UPDATE grades SET ${sets} WHERE id = @id`).run({ ...patch, id });
    logActivity(db, req.user, 'update', 'grades', `تعديل درجة — ${existing.student_name}`);
    res.json({ data: { grade: db.prepare(`${select} WHERE g.id = ?`).get(id) } });
  });

  router.delete('/:id', requireRole('admin', 'teacher'), (req, res) => {
    const id = v.idParam(req.params.id, 'معرّف الدرجة');
    const existing = db.prepare(`${select} WHERE g.id = ?`).get(id);
    if (!existing) throw ApiError.notFound('الدرجة غير موجودة');
    assertCourseAccess(db, req.user, existing.course_id);
    db.prepare('DELETE FROM grades WHERE id = ?').run(id);
    logActivity(db, req.user, 'delete', 'grades', `حذف درجة — ${existing.student_name}`);
    res.json({ data: { deleted: true, id } });
  });

  return router;
};
