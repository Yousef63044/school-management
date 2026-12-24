# ثانوية النور — نظام إدارة مدرسة

نظام إدارة مدرسة كامل بواجهة عربية (RTL) تبدأ من الهاتف: طلاب، معلمون، مقررات، درجات، وحضور، مع لوحة تحكم برسوم بيانية تلخّص البيانات، وواجهة برمجة (API) حقيقية، وقاعدة بيانات SQLite.

مشروع بورتفوليو لطالب تطوير ويب: يغطّي الواجهة والخادم وقاعدة البيانات معًا، ويعمل محليًا دون أي حساب أو خدمة مدفوعة.

![لوحة التحكم — سطح المكتب](docs/screenshots/desktop-02-dashboard.png)

<table>
  <tr>
    <td><img src="docs/screenshots/mobile-02-dashboard.png" alt="لوحة التحكم على الهاتف" width="230"></td>
    <td><img src="docs/screenshots/mobile-06-attendance.png" alt="تسجيل الحضور على الهاتف" width="230"></td>
    <td><img src="docs/screenshots/mobile-05-grades.png" alt="إدخال الدرجات على الهاتف" width="230"></td>
    <td><img src="docs/screenshots/mobile-09-drawer.png" alt="القائمة الجانبية" width="230"></td>
  </tr>
</table>

---

## المحتويات

