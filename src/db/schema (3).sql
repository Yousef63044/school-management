-- نظام إدارة مدرسة: مخطط قاعدة البيانات (SQLite)
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

-- المعلمون ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS teachers (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name    TEXT    NOT NULL,
  email        TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  phone        TEXT,
  subject      TEXT    NOT NULL,
  hire_date    TEXT,
  status       TEXT    NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- الطلاب --------------------------------------------------------------
CREATE TABLE IF NOT EXISTS students (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  student_no     TEXT    NOT NULL UNIQUE,
  full_name      TEXT    NOT NULL,
  gender         TEXT    NOT NULL CHECK (gender IN ('male','female')),
  birth_date     TEXT,
  class_name     TEXT    NOT NULL,
  guardian_name  TEXT,
  guardian_phone TEXT,
  status         TEXT    NOT NULL DEFAULT 'active' CHECK (status IN ('active','graduated','withdrawn')),
  enrolled_at    TEXT    NOT NULL DEFAULT (date('now')),
  created_at     TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- المقررات ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS courses (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  code         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  name         TEXT    NOT NULL,
  teacher_id   INTEGER REFERENCES teachers(id) ON DELETE SET NULL,
  class_name   TEXT    NOT NULL,
  term         TEXT    NOT NULL,
  weekly_hours INTEGER NOT NULL DEFAULT 3 CHECK (weekly_hours BETWEEN 1 AND 12),
  room         TEXT,
  capacity     INTEGER NOT NULL DEFAULT 30 CHECK (capacity BETWEEN 1 AND 60),
  created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- التسجيل في المقررات -------------------------------------------------
CREATE TABLE IF NOT EXISTS enrollments (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id  INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  course_id   INTEGER NOT NULL REFERENCES courses(id)  ON DELETE CASCADE,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  UNIQUE (student_id, course_id)
);

-- الدرجات -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS grades (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  enrollment_id INTEGER NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
  assessment    TEXT    NOT NULL CHECK (assessment IN ('quiz','homework','project','monthly','final')),
  title         TEXT    NOT NULL,
  score         REAL    NOT NULL CHECK (score >= 0),
  max_score     REAL    NOT NULL CHECK (max_score > 0),
  graded_at     TEXT    NOT NULL DEFAULT (date('now')),
  created_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  CHECK (score <= max_score)
);

-- الحضور --------------------------------------------------------------
CREATE TABLE IF NOT EXISTS attendance (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  enrollment_id INTEGER NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
  session_date  TEXT    NOT NULL,
  status        TEXT    NOT NULL CHECK (status IN ('present','absent','late','excused')),
  note          TEXT,
  recorded_by   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
  UNIQUE (enrollment_id, session_date)
);

-- المستخدمون والجلسات --------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT    NOT NULL,
  email         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT    NOT NULL,
  role          TEXT    NOT NULL CHECK (role IN ('admin','teacher')),
  teacher_id    INTEGER REFERENCES teachers(id) ON DELETE SET NULL,
  created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
  last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT    PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT    NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT    NOT NULL
);

-- سجل النشاط ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS activity_log (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER REFERENCES users(id) ON DELETE SET NULL,
  user_name    TEXT    NOT NULL,
  action       TEXT    NOT NULL CHECK (action IN ('create','update','delete','login')),
  entity       TEXT    NOT NULL,
  entity_label TEXT    NOT NULL,
  created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- الفهارس -------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_students_class    ON students(class_name);
CREATE INDEX IF NOT EXISTS idx_courses_class     ON courses(class_name);
CREATE INDEX IF NOT EXISTS idx_enroll_student    ON enrollments(student_id);
CREATE INDEX IF NOT EXISTS idx_enroll_course     ON enrollments(course_id);
CREATE INDEX IF NOT EXISTS idx_grades_enrollment ON grades(enrollment_id);
CREATE INDEX IF NOT EXISTS idx_att_enrollment    ON attendance(enrollment_id);
CREATE INDEX IF NOT EXISTS idx_att_date          ON attendance(session_date);
CREATE INDEX IF NOT EXISTS idx_sessions_user     ON sessions(user_id);

-- العروض المساعدة -----------------------------------------------------
DROP VIEW IF EXISTS v_enrollment_scores;
CREATE VIEW v_enrollment_scores AS
SELECT e.id AS enrollment_id,
       e.student_id,
       e.course_id,
       SUM(g.score)     AS total_score,
       SUM(g.max_score) AS total_max,
       COUNT(g.id)      AS graded_count,
       CASE WHEN SUM(g.max_score) > 0
            THEN ROUND(100.0 * SUM(g.score) / SUM(g.max_score), 1)
       END              AS percentage
FROM enrollments e
LEFT JOIN grades g ON g.enrollment_id = e.id
GROUP BY e.id;

DROP VIEW IF EXISTS v_enrollment_attendance;
CREATE VIEW v_enrollment_attendance AS
SELECT e.id AS enrollment_id,
       e.student_id,
       e.course_id,
       COUNT(a.id) AS sessions,
       SUM(CASE WHEN a.status IN ('present','late') THEN 1 ELSE 0 END) AS attended,
       SUM(CASE WHEN a.status = 'absent'  THEN 1 ELSE 0 END) AS absent,
       SUM(CASE WHEN a.status = 'late'    THEN 1 ELSE 0 END) AS late,
       SUM(CASE WHEN a.status = 'excused' THEN 1 ELSE 0 END) AS excused,
       CASE WHEN COUNT(a.id) > 0
            THEN ROUND(100.0 * SUM(CASE WHEN a.status IN ('present','late') THEN 1 ELSE 0 END) / COUNT(a.id), 1)
       END AS attendance_rate
FROM enrollments e
LEFT JOIN attendance a ON a.enrollment_id = e.id
GROUP BY e.id;

-- درجة واحدة لكل تقييم في كل تسجيل (تُستخدم في الحفظ الجماعي upsert)
CREATE UNIQUE INDEX IF NOT EXISTS idx_grades_unique ON grades(enrollment_id, assessment, title);
