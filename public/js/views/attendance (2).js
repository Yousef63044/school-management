/* الحضور: كشف الحصة وحفظها + ملخّص حضور المقرر */
import { api } from '../api.js';
import { emptyState, esc, fmtDate, fmtNum, fmtPct, icon, initials, progressCell, statusLabels, toast, todayIso } from '../ui.js';

const STATUSES = [
  { key: 'present', label: 'حاضر' },
  { key: 'late', label: 'متأخر' },
  { key: 'absent', label: 'غائب' },
  { key: 'excused', label: 'بعذر' },
];

const view = { course_id: '', date: todayIso() };

export async function render(outlet, { query }) {
  const { data: courses } = await api.get('/api/courses');
  if (!courses.length) {
    outlet.innerHTML = `<div class="card"><div class="card__body">
      ${emptyState({ title: 'لا مقررات متاحة', message: 'أضف مقررًا أولًا من صفحة المقررات.' })}</div></div>`;
    return;
  }
  const preselected = query?.course ? Number(query.course) : null;
  if (preselected && courses.some((c) => c.id === preselected)) view.course_id = String(preselected);
  else if (!view.course_id || !courses.some((c) => String(c.id) === view.course_id)) view.course_id = String(courses[0].id);

  outlet.innerHTML = `
    <div class="page-head">
      <div class="page-head__text">
        <h1>الحضور</h1>
        <p>سجّل حضور الحصة بضغطة واحدة لكل طالب.</p>
      </div>
    </div>

    <section class="card" style="margin-bottom:12px">
      <div class="card__body">
        <div class="form-grid form-grid--2">
          <div class="field">
            <label for="course">المقرر</label>
            <select class="select" id="course">
              ${courses.map((c) => `<option value="${c.id}" ${String(c.id) === view.course_id ? 'selected' : ''}>${esc(c.name)} — ${esc(c.class_name)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="date">تاريخ الحصة</label>
            <div style="display:flex;gap:6px">
              <input class="input" id="date" type="date" value="${view.date}" max="${todayIso()}">
              <button class="btn" id="today" type="button">اليوم</button>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="card">
      <div class="card__head">
        <div>
          <h2 class="card__title">كشف الحصة</h2>
          <p class="card__sub" id="att-sub">جارٍ التحميل…</p>
        </div>
        <div style="margin-inline-start:auto;display:flex;gap:6px">
          <button class="btn btn--sm" id="all-present">${icon('check')} الكل حاضر</button>
        </div>
      </div>
      <div class="card__body" id="att-body"><div class="skeleton" style="height:320px"></div></div>
    </section>

    <section class="card" style="margin-top:12px">
      <div class="card__head"><div><h2 class="card__title">ملخّص حضور المقرر</h2>
        <p class="card__sub">النسبة لكل طالب على مدى كل الحصص المسجّلة</p></div></div>
      <div class="card__body" id="att-summary"><div class="skeleton" style="height:200px"></div></div>
    </section>`;

  const body = outlet.querySelector('#att-body');
  const sub = outlet.querySelector('#att-sub');
  const summary = outlet.querySelector('#att-summary');
  const courseSelect = outlet.querySelector('#course');
  const dateInput = outlet.querySelector('#date');

  async function loadSession() {
    view.course_id = courseSelect.value;
    view.date = dateInput.value || todayIso();
    body.innerHTML = '<div class="skeleton" style="height:320px"></div>';
    const { data } = await api.get('/api/attendance/session', { course_id: view.course_id, date: view.date });
    const roster = data.roster;
    sub.textContent = `${esc(data.course.name)} · ${esc(fmtDate(view.date))} · ${roster.length} طالبًا`;

    if (!roster.length) {
      body.innerHTML = emptyState({ title: 'لا طلاب مسجّلون', message: 'أضف طلابًا إلى هذا المقرر أولًا.' });
      return;
    }

    body.innerHTML = `
      <div id="att-rows">
        ${roster.map((r) => {
          const current = r.status || 'present';
          return `<div class="att-row" data-student="${r.student_id}" data-status="${current}">
            <div class="att-row__person">
              <span class="avatar avatar--sm">${esc(initials(r.full_name))}</span>
              <div>
                <div class="att-row__name">${esc(r.full_name)}</div>
                <div class="att-row__meta ltr">${esc(r.student_no)}${r.status ? '' : ' · لم تُسجَّل'}</div>
              </div>
            </div>
            <div class="segmented" role="group" aria-label="حضور ${esc(r.full_name)}">
              ${STATUSES.map((s) => `<button type="button" data-status="${s.key}"
                class="${s.key === current ? 'is-active' : ''}">${s.label}</button>`).join('')}
            </div>
          </div>`;
        }).join('')}
      </div>
      <div class="sticky-bar">
        <span class="sticky-bar__info" id="att-info"></span>
        <button class="btn btn--primary" id="save-att">${icon('check')} حفظ الحضور</button>
      </div>`;

    const rows = [...body.querySelectorAll('.att-row')];
    const info = body.querySelector('#att-info');

    const refreshInfo = () => {
      const counts = { present: 0, late: 0, absent: 0, excused: 0 };
      rows.forEach((row) => { counts[row.dataset.status] += 1; });
      info.textContent = `${counts.present} حاضر · ${counts.late} متأخر · ${counts.absent} غائب · ${counts.excused} بعذر`;
    };

    rows.forEach((row) => {
      row.querySelectorAll('.segmented button').forEach((btn) => {
        btn.addEventListener('click', () => {
          row.dataset.status = btn.dataset.status;
          row.querySelectorAll('.segmented button').forEach((b) => b.classList.toggle('is-active', b === btn));
          refreshInfo();
        });
      });
    });
    refreshInfo();

    body.querySelector('#save-att').addEventListener('click', async (event) => {
      const btn = event.currentTarget;
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner"></span>';
      try {
        const records = rows.map((row) => ({ student_id: Number(row.dataset.student), status: row.dataset.status }));
        const { data: saved } = await api.post('/api/attendance/session', {
          course_id: Number(view.course_id), date: view.date, records,
        });
        toast(`تم حفظ حضور ${saved.saved} طالبًا`, 'ok');
        await loadSummary();
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.innerHTML = `${icon('check')} حفظ الحضور`;
      }
    });
  }

  async function loadSummary() {
    summary.innerHTML = '<div class="skeleton" style="height:200px"></div>';
    const { data } = await api.get('/api/attendance/summary', { course_id: view.course_id });
    if (!data.students.length) {
      summary.innerHTML = emptyState({ title: 'لا بيانات', message: 'لا سجلات حضور لهذا المقرر.' });
      return;
    }
    summary.innerHTML = `<div class="table-wrap"><table class="table table--stack">
      <thead><tr><th>الطالب</th><th>الحصص</th><th>حضر</th><th>غاب</th><th>النسبة</th></tr></thead>
      <tbody>${data.students.map((s) => `<tr>
        <td class="cell-main" data-label="">
          <a href="#/students/${s.student_id}"><strong>${esc(s.full_name)}</strong></a>
          <div style="font-size:11.5px;color:var(--muted)" class="ltr">${esc(s.student_no)}</div>
        </td>
        <td data-label="الحصص">${fmtNum(s.sessions)}</td>
        <td data-label="حضر">${fmtNum(s.attended)}</td>
        <td data-label="غاب">${fmtNum(s.absent)}</td>
        <td data-label="النسبة">${progressCell(s.attendance_rate)}</td>
      </tr>`).join('')}</tbody></table></div>`;
  }

  outlet.querySelector('#all-present').addEventListener('click', () => {
    body.querySelectorAll('.att-row').forEach((row) => {
      row.dataset.status = 'present';
      row.querySelectorAll('.segmented button').forEach((b) => b.classList.toggle('is-active', b.dataset.status === 'present'));
    });
    const info = body.querySelector('#att-info');
    if (info) info.textContent = 'الجميع حاضر — اضغط حفظ لتأكيد السجل';
  });

  outlet.querySelector('#today').addEventListener('click', () => {
    dateInput.value = todayIso();
    loadSession();
  });
  courseSelect.addEventListener('change', () => { loadSession(); loadSummary(); });
  dateInput.addEventListener('change', loadSession);

  await Promise.all([loadSession(), loadSummary()]);
}
