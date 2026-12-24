'use strict';
/**
 * بيانات تجريبية واقعية (72 طالبًا، 6 معلمين، 9 مقررات، درجات وحضور 8 أسابيع).
 * التشغيل:  npm run db:reset
 * البذرة ثابتة (seed) حتى تبدو الأرقام والرسوم متطابقة في كل مرة.
 */
const fs = require('node:fs');
const path = require('node:path');
const { openDatabase, DB_PATH } = require('./index');
const { hashPassword } = require('../lib/auth');

if (process.argv.includes('--reset')) {
  for (const suffix of ['', '-wal', '-shm']) {
    const f = DB_PATH + suffix;
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }
}

const db = openDatabase();
const already = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
if (already > 0) {
  console.log(`قاعدة البيانات تحتوي بيانات بالفعل (${already} مستخدمًا). استخدم: npm run db:reset`);
  process.exit(0);
}

/* ------------------------------ عشوائية ثابتة ------------------------------ */
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(20260505);
const between = (min, max) => min + rnd() * (max - min);
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
function gauss(mean, sd) {
  const u = Math.max(rnd(), 1e-9), v = rnd();
  return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const round2 = (v) => Math.round(v * 2) / 2;
const iso = (d) => new Date(d).toISOString().slice(0, 10);
const daysAgo = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return d; };

/* ------------------------------ أسماء عربية ------------------------------- */
const maleFirst = ['أحمد', 'محمود', 'يوسف', 'عمر', 'خالد', 'علي', 'مصطفى', 'حسن', 'إبراهيم', 'طارق',
  'سيف', 'زياد', 'آدم', 'مروان', 'بلال', 'أنس', 'كريم', 'حمزة', 'ياسين', 'رامي',
  'شادي', 'فادي', 'معاذ', 'نور الدين', 'عبد الله', 'مؤمن', 'حازم', 'جاسر'];
const femaleFirst = ['مريم', 'فاطمة', 'سلمى', 'نور', 'هبة', 'رنا', 'لينا', 'جنى', 'ملك', 'أسماء',
  'دينا', 'ياسمين', 'رقية', 'سارة', 'هدى', 'منى', 'أميرة', 'شروق', 'فرح', 'تالا',
  'جودي', 'لمار', 'ريم', 'ندى', 'ميار', 'حلا', 'إسراء', 'بسملة'];
const family = ['عبد الرحمن', 'الشريف', 'حسنين', 'منصور', 'العزب', 'فتحي', 'سليمان', 'الجندي', 'مرسي',
  'عاشور', 'الديب', 'الشامي', 'الحلبي', 'قاسم', 'زيدان', 'الطيب', 'بركات', 'غانم', 'سعادة',
  'الخولي', 'النجار', 'الحداد', 'سليم', 'الشعراوي', 'بدوي', 'الجزار', 'الرفاعي', 'عبد الغني'];

/* ------------------------------ المعلمون --------------------------------- */
const teachers = [
  { full_name: 'خالد المنصوري', email: 'khaled.mansour@school.test', subject: 'الرياضيات', phone: '0100 234 5678', hire_date: '2016-09-01' },
  { full_name: 'سلمى الشريف', email: 'salma.sherif@school.test', subject: 'اللغة العربية', phone: '0111 908 4432', hire_date: '2018-02-15' },
  { full_name: 'عمر الحلبي', email: 'omar.halabi@school.test', subject: 'اللغة الإنجليزية', phone: '0122 771 0915', hire_date: '2019-09-01' },
  { full_name: 'هبة النجار', email: 'heba.naggar@school.test', subject: 'العلوم', phone: '0106 553 2201', hire_date: '2017-09-03' },
  { full_name: 'طارق زيدان', email: 'tarek.zaidan@school.test', subject: 'الدراسات الاجتماعية', phone: '0128 114 7789', hire_date: '2020-09-01' },
  { full_name: 'رنا الخولي', email: 'rana.kholi@school.test', subject: 'الحاسب الآلي', phone: '0114 660 3312', hire_date: '2021-02-20' },
];

/* ------------------------------ المقررات --------------------------------- */
const TERM = '2026/2027 — الفصل الأول';
const classes = [
  {
    name: 'الصف الأول الثانوي', courses: [
      { code: 'ARB-101', name: 'اللغة العربية', teacher: 1, room: 'م-12', weekly_hours: 4 },
      { code: 'MATH-101', name: 'الرياضيات', teacher: 0, room: 'م-07', weekly_hours: 5 },
      { code: 'CS-101', name: 'الحاسب الآلي', teacher: 5, room: 'معمل 1', weekly_hours: 2 },
    ],
  },
  {
    name: 'الصف الثاني الثانوي', courses: [
      { code: 'ENG-201', name: 'اللغة الإنجليزية', teacher: 2, room: 'م-03', weekly_hours: 4 },
      { code: 'SCI-201', name: 'العلوم', teacher: 3, room: 'معمل 2', weekly_hours: 4 },
      { code: 'MATH-201', name: 'الرياضيات', teacher: 0, room: 'م-08', weekly_hours: 5 },
    ],
  },
  {
    name: 'الصف الثالث الثانوي', courses: [
      { code: 'ARB-301', name: 'اللغة العربية', teacher: 1, room: 'م-14', weekly_hours: 4 },
      { code: 'PHY-301', name: 'الفيزياء', teacher: 3, room: 'معمل 2', weekly_hours: 4 },
      { code: 'HIS-301', name: 'التاريخ', teacher: 4, room: 'م-21', weekly_hours: 3 },
      { code: 'MATH-301', name: 'الرياضيات', teacher: 0, room: 'م-09', weekly_hours: 5 },
    ],
  },
];

