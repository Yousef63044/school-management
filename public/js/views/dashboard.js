/* لوحة التحكم: مؤشرات + رسوم تلخّص بيانات المدرسة */
import { api } from '../api.js';
import { state } from '../store.js';
import { barChartH, columnsChart, donutChart, legend } from '../charts.js';
import {
  esc, fmtDate, fmtNum, fmtPct, fmtShort, icon, initials, toast,
} from '../ui.js';

const STATUS_COLORS = { present: '#0e6b5c', late: '#d99b2b', absent: '#c4536b', excused: '#3f6bd8' };
const STATUS_LABELS = { present: 'حاضر', late: 'متأخر', absent: 'غائب', excused: 'بعذر' };

const shortClass = (name) => {
  const map = { 'الصف الأول الثانوي': 'الأول', 'الصف الثاني الثانوي': 'الثاني', 'الصف الثالث الثانوي': 'الثالث' };
  return map[name] || name;
};

function weeklySeries(daily) {
  const weeks = new Map();
  for (const day of daily) {
    const date = new Date(`${day.date}T00:00:00`);
    const sunday = new Date(date);
    sunday.setDate(date.getDate() - date.getDay());
    const key = sunday.toISOString().slice(0, 10);
    const rec = weeks.get(key) || { date: key, total: 0, attended: 0 };
    rec.total += day.total;
    rec.attended += day.attended;
    weeks.set(key, rec);
  }
  return [...weeks.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-8)
    .map((w) => ({
      label: fmtShort(w.date),
      value: w.total ? Math.round((w.attended / w.total) * 1000) / 10 : 0,
    }));
}

function kpiCard({ iconName, label, value, unit = '', foot, tone = '' }) {
  return `<article class="kpi ${tone}">
    <div class="kpi__top">
      <span class="kpi__icon">${icon(iconName)}</span>
      <span class="kpi__label">${esc(label)}</span>
    </div>
    <div class="kpi__value">${value}${unit ? `<small> ${esc(unit)}</small>` : ''}</div>
    <div class="kpi__foot">${foot}</div>
  </article>`;
}

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'صباح الخير';
  if (hour < 17) return 'طاب يومك';
  return 'مساء الخير';
}

