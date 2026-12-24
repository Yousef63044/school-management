'use strict';
/**
 * اختبارات واجهة البرمجة: الصلاحيات، التحقق، وعمليات CRUD الحقيقية.
 * التشغيل: npm test
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');

const DB_FILE = path.join(os.tmpdir(), `school-test-${process.pid}-${Date.now()}.db`);
let server, base;

function cookiesFrom(res) {
  const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  return raw.map((c) => c.split(';')[0]).join('; ');
}

async function call(method, url, { body, cookie } = {}) {
  const res = await fetch(base + url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  return { status: res.status, json, cookie: cookiesFrom(res) };
}

async function login(email, password) {
  const res = await call('POST', '/api/auth/login', { body: { email, password } });
  assert.equal(res.status, 200, `فشل تسجيل الدخول ${email}`);
  return res.cookie;
}

let adminCookie, teacherCookie;

before(async () => {
  process.env.DATABASE_PATH = DB_FILE;
  execFileSync(process.execPath, ['src/db/seed.js', '--reset'], {
    cwd: path.join(__dirname, '..'), env: { ...process.env, DATABASE_PATH: DB_FILE }, stdio: 'pipe',
  });
  const { createApp } = require('../src/app');
  const { openDatabase } = require('../src/db');
  const app = createApp({ db: openDatabase(DB_FILE) });
  await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
  adminCookie = await login('admin@school.test', 'admin123');
  teacherCookie = await login('teacher@school.test', 'teacher123');
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  for (const suffix of ['', '-wal', '-shm']) fs.rmSync(DB_FILE + suffix, { force: true });
});

test('يرفض الوصول بدون تسجيل دخول', async () => {
  assert.equal((await call('GET', '/api/students')).status, 401);
  assert.equal((await call('GET', '/api/dashboard')).status, 401);
});

test('يرفض بيانات دخول خاطئة', async () => {
  const res = await call('POST', '/api/auth/login', { body: { email: 'admin@school.test', password: 'wrong' } });
  assert.equal(res.status, 401);
  assert.equal(res.json.error.code, 'invalid_credentials');
});

test('قائمة الطلاب مع ترقيم الصفحات', async () => {
  const res = await call('GET', '/api/students?per_page=10&page=2', { cookie: adminCookie });
  assert.equal(res.status, 200);
  assert.equal(res.json.data.length, 10);
  assert.equal(res.json.meta.total, 72);
  assert.equal(res.json.meta.page, 2);
});

test('البحث في الطلاب بالاسم', async () => {
  const all = await call('GET', '/api/students?per_page=1', { cookie: adminCookie });
  const name = all.json.data[0].full_name.split(' ')[0];
  const res = await call('GET', `/api/students?q=${encodeURIComponent(name)}`, { cookie: adminCookie });
  assert.equal(res.status, 200);
  assert.ok(res.json.data.length >= 1);
  assert.ok(res.json.data.every((s) => s.full_name.includes(name)));
});

test('CRUD كامل للطالب', async () => {
  const created = await call('POST', '/api/students', {
    cookie: adminCookie,
    body: {
      full_name: 'سلمى عبد الرحمن', gender: 'female', class_name: 'الصف الأول الثانوي',
      guardian_name: 'أحمد عبد الرحمن', guardian_phone: '01001234567',
    },
  });
  assert.equal(created.status, 201);
  const id = created.json.data.student.id;
  assert.ok(id);
  assert.equal(created.json.data.enrolled_courses, 3, 'يُسجَّل تلقائيًا في مقررات صفه');

  const patched = await call('PATCH', `/api/students/${id}`, {
    cookie: adminCookie, body: { guardian_phone: '01119998877', status: 'active' },
  });
  assert.equal(patched.status, 200);
  assert.equal(patched.json.data.student.guardian_phone, '01119998877');

  const detail = await call('GET', `/api/students/${id}`, { cookie: adminCookie });
  assert.equal(detail.status, 200);
  assert.equal(detail.json.data.enrollments.length, 3);

  const removed = await call('DELETE', `/api/students/${id}`, { cookie: adminCookie });
  assert.equal(removed.status, 200);
  assert.equal((await call('GET', `/api/students/${id}`, { cookie: adminCookie })).status, 404);
});

test('التحقق من المدخلات يعيد 422 مع الحقول', async () => {
  const res = await call('POST', '/api/students', { cookie: adminCookie, body: { gender: 'male' } });
  assert.equal(res.status, 422);
  assert.equal(res.json.error.code, 'validation_failed');
  assert.ok(res.json.error.fields.full_name);
  assert.ok(res.json.error.fields.class_name);
});

test('الدرجة لا تتجاوز الدرجة العظمى', async () => {
  const courses = await call('GET', '/api/courses', { cookie: adminCookie });
  const courseId = courses.json.data[0].id;
  const roster = await call('GET', `/api/courses/${courseId}`, { cookie: adminCookie });
  const studentId = roster.json.data.roster[0].student_id;
  const res = await call('POST', '/api/grades', {
    cookie: adminCookie,
    body: { student_id: studentId, course_id: courseId, assessment: 'quiz', title: 'اختبار قصير', score: 15, max_score: 10 },
  });
  assert.equal(res.status, 422);
});

test('المعلم يرى مقرراته فقط ولا يستطيع إنشاء معلم', async () => {
  const courses = await call('GET', '/api/courses', { cookie: teacherCookie });
  assert.equal(courses.status, 200);
  assert.equal(courses.json.data.length, 3);
  assert.ok(courses.json.data.every((c) => c.teacher_name === 'خالد المنصوري'));

  const forbidden = await call('POST', '/api/teachers', {
    cookie: teacherCookie,
    body: { full_name: 'معلم جديد', email: 'new@school.test', subject: 'الرياضيات' },
  });
  assert.equal(forbidden.status, 403);

  const studentCreate = await call('POST', '/api/students', {
    cookie: teacherCookie, body: { full_name: 'طالب', gender: 'male', class_name: 'الصف الأول الثانوي' },
  });
  assert.equal(studentCreate.status, 403);
});

test('المعلم لا يعدّل درجات مقرر ليس له', async () => {
  const all = await call('GET', '/api/courses', { cookie: adminCookie });
  const notMine = all.json.data.find((c) => c.teacher_name !== 'خالد المنصوري');
  const res = await call('POST', '/api/grades/bulk', {
    cookie: teacherCookie,
    body: {
      course_id: notMine.id, assessment: 'quiz', title: 'اختبار', max_score: 10,
      entries: [{ student_id: 1, score: 8 }],
    },
  });
  assert.equal(res.status, 403);
});

test('حفظ الدرجات الجماعي upsert', async () => {
  const courses = await call('GET', '/api/courses', { cookie: teacherCookie });
  const courseId = courses.json.data[0].id;
  const detail = await call('GET', `/api/courses/${courseId}`, { cookie: adminCookie });
  const entries = detail.json.data.roster.slice(0, 3).map((r, i) => ({ student_id: r.student_id, score: 5 + i }));

  const first = await call('POST', '/api/grades/bulk', {
    cookie: teacherCookie,
    body: { course_id: courseId, assessment: 'quiz', title: 'اختبار تجريبي', max_score: 10, entries },
  });
  assert.equal(first.status, 200);
  assert.equal(first.json.data.saved, 3);

  const second = await call('POST', '/api/grades/bulk', {
    cookie: teacherCookie,
    body: { course_id: courseId, assessment: 'quiz', title: 'اختبار تجريبي', max_score: 10, entries: [{ student_id: entries[0].student_id, score: 9 }] },
  });
  assert.equal(second.status, 200);

  const listed = await call('GET', `/api/grades?course_id=${courseId}&assessment=quiz`, { cookie: teacherCookie });
  const rows = listed.json.data.filter((g) => g.title === 'اختبار تجريبي');
  assert.equal(rows.length, 3, 'لا تُنشأ درجات مكررة عند الحفظ مرة أخرى');
  assert.equal(rows.find((g) => g.student_id === entries[0].student_id).score, 9);
});

test('حفظ حضور الحصة ثم قراءته', async () => {
  const courses = await call('GET', '/api/courses', { cookie: teacherCookie });
  const courseId = courses.json.data[0].id;
  const date = '2026-03-02';
  const session = await call('GET', `/api/attendance/session?course_id=${courseId}&date=${date}`, { cookie: teacherCookie });
  assert.equal(session.status, 200);
  const roster = session.json.data.roster;
  assert.equal(roster.length, 24);

  const records = roster.map((r, i) => ({ student_id: r.student_id, status: i === 0 ? 'absent' : i === 1 ? 'late' : 'present' }));
  const saved = await call('POST', '/api/attendance/session', { cookie: teacherCookie, body: { course_id: courseId, date, records } });
  assert.equal(saved.status, 200);
  assert.equal(saved.json.data.saved, 24);

  const again = await call('GET', `/api/attendance/session?course_id=${courseId}&date=${date}`, { cookie: teacherCookie });
  assert.equal(again.json.data.roster[0].status, 'absent');
  assert.equal(again.json.data.roster[1].status, 'late');

  const summary = await call('GET', `/api/attendance/summary?course_id=${courseId}`, { cookie: teacherCookie });
  assert.equal(summary.status, 200);
  assert.ok(summary.json.data.students.length === 24);
});

test('لوحة التحكم للمدير والم علم بنطاقين مختلفين', async () => {
  const admin = await call('GET', '/api/dashboard', { cookie: adminCookie });
  assert.equal(admin.status, 200);
  assert.equal(admin.json.data.kpis.students, 72);
  assert.equal(admin.json.data.by_course.length, 10);
  assert.ok(admin.json.data.attendance_trend.length > 0);

  const teacher = await call('GET', '/api/dashboard', { cookie: teacherCookie });
  assert.equal(teacher.status, 200);
  assert.equal(teacher.json.data.role, 'teacher');
  assert.equal(teacher.json.data.by_course.length, 3);
  assert.equal(teacher.json.data.kpis.courses, 3);
});

test('تسجيل الخروج ينهي الجلسة', async () => {
  const cookie = await login('salma@school.test', 'teacher123');
  assert.equal((await call('GET', '/api/auth/me', { cookie })).json.data.user.email, 'salma@school.test');
  await call('POST', '/api/auth/logout', { cookie });
  assert.equal((await call('GET', '/api/auth/me', { cookie })).json.data.user, null);
});
