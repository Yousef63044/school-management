'use strict';
const { ApiError } = require('./errors');

/** معرفات المقررات التي يدرّسها المستخدم (للمعلم). */
function teacherCourseIds(db, user) {
  if (!user || user.role !== 'teacher' || !user.teacher_id) return [];
  return db.prepare('SELECT id FROM courses WHERE teacher_id = ?').all(user.teacher_id).map((r) => r.id);
}

/** يرمي خطأ 403 إن لم يكن المقرر ضمن مقررات المعلم. */
function assertCourseAccess(db, user, courseId) {
  if (user.role === 'admin') return;
  const ids = teacherCourseIds(db, user);
  if (!ids.includes(Number(courseId))) {
    throw ApiError.forbidden('هذا المقرر ليس ضمن مقرراتك');
  }
}

function courseOfEnrollment(db, enrollmentId) {
  const row = db.prepare('SELECT course_id, student_id FROM enrollments WHERE id = ?').get(enrollmentId);
  if (!row) throw ApiError.notFound('التسجيل غير موجود');
  return row;
}

module.exports = { teacherCourseIds, assertCourseAccess, courseOfEnrollment };