const ASSESSMENTS = [
  { key: 'quiz', title: 'اختبار قصير', max: 10, daysAgo: 46 },
  { key: 'homework', title: 'الواجب الأول', max: 10, daysAgo: 36 },
  { key: 'project', title: 'المشروع', max: 20, daysAgo: 25 },
  { key: 'monthly', title: 'الاختبار الشهري', max: 20, daysAgo: 12 },
  { key: 'final', title: 'الاختبار النهائي', max: 40, daysAgo: 4 },
];

const seed = db.transaction(() => {
  /* المستخدمون أولًا حتى تُنسب الدرجات والحضور إليهم */
  const insUser = db.prepare(`INSERT INTO users (name, email, password_hash, role, teacher_id)
                              VALUES (?, ?, ?, ?, ?)`);
  const insTeacher = db.prepare(`INSERT INTO teachers (full_name, email, phone, subject, hire_date, status)
                                 VALUES (?, ?, ?, ?, ?, 'active')`);
  const teacherIds = teachers.map((t) =>
    insTeacher.run(t.full_name, t.email, t.phone, t.subject, t.hire_date).lastInsertRowid);

  const adminId = insUser.run('منى عبد الرحمن', 'admin@school.test', hashPassword('admin123'), 'admin', null).lastInsertRowid;
  const teacherUsers = [
    { name: 'خالد المنصوري', email: 'teacher@school.test', teacherIdx: 0 },
    { name: 'سلمى الشريف', email: 'salma@school.test', teacherIdx: 1 },
    { name: 'هبة النجار', email: 'heba@school.test', teacherIdx: 3 },
  ];
  const teacherUserIds = {};
  for (const u of teacherUsers) {
    const id = insUser.run(u.name, u.email, hashPassword('teacher123'), 'teacher', teacherIds[u.teacherIdx]).lastInsertRowid;
    teacherUserIds[u.teacherIdx] = id;
  }

  /* المقررات */
  const insCourse = db.prepare(`INSERT INTO courses (code, name, teacher_id, class_name, term, weekly_hours, room, capacity)
                                VALUES (?, ?, ?, ?, ?, ?, ?, 30)`);
  const courseRows = [];
  for (const cls of classes) {
    for (const c of cls.courses) {
      const id = insCourse.run(c.code, c.name, teacherIds[c.teacher], cls.name, TERM, c.weekly_hours, c.room).lastInsertRowid;
      courseRows.push({ id, ...c, class_name: cls.name });
    }
  }

  /* الطلاب + التسجيل */
  const insStudent = db.prepare(`INSERT INTO students (student_no, full_name, gender, birth_date, class_name,
                                                       guardian_name, guardian_phone, status, enrolled_at)
                                 VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?)`);
  const insEnroll = db.prepare('INSERT INTO enrollments (student_id, course_id) VALUES (?, ?)');
  const students = [];
  let counter = 1001;
  for (const cls of classes) {
    const classCourses = courseRows.filter((c) => c.class_name === cls.name);
    for (let i = 0; i < 24; i++) {
      const gender = rnd() < 0.5 ? 'male' : 'female';
      const first = gender === 'male' ? pick(maleFirst) : pick(femaleFirst);
      const name = `${first} ${pick(family)}`;
      const birthYear = cls.name.includes('الأول') ? 2010 : cls.name.includes('الثاني') ? 2009 : 2008;
      const birth = `${birthYear}-${String(Math.floor(between(1, 13))).padStart(2, '0')}-${String(Math.floor(between(1, 29))).padStart(2, '0')}`;
      const studentNo = `S-${counter++}`;
      const guardianFirst = pick(maleFirst);
      const id = insStudent.run(
        studentNo, name, gender, birth, cls.name,
        `${guardianFirst} ${name.split(' ')[1]}`,
        `01${Math.floor(between(0, 3))}${String(Math.floor(between(1000000, 9999999)))}`,
        iso(daysAgo(Math.floor(between(60, 400)))),
      ).lastInsertRowid;
      const enrollments = classCourses.map((c) => insEnroll.run(id, c.id).lastInsertRowid);
      students.push({
        id, name, class_name: cls.name, gender,
        ability: clamp(gauss(74, 13), 32, 99),
        attendance: clamp(gauss(0.9, 0.07), 0.62, 0.995),
        enrollments,
      });
    }
  }

  /* الدرجات */
  const insGrade = db.prepare(`INSERT INTO grades (enrollment_id, assessment, title, score, max_score, graded_at, created_by)
                               VALUES (?, ?, ?, ?, ?, ?, ?)`);
  for (const s of students) {
    for (const enrollmentId of s.enrollments) {
      const offset = gauss(0, 1) * 4;
      for (const a of ASSESSMENTS) {
        const pct = clamp(s.ability + offset + gauss(0, 9), 22, 100);
        const score = round2((pct / 100) * a.max);
        insGrade.run(enrollmentId, a.key, a.title, Math.min(score, a.max), a.max, iso(daysAgo(a.daysAgo)), adminId);
      }
    }
  }

  /* الحضور: حصتان أسبوعيًا لكل مقرر على مدى 8 أسابيع */
  const insAtt = db.prepare(`INSERT OR IGNORE INTO attendance (enrollment_id, session_date, status, recorded_by)
                             VALUES (?, ?, ?, ?)`);
  const today = daysAgo(0);
  const courseWeekdays = courseRows.map((_, idx) => [0, 2 + (idx % 2)]); // الأحد + (الثلاثاء/الأربعاء)
  const sessionDates = courseRows.map((_, idx) => {
    const dates = [];
    for (let back = 55; back >= 0; back--) {
      const d = daysAgo(back);
      if (d > today) continue;
      if (courseWeekdays[idx].includes(d.getDay())) dates.push(iso(d));
    }
    return dates.slice(-16);
  });

  courseRows.forEach((course, idx) => {
    const roster = students.filter((s) => s.class_name === course.class_name);
    const recorder = teacherUserIds[course.teacher] || adminId;
    // ترتيب المقرر داخل صفه يطابق ترتيب تسجيل الطالب في مقررات صفه
    const localIndex = courseRows.filter((c) => c.class_name === course.class_name).indexOf(course);
    for (const date of sessionDates[idx]) {
      for (const s of roster) {
        const r = rnd();
        let status;
        if (r < s.attendance) status = rnd() < 0.06 ? 'late' : 'present';
        else if (r < s.attendance + 0.03) status = 'excused';
        else status = 'absent';
        insAtt.run(s.enrollments[localIndex], date, status, recorder);
      }
    }
  });

  /* سجل النشاط */
  const insLog = db.prepare(`INSERT INTO activity_log (user_id, user_name, action, entity, entity_label, created_at)
                             VALUES (?, ?, ?, ?, ?, ?)`);
  const logSeed = [
    [adminId, 'منى عبد الرحمن', 'update', 'grades', 'تحديث درجات الاختبار النهائي — الرياضيات', 1],
    [teacherUserIds[0], 'خالد المنصوري', 'create', 'grades', 'إضافة درجات الواجب الأول — MATH-101', 1],
    [teacherUserIds[1], 'سلمى الشريف', 'create', 'attendance', 'تسجيل حضور حصة اللغة العربية — الصف الثالث الثانوي', 2],
    [adminId, 'منى عبد الرحمن', 'create', 'student', 'تسجيل الطالب الجديد في الصف الأول الثانوي', 2],
    [teacherUserIds[3], 'هبة النجار', 'update', 'attendance', 'تعديل حضور 3 طلاب — العلوم', 3],
    [adminId, 'منى عبد الرحمن', 'create', 'course', 'إضافة مقرر الفيزياء — الصف الثالث الثانوي', 4],
    [teacherUserIds[0], 'خالد المنصوري', 'update', 'grades', 'تعديل درجة الاختبار الشهري — MATH-201', 5],
    [adminId, 'منى عبد الرحمن', 'update', 'teacher', 'تحديث بيانات المعلم طارق زيدان', 6],
  ];
  for (const [uid, name, action, entity, label, days] of logSeed) {
    insLog.run(uid, name, action, entity, label, `${iso(daysAgo(days))} ${String(9 + (days % 7)).padStart(2, '0')}:${String((days * 7) % 60).padStart(2, '0')}:00`);
  }
});

seed();

const stats = {
  teachers: db.prepare('SELECT COUNT(*) c FROM teachers').get().c,
  students: db.prepare('SELECT COUNT(*) c FROM students').get().c,
  courses: db.prepare('SELECT COUNT(*) c FROM courses').get().c,
  enrollments: db.prepare('SELECT COUNT(*) c FROM enrollments').get().c,
  grades: db.prepare('SELECT COUNT(*) c FROM grades').get().c,
  attendance: db.prepare('SELECT COUNT(*) c FROM attendance').get().c,
  users: db.prepare('SELECT COUNT(*) c FROM users').get().c,
};
console.log('تمت تهيئة قاعدة البيانات:', stats);
console.log(`المسار: ${path.relative(process.cwd(), DB_PATH)}`);
console.log('دخول المدير: admin@school.test / admin123');
console.log('دخول معلم:  teacher@school.test / teacher123');