1. [المزايا](#المزايا)
2. [الأدوار والصلاحيات](#الأدوار-والصلاحيات)
3. [التقنيات ولماذا](#التقنيات-ولماذا)
4. [التشغيل محليًا](#التشغيل-محليًا)
5. [بنية المشروع](#بنية-المشروع)
6. [قاعدة البيانات](#قاعدة-البيانات)
7. [واجهة البرمجة](#واجهة-البرمجة)
8. [الاختبارات](#الاختبارات)
9. [قرارات التصميم](#قرارات-التصميم)
10. [النشر](#النشر)
11. [خطوات لاحقة](#خطوات-لاحقة)
12. [English summary](#english-summary)

---

## المزايا

- **إدارة كاملة (CRUD) عبر واجهة برمجة**: إضافة وتعديل وحذف الطلاب والمعلمين والمقررات، مع تحقق من المدخلات على الخادم ورسائل خطأ عربية لكل حقل.
- **لوحة تحكم برسوم بيانية**: متوسط الدرجات لكل مقرر، توزيع الحضور (حلقة نسب)، الحضور الأسبوعي (أعمدة)، توزيع الطلاب على الصفوف، قائمة الطلاب الذين يحتاجون متابعة، وسجل النشاط.
- **شاشتان عمليتان للمعلم**: إدخال درجات تقييم كامل لصف واحد في شاشة واحدة (حفظ جماعي)، وتسجيل حضور حصة كاملة بضغطة لكل طالب (الكل حاضر + تعديل فردي).
- **تسجيل حضور ودرجات مرتبط بالتسجيل الفعلي**: لا يمكن تسجيل درجة أو حضور لطالب غير مسجّل في المقرر (قيد على مستوى قاعدة البيانات).
- **تسجيل دخول وجلسات**: كلمات مرور مُشفّرة بـ scrypt، جلسات في قاعدة البيانات بكوكي `HttpOnly`، وحد لمحاولات الدخول الفاشلة.
- **عربية RTL أصلية**: التخطيط والرسوم والمحاور مبنية للاتجاه العربي، والأرقام والأكواد اللاتينية معزولة (`dir="ltr"`) حتى لا ينقلب ترتيبها.
- **الهاتف أولًا**: الجداول تتحول إلى بطاقات، النماذج إلى نوافذ سفلية، القائمة إلى درج جانبي، والرسوم تُقرأ بعرض 360 بكسل.
- **بلا أدوات بناء ولا مكتبات واجهة**: HTML وCSS وJavaScript وحدات (ES Modules) فقط، وخط عربي مستضاف محليًا (IBM Plex Sans Arabic) — يعمل دون إنترنت بعد التثبيت.

## الأدوار والصلاحيات

| الإجراء | المدير | المعلم |
| --- | :---: | :---: |
| لوحة التحكم | كل المدرسة | مقرراته فقط |
| عرض الطلاب | كل الطلاب | طلاب مقرراته فقط |
| إضافة/تعديل/حذف طالب | ✅ | ❌ |
| عرض المعلمين | ✅ | ✅ (قراءة) |
| إضافة/تعديل/حذف معلم | ✅ | ❌ |
| عرض المقررات | الكل | مقرراته فقط |
| إضافة/تعديل/حذف مقرر | ✅ | ❌ |
| تسجيل/إزالة طالب في مقرر | ✅ | ❌ |
| عرض الدرجات | الكل | مقرراته فقط |
| إدخال/تعديل/حذف درجة | ✅ | مقرراته فقط |
| تسجيل حضور حصة | ✅ | مقرراته فقط |

الصلاحية تُفحص في الخادم (`src/lib/auth.js` و`src/lib/access.js`) وليس في الواجهة فقط؛ إخفاء زر في الواجهة لا يمنح أحدًا صلاحية.

## التقنيات ولماذا

| الطبقة | الاختيار | السبب |
| --- | --- | --- |
| الخادم | Node.js + Express 4 | بسيط، شائع، وواضح لمن يقرأ الكود |
| قاعدة البيانات | SQLite عبر `better-sqlite3` | ملف واحد بلا خدمة خارجية ولا حساب، وSQL حقيقي معاملات متزامنة |
| المصادقة | جلسات في قاعدة البيانات + كوكي `HttpOnly` | أبسط من JWT في تطبيق صفحة واحدة، وقابل للإلغاء فورًا |
| تشفير كلمات المرور | `scrypt` من `node:crypto` | لا اعتماد على مكتبات خارجية |
| الواجهة | JavaScript وحدات + CSS مكتوب يدويًا | لا أدوات بناء ولا حزم؛ يمكن قراءة كل سطر وتعديله |
| الرسوم | SVG مرسوم برمجيًا | حجم صغير، ألوان من متغيرات CSS، وقابل للقراءة على الهاتف |

## التشغيل محليًا

المتطلبات: **Node.js 20 أو أحدث** (اختُبر على 22).

```bash
# 1) تثبيت الاعتماديات
npm install

# 2) إنشاء قاعدة البيانات وتعبئتها ببيانات تجريبية
npm run db:reset

# 3) تشغيل الخادم
npm start
```

ثم افتح <http://localhost:3000>.

### حسابات تجريبية

| الدور | البريد | كلمة المرور |
| --- | --- | --- |
| مدير المدرسة | `admin@school.test` | `admin123` |
| معلم (رياضيات) | `teacher@school.test` | `teacher123` |
| معلمة (لغة عربية) | `salma@school.test` | `teacher123` |
| معلمة (علوم) | `heba@school.test` | `teacher123` |

> هذه الحسابات للعرض المحلي فقط. عند النشر، غيّر كلمات المرور أو أعد تهيئة البيانات بحسابك.

### البيانات التجريبية

`npm run db:reset` يحذف قاعدة البيانات ويعيد بناءها من `src/db/seed.js`:

- 6 معلمين و9 مقررات في 3 صفوف.
- 72 طالبًا موزعين على الصفوف، مع تسجيل تلقائي في مقررات صفهم.
- 1,080 درجة (5 تقييمات لكل تسجيل: اختبار قصير، واجب، مشروع، اختبار شهري، نهائي).
- 3,456 سجل حضور على مدى 8 أسابيع (حصتان أسبوعيًا لكل مقرر).

البذرة ثابتة (PRNG ببذرة محددة) فتظهر الأرقام والرسوم نفسها في كل مرة، والتواريخ محسوبة من تاريخ التشغيل فتبدو البيانات حديثة.

### متغيرات البيئة

| المتغير | الافتراضي | الوصف |
| --- | --- | --- |
| `PORT` | `3000` | منفذ الخادم |
| `HOST` | `0.0.0.0` | عنوان الاستماع |
| `DATABASE_PATH` | `data/school.db` | مسار ملف قاعدة البيانات |
| `NODE_ENV` | — | `production` عند النشر |
| `COOKIE_SECURE` | `false` | `true` لتفعيل `Secure` على الكوكي خلف HTTPS |

## بنية المشروع

```
.
├── src/
│   ├── server.js            تشغيل الخادم
│   ├── app.js               تجميع Express، الترويسات، الأخطاء، الملفات الثابتة
│   ├── db/
│   │   ├── schema.sql        الجداول والعروض والفهارس
│   │   ├── index.js          فتح قاعدة البيانات وتطبيق المخطط
│   │   └── seed.js           بيانات تجريبية واقعية
│   ├── lib/
│   │   ├── auth.js           scrypt، الجلسات، حراس الصلاحيات
│   │   ├── access.js         نطاق المعلم (مقرراته فقط)
│   │   ├── validate.js       تحقق يجمع أخطاء كل الحقول
│   │   ├── errors.js         أخطاء API موحّدة
│   │   └── log.js            سجل النشاط
│   └── routes/              auth · meta · dashboard · students · teachers · courses · grades · attendance
├── public/
│   ├── index.html
│   ├── css/app.css          نظام تصميم كامل (متغيرات، مكوّنات، استجابة)
│   ├── js/
│   │   ├── app.js           الهيكل والتوجيه والقائمة
│   │   ├── api.js           عميل fetch موحّد
│   │   ├── charts.js        رسوم SVG (أشرطة، أعمدة، حلقة)
│   │   ├── ui.js            أيقونات، تنسيق، نوافذ، تنبيهات
│   │   └── views/           dashboard · students · teachers · courses · grades · attendance · login
│   └── assets/fonts/        IBM Plex Sans Arabic (SIL OFL)
├── test/api.test.js         13 اختبارًا لواجهة البرمجة
└── docs/screenshots/        لقطات الهاتف وسطح المكتب
```

## قاعدة البيانات

SQLite، والمخطط في `src/db/schema.sql`. القيود (`CHECK`، `UNIQUE`، `FOREIGN KEY`) تعمل فعليًا: درجة أكبر من الدرجة العظمى تُرفض على مستوى قاعدة البيانات، وحذف طالب يحذف تسجيلاته ودرجاته وحضوره (`ON DELETE CASCADE`).

```mermaid
erDiagram
    teachers ||--o{ courses : "يُدرّس"
    teachers ||--o{ users : "حساب"
    students ||--o{ enrollments : "يُسجَّل"
    courses ||--o{ enrollments : "يضم"
    enrollments ||--o{ grades : "درجات"
    enrollments ||--o{ attendance : "حضور"
    users ||--o{ sessions : "جلسات"
    users ||--o{ activity_log : "نشاط"
```

### الجداول

**teachers** — المعلمون

| العمود | النوع | ملاحظات |
| --- | --- | --- |
| id | INTEGER PK | |
| full_name | TEXT NOT NULL | |
| email | TEXT UNIQUE | |
| phone | TEXT | |
| subject | TEXT NOT NULL | المادة |
| hire_date | TEXT | `YYYY-MM-DD` |
| status | TEXT | `active` / `inactive` |

**students** — الطلاب

| العمود | النوع | ملاحظات |
| --- | --- | --- |
| id | INTEGER PK | |
| student_no | TEXT UNIQUE | مثل `S-1001` |
| full_name | TEXT NOT NULL | |
| gender | TEXT | `male` / `female` |
| birth_date | TEXT | |
| class_name | TEXT NOT NULL | الصف |
| guardian_name / guardian_phone | TEXT | |
| status | TEXT | `active` / `graduated` / `withdrawn` |
| enrolled_at | TEXT | |

**courses** — المقررات

| العمود | النوع | ملاحظات |
| --- | --- | --- |
| id | INTEGER PK | |
| code | TEXT UNIQUE | مثل `MATH-101` |
| name | TEXT NOT NULL | |
| teacher_id | INTEGER FK → teachers | `ON DELETE SET NULL` |
| class_name | TEXT NOT NULL | |
| term | TEXT | الفصل الدراسي |
| weekly_hours | INTEGER | 1–12 |
| room | TEXT | |
| capacity | INTEGER | 1–60 |

**enrollments** — تسجيل الطالب في المقرر

| العمود | النوع | ملاحظات |
| --- | --- | --- |
| id | INTEGER PK | |
| student_id | FK → students | `ON DELETE CASCADE` |
| course_id | FK → courses | `ON DELETE CASCADE` |
| — | UNIQUE(student_id, course_id) | لا تسجيل مكرر |

**grades** — الدرجات

| العمود | النوع | ملاحظات |
| --- | --- | --- |
| id | INTEGER PK | |
| enrollment_id | FK → enrollments | `ON DELETE CASCADE` |
| assessment | TEXT | `quiz` / `homework` / `project` / `monthly` / `final` |
| title | TEXT | عنوان التقييم |
| score / max_score | REAL | `CHECK (score <= max_score)` |
| graded_at | TEXT | |
| created_by | FK → users | |
| — | UNIQUE(enrollment_id, assessment, title) | يجعل الحفظ الجماعي upsert |

**attendance** — الحضور

| العمود | النوع | ملاحظات |
| --- | --- | --- |
| id | INTEGER PK | |
| enrollment_id | FK → enrollments | `ON DELETE CASCADE` |
| session_date | TEXT | |
| status | TEXT | `present` / `absent` / `late` / `excused` |
| note | TEXT | |
| recorded_by | FK → users | |
| — | UNIQUE(enrollment_id, session_date) | سجل واحد لكل طالب في الحصة |

**users** — الحسابات (مدير/معلم) — `role` مقيد بـ `admin`/`teacher`، و`teacher_id` يربط حساب المعلم بسجله.

**sessions** — الجلسات: يُخزَّن `sha256` للتوكن لا التوكن نفسه.

**activity_log** — سجل النشاط المعروض في لوحة التحكم.

### العروض (Views)

- `v_enrollment_scores`: مجموع الدرجات والنسبة المئوية لكل تسجيل.
- `v_enrollment_attendance`: عدد الحصص والحضور والغياب والتأخر ونسبة الحضور لكل تسجيل.

العرضان يخفّضان منطق التجميع من مسارات API ويستخدمان في لوحة التحكم.

## واجهة البرمجة

كل المسارات تحت `/api` وتُرجع JSON بالشكل:

```json
{ "data": … , "meta": { "page": 1, "per_page": 20, "total": 72, "pages": 4 } }
```

وعند الخطأ:

```json
{ "error": { "code": "validation_failed", "message": "تحقق من الحقول المدخلة", "fields": { "full_name": "اسم الطالب مطلوب" } } }
```

### المصادقة

| الطريقة | المسار | الدور | الوصف |
| --- | --- | --- | --- |
| POST | `/api/auth/login` | عام | `{ email, password }` → يضبط كوكي الجلسة |
| POST | `/api/auth/logout` | مسجّل | ينهي الجلسة |
| GET | `/api/auth/me` | عام | المستخدم الحالي أو `null` |

### لوحة التحكم والبيانات الوصفية

| الطريقة | المسار | الدور | الوصف |
| --- | --- | --- | --- |
| GET | `/api/dashboard` | مسجّل | مؤشرات + سلاسل الرسوم (المدير: المدرسة، المعلم: مقرراته) |
| GET | `/api/meta` | مسجّل | الصفوف، الفصول، المواد، أنواع التقييم، حالات الحضور |
| GET | `/api/health` | عام | فحص عمل الخادم |

### الطلاب

| الطريقة | المسار | الدور | الوصف |
| --- | --- | --- | --- |
| GET | `/api/students` | مسجّل | `q`, `class_name`, `status`, `page`, `per_page`, `sort` |
| GET | `/api/students/:id` | مسجّل | الملف + المقررات + الدرجات + الحضور |
| POST | `/api/students` | مدير | ينشئ الطالب ويسجّله في مقررات صفه تلقائيًا |
| PATCH | `/api/students/:id` | مدير | تعديل جزئي |
| DELETE | `/api/students/:id` | مدير | حذف متتالٍ للتسجيلات والدرجات والحضور |

### المعلمون

| الطريقة | المسار | الدور | الوصف |
| --- | --- | --- | --- |
| GET | `/api/teachers` | مسجّل | `q`, `status` |
| GET | `/api/teachers/:id` | مسجّل | الملف + مقرراته |
| POST | `/api/teachers` | مدير | |
| PATCH | `/api/teachers/:id` | مدير | |
| DELETE | `/api/teachers/:id` | مدير | تُترك مقرراته بلا معلم |

### المقررات

| الطريقة | المسار | الدور | الوصف |
| --- | --- | --- | --- |
| GET | `/api/courses` | مسجّل | المعلم يرى مقرراته فقط؛ `q`, `class_name`, `teacher_id` |
| GET | `/api/courses/:id` | مسجّل | المقرر + كشف الطلاب + التقييمات + آخر الحصص |
| POST | `/api/courses` | مدير | يسجّل طلاب الصف تلقائيًا |
| PATCH | `/api/courses/:id` | مدير | |
| DELETE | `/api/courses/:id` | مدير | |
| POST | `/api/courses/:id/students` | مدير | `{ student_id }` |
| DELETE | `/api/courses/:id/students/:studentId` | مدير | إزالة من المقرر |

### الدرجات

| الطريقة | المسار | الدور | الوصف |
| --- | --- | --- | --- |
| GET | `/api/grades` | مسجّل | `course_id`, `student_id`, `assessment`, `page` |
| POST | `/api/grades/bulk` | مدير / معلم المقرر | `{ course_id, assessment, title, max_score, graded_at, entries[] }` — upsert |
| POST | `/api/grades` | مدير / معلم المقرر | درجة واحدة |
| PATCH | `/api/grades/:id` | مدير / معلم المقرر | |
| DELETE | `/api/grades/:id` | مدير / معلم المقرر | |

### الحضور

| الطريقة | المسار | الدور | الوصف |
| --- | --- | --- | --- |
| GET | `/api/attendance/session` | مسجّل | `course_id`, `date` → كشف الحصة بحالة كل طالب |
| POST | `/api/attendance/session` | مدير / معلم المقرر | `{ course_id, date, records[] }` — upsert |
| GET | `/api/attendance` | مسجّل | `course_id`, `student_id`, `status`, `from`, `to`, `page` |
| GET | `/api/attendance/summary` | مسجّل | ملخّص حضور المقرر لكل طالب |

### أمثلة

```bash
# تسجيل الدخول وحفظ الكوكي
curl -c jar.txt -X POST http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@school.test","password":"admin123"}'

# أول 10 طلاب في الصف الأول الثانوي
curl -b jar.txt "http://localhost:3000/api/students?class_name=الصف%20الأول%20الثانوي&per_page=10"

# حفظ درجات اختبار قصير لثلاثة طلاب
curl -b jar.txt -X POST http://localhost:3000/api/grades/bulk \
  -H 'Content-Type: application/json' \
  -d '{"course_id":1,"assessment":"quiz","title":"اختبار قصير ١","max_score":10,
       "entries":[{"student_id":1,"score":8},{"student_id":2,"score":6.5}]}'
```

## الاختبارات

```bash
npm test
```

13 اختبارًا على قاعدة بيانات مؤقتة (تُبنى ثم تُحذف) تغطّي:

- رفض الوصول بلا جلسة، ورفض بيانات الدخول الخاطئة.
- الترقيم والبحث في الطلاب.
- دورة CRUD كاملة للطالب مع التحقق من التسجيل التلقائي في المقررات.
- التحقق من المدخلات يعيد `422` مع كل الحقول الناقصة.
- رفض درجة أكبر من الدرجة العظمى.
- عزل المعلم: يرى مقرراته فقط، ولا يستطيع إنشاء معلم أو طالب، ولا تعديل درجات مقرر ليس له.
- الحفظ الجماعي للدرجات (upsert بلا تكرار).
- حفظ حضور حصة كاملة ثم قراءته.
- نطاق لوحة التحكم مختلف بين المدير والمعلم.
- إنهاء الجلسة عند تسجيل الخروج.

## قرارات التصميم

**الاتجاه العربي أولًا.** كل التخطيطات مبنية على `dir="rtl"`: القائمة على اليمين، أشرطة الرسوم تنمو من اليمين إلى اليسار، والأسابيع في رسم الأعمدة الأحدث على اليسار. الأكواد والأرقام اللاتينية معزولة بـ `dir="ltr"` حتى لا ينقلب ترتيبها (مشكلة `26.0 / 40` الشائعة في الواجهات العربية).

**الرسوم تُقرأ على الهاتف.** لا نص مائل ولا محاور بعيدة: أشرطة أفقية مع اسم المقرر على سطر والقيمة في الطرف المقابل، أعمدة أسبوعية بالقيمة فوق كل عمود، وحلقة نسب مع مفتاح أسفلها. عرض الرسم 360 وحدة، فيظهر بحجمه الطبيعي على شاشة 390 بكسل.

**الجداول تصبح بطاقات.** على الهاتف يتحول كل صف إلى بطاقة بعناوين حقول (`data-label`)، بدل تمرير أفقي.

**الإدخال السريع.** شاشتا الدرجات والحضور مصممتان للاستخدام الحقيقي في الفصل: كشف كامل، حفظ جماعي، و«الكل حاضر» بضغطة، مع شريط حفظ ثابت.

**الوصولية.** تباين ألوان كافٍ، حالات `focus-visible`، `aria-label` للأزرار الأيقونية، احترام `prefers-reduced-motion`، وروابط تجاوز إلى المحتوى.

## النشر

المشروع **محلي أولًا**: لا يحتاج أي حساب ليعمل على جهازك، ولا توجد مفاتيح أو خدمات مدفوعة. النشر على الإنترنت يحتاج حسابًا باسمك أنت (لم أنشئ أي حساب نيابة عنك، ولذلك لا يوجد رابط مباشر مرفق).

أي استضافة تدعم Node.js تعمل. المهم أن يكون **قرص التخزين دائمًا**، لأن SQLite ملف على القرص؛ على الاستضافات ذات نظام ملفات مؤقت تُفقد البيانات عند إعادة التشغيل.

### 1) Docker (أي خادم أو خدمة تدعم الحاويات)

```bash
docker build -t school-admin .
docker run -p 3000:3000 -v school-data:/app/data \
  -e NODE_ENV=production -e COOKIE_SECURE=true \
  school-admin
```

`-v school-data:/app/data` هو ما يحفظ قاعدة البيانات بين التشغيلات.

### 2) Render / Railway / Fly.io (خطة مجانية أو رخيصة)

1. ارفع المشروع إلى مستودع GitHub باسمك.
2. أنشئ خدمة Web جديدة من المستودع، أمر البناء `npm install`، وأمر التشغيل `npm start`.
3. أضف قرصًا دائمًا (Persistent Disk / Volume) مثبتًا على `/app/data`، واضبط `DATABASE_PATH=/app/data/school.db`.
4. بعد أول نشر، شغّل مرة واحدة `npm run db:reset` من وحدة التحكم (Shell) لتعبئة البيانات، أو استخدم بياناتك الحقيقية.

> ملاحظة صريحة: هذه المنصات تتطلب إنشاء حساب باسمك، وبعضها يطلب بطاقة للتحقق. لم أستخدم أي حساب.

### 3) خادم VPS

```bash
git clone <repo> && cd school-management
npm install --omit=dev
npm run db:reset          # مرة واحدة
NODE_ENV=production PORT=3000 node src/server.js
```

ضع Nginx أو Caddy أمامه مع HTTPS، وفعّل `COOKIE_SECURE=true`.

### قبل النشر العام

- غيّر كلمات مرور الحسابات التجريبية أو أنشئ حسابك واحذف الباقي.
- انسخ نسخة احتياطية من `data/school.db` دوريًا (ملف واحد: `cp` يكفي).
- راجع `COOKIE_SECURE` و`NODE_ENV`.

## خطوات لاحقة

- تصدير كشوف الدرجات والحضور إلى Excel/PDF.
- إشعارات لأولياء الأمور عند الغياب المتكرر.
- دور ثالث: ولي الأمر (عرض فقط).
- سجل تغييرات كامل (audit trail) لكل تعديل على درجة.
- ترقية إلى PostgreSQL عند تعدد المدارس.

## English summary

**Al-Noor Secondary School — school management system.** A full-stack portfolio project: Arabic RTL interface, mobile-first, with a real REST API and a SQLite database.

- **Stack:** Node.js, Express, SQLite (`better-sqlite3`), vanilla ES-module front end with hand-drawn SVG charts, self-hosted IBM Plex Sans Arabic. No build step, no paid services, no external accounts.
- **Features:** CRUD for students, teachers and courses; grade entry and attendance registers with bulk save; a dashboard with four charts (average grade per course, attendance breakdown, weekly attendance, students per class) that stay readable at 360 px; scrypt-hashed passwords with database-backed sessions; server-side role checks for **admin** (whole school) and **teacher** (own courses only).
- **Data model:** 8 tables with real constraints (unique enrollment, one grade per assessment, one attendance record per student per session, `score <= max_score`) and 2 aggregation views.
- **Tests:** 13 API tests (`npm test`) covering auth, permissions, validation, CRUD and bulk upserts.
- **Run it:** `npm install && npm run db:reset && npm start` → <http://localhost:3000>, then sign in as `admin@school.test` / `admin123`.
- **Deploy:** local-first by design. Any Node host works, but the SQLite file needs a persistent disk; steps for Docker, Render/Railway/Fly and a VPS are above. Hosting requires an account in the owner's name, so no live URL is bundled with the repository.

## الترخيص

كود المشروع تحت رخصة MIT — انظر [LICENSE](LICENSE). خط IBM Plex Sans Arabic تحت رخصة SIL Open Font License 1.1.