export async function render(outlet, { navigate }) {
  const { data } = await api.get('/api/dashboard');
  const isTeacher = data.role === 'teacher';
  const weeks = weeklySeries(data.attendance_trend);

  const breakdown = ['present', 'late', 'absent', 'excused']
    .map((status) => ({
      label: STATUS_LABELS[status],
      value: (data.attendance_breakdown.find((b) => b.status === status) || {}).count || 0,
      color: STATUS_COLORS[status],
    }));
  const totalSessions = breakdown.reduce((sum, b) => sum + b.value, 0);

  const courseBars = data.by_course
    .filter((c) => c.avg_grade !== null)
    .map((c) => ({
      label: `${c.name} (${shortClass(c.class_name)})`,
      value: c.avg_grade,
      strong: true,
    }));

  const classBars = data.by_class.map((c) => ({ label: shortClass(c.class_name), value: c.students }));

  outlet.innerHTML = `
    <div class="page-head">
      <div class="page-head__text">
        <h1>${greeting()}، ${esc(state.user.name.split(' ')[0])}</h1>
        <p>${esc(data.scope_label)} — ${esc(fmtDate(new Date().toISOString()))}</p>
      </div>
      <div class="page-head__actions">
        <button class="btn" id="refresh" title="تحديث البيانات">${icon('refresh')} تحديث</button>
      </div>
    </div>

    <section class="kpis" aria-label="مؤشرات سريعة">
      ${kpiCard({
        iconName: 'students',
        label: isTeacher ? 'طلابي' : 'الطلاب النشطون',
        value: fmtNum(data.kpis.students),
        foot: isTeacher ? 'طالبًا في مقرراتك' : `في ${data.by_class.length} صفوف`,
      })}
      ${kpiCard({
        iconName: isTeacher ? 'courses' : 'teachers',
        label: isTeacher ? 'مقرراتي' : 'المعلمون',
        value: fmtNum(isTeacher ? data.kpis.courses : data.kpis.teachers),
        foot: isTeacher ? 'هذا الفصل الدراسي' : 'هيئة التدريس النشطة',
        tone: 'kpi--info',
      })}
      ${kpiCard({
        iconName: 'award',
        label: 'متوسط الدرجات',
        value: fmtNum(data.kpis.avg_grade, 1),
        unit: 'من 100',
        foot: `<span class="badge badge--${data.kpis.avg_grade >= 75 ? 'ok' : data.kpis.avg_grade >= 60 ? 'warn' : 'danger'}">
                ${data.kpis.avg_grade >= 75 ? 'أداء جيد' : data.kpis.avg_grade >= 60 ? 'مقبول' : 'يحتاج دعمًا'}</span>`,
        tone: 'kpi--accent',
      })}
      ${kpiCard({
        iconName: 'trend',
        label: 'نسبة الحضور',
        value: fmtPct(data.kpis.attendance_rate, 1),
        foot: 'آخر ٣٠ يومًا',
        tone: 'kpi--rose',
      })}
    </section>

    <div class="grid grid--2">
      <section class="card span-2">
        <div class="card__head">
          <div>
            <h2 class="card__title">متوسط الدرجات لكل مقرر</h2>
            <p class="card__sub">النسبة المئوية من إجمالي درجات التقييمات — ${fmtNum(data.by_course.length)} مقررات</p>
          </div>
        </div>
        <div class="card__body">
          <div class="chart">${barChartH(courseBars, { max: 100 })}</div>
        </div>
      </section>

      <section class="card span-1">
        <div class="card__head">
          <div>
            <h2 class="card__title">توزيع الحضور</h2>
            <p class="card__sub">${fmtNum(totalSessions)} سجل خلال آخر ٣٠ يومًا</p>
          </div>
        </div>
        <div class="card__body">
          <div class="chart chart--donut">${donutChart(breakdown, {
            centerValue: fmtPct(data.kpis.attendance_rate, 0),
            centerLabel: 'نسبة الحضور',
            size: 200,
          })}</div>
          ${legend(breakdown, { total: totalSessions, format: (v) => fmtNum(v) })}
        </div>
      </section>

      <section class="card span-2">
        <div class="card__head">
          <div>
            <h2 class="card__title">الحضور الأسبوعي</h2>
            <p class="card__sub">نسبة الحضور في كل أسبوع — الأحدث على اليسار، ${fmtNum(data.kpis.sessions_this_week)} حصص هذا الأسبوع</p>
          </div>
        </div>
        <div class="card__body">
          <div class="chart">${columnsChart(weeks, { max: 100 })}</div>
        </div>
      </section>

      <section class="card span-1">
        <div class="card__head">
          <div>
            <h2 class="card__title">طلاب يحتاجون متابعة</h2>
            <p class="card__sub">حضور أقل من ٨٥٪ أو متوسط أقل من ٦٢</p>
          </div>
        </div>
        <div class="card__body">
          ${data.at_risk.length ? `<div class="risk">${data.at_risk.map((s) => `
            <a class="risk__item" href="#/students/${s.id}">
              <span class="avatar avatar--sm">${esc(initials(s.full_name))}</span>
              <span class="risk__meta">
                <span class="risk__name">${esc(s.full_name)}</span>
                <span class="risk__class">· ${esc(shortClass(s.class_name))}</span>
              </span>
              <span class="risk__chips">
                <span class="chip-mini ${s.avg_grade < 62 ? 'chip-mini--bad' : ''}" title="متوسط الدرجات">${icon('award')}${fmtNum(s.avg_grade, 1)}</span>
                <span class="chip-mini ${s.attendance_rate < 85 ? 'chip-mini--warn' : ''}" title="نسبة الحضور">${icon('calendar')}${fmtPct(s.attendance_rate)}</span>
              </span>
            </a>`).join('')}</div>`
            : `<div class="empty">${icon('check')}<strong>لا يوجد طلاب في خطر</strong>كل الطلاب ضمن الحدود المقبولة</div>`}
        </div>
      </section>

      <section class="card span-4">
        <div class="card__head">
          <div>
            <h2 class="card__title">الطلاب حسب الصف</h2>
            <p class="card__sub">${fmtNum(data.kpis.students)} طالبًا نشطًا</p>
          </div>
        </div>
        <div class="card__body">
          <div class="chart">${barChartH(classBars, { max: Math.max(...classBars.map((c) => c.value), 1), format: (v) => fmtNum(v) })}</div>
        </div>
      </section>

      <section class="card span-8">
        <div class="card__head">
          <div>
            <h2 class="card__title">سجل النشاط</h2>
            <p class="card__sub">آخر التغييرات على البيانات</p>
          </div>
        </div>
        <div class="card__body">
          ${data.activity.length ? `<div class="feed">${data.activity.map((a) => `
            <div class="feed__item">
              <span class="feed__dot">${icon(a.action === 'delete' ? 'trash' : a.action === 'create' ? 'plus' : a.action === 'login' ? 'logout' : 'edit')}</span>
              <div>
                <div class="feed__text"><b>${esc(a.user_name)}</b> — ${esc(a.entity_label)}</div>
                <div class="feed__time">${esc(a.created_at.replace('T', ' ').slice(0, 16))}</div>
              </div>
            </div>`).join('')}</div>`
            : `<div class="empty">${icon('clock')}<strong>لا نشاط بعد</strong></div>`}
        </div>
      </section>
    </div>`;

  outlet.querySelector('#refresh').addEventListener('click', async (event) => {
    const btn = event.currentTarget;
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner spinner--ink"></span>';
    await render(outlet, { navigate });
    toast('تم تحديث البيانات', 'ok');
  });
}

