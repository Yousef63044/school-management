/* الدرجات: إدخال جماعي لكل مقرر + سجل الدرجات */
import { api } from '../api.js';
import { state } from '../store.js';
import {
  assessmentLabels, confirmDialog, emptyState, esc, fmtDate, fmtNum, icon, initials,
  openSheet, toast, todayIso,
} from '../ui.js';

const view = { course_id: '', assessment: 'quiz', title: '', max_score: 20, graded_at: todayIso() };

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
        <h1>الدرجات</h1>
        <p>أدخل درجات تقييم كامل في شاشة واحدة، ثم احفظها دفعة واحدة.</p>
      </div>
    </div>

    <section class="card" style="margin-bottom:12px">
      <div class="card__body">
        <div class="form-grid" style="grid-template-columns:1fr">
          <div class="form-grid form-grid--2">
            <div class="field">
              <label for="course">المقرر</label>
              <select class="select" id="course">
                ${courses.map((c) => `<option value="${c.id}" ${String(c.id) === view.course_id ? 'selected' : ''}>${esc(c.name)} — ${esc(c.class_name)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label for="assessment">نوع التقييم</label>
              <select class="select" id="assessment">
                ${Object.entries(assessmentLabels).map(([key, label]) => `<option value="${key}" ${key === view.assessment ? 'selected' : ''}>${esc(label)}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="field">
            <label for="title">عنوان التقييم</label>
            <input class="input" id="title" value="${esc(view.title)}" placeholder="مثال: الاختبار الشهري">
          </div>
          <div class="form-grid form-grid--2">
            <div class="field">
              <label for="max_score">الدرجة العظمى</label>
              <input class="input" id="max_score" type="number" min="1" max="200" value="${view.max_score}">
            </div>
            <div class="field">
              <label for="graded_at">التاريخ</label>
              <input class="input" id="graded_at" type="date" value="${view.graded_at}">
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="card">
      <div class="card__head">
        <div>
          <h2 class="card__title">كشف الدرجات</h2>
          <p class="card__sub" id="grades-sub">جارٍ التحميل…</p>
        </div>
      </div>
      <div class="card__body" id="grades-body"><div class="skeleton" style="height:300px"></div></div>
    </section>

    <section class="card" style="margin-top:12px">
      <div class="card__head"><div><h2 class="card__title">سجل الدرجات</h2>
        <p class="card__sub">آخر الدرجات المسجّلة لهذا المقرر</p></div></div>
      <div class="card__body" id="grades-log"><div class="skeleton" style="height:160px"></div></div>
    </section>`;

  const body = outlet.querySelector('#grades-body');
  const sub = outlet.querySelector('#grades-sub');
  const log = outlet.querySelector('#grades-log');

  const courseSelect = outlet.querySelector('#course');
  const assessmentSelect = outlet.querySelector('#assessment');
  const titleInput = outlet.querySelector('#title');
  const maxInput = outlet.querySelector('#max_score');
  const dateInput = outlet.querySelector('#graded_at');

  function syncState() {
    view.course_id = courseSelect.value;
    view.assessment = assessmentSelect.value;
    view.title = titleInput.value.trim();
    view.max_score = Number(maxInput.value) || 10;
    view.graded_at = dateInput.value || todayIso();
  }

  async function loadSheet() {
    syncState();
    body.innerHTML = '<div class="skeleton" style="height:300px"></div>';
    const [{ data: courseData }, { data: grades }] = await Promise.all([
      api.get(`/api/courses/${view.course_id}`),
      api.get('/api/grades', { course_id: view.course_id, assessment: view.assessment, per_page: 200 }),
    ]);
    const roster = courseData.roster;
    const existing = new Map();
    for (const g of grades) {
      if (g.title === view.title) existing.set(g.student_id, g);
    }
    sub.textContent = `${roster.length} طالبًا · ${existing.size ? `وُجدت ${existing.size} درجة محفوظة بهذا العنوان، وستُحدَّث` : 'لا درجات محفوظة بهذا العنوان بعد'}`;

    body.innerHTML = `
      <div id="grade-rows">
        ${roster.map((r) => {
          const g = existing.get(r.student_id);
          return `<div class="grade-row" data-student="${r.student_id}">
            <div class="cell-person">
              <span class="avatar avatar--sm">${esc(initials(r.full_name))}</span>
              <div>
                <strong style="font-weight:500">${esc(r.full_name)}</strong>
                <span class="ltr" style="font-size:11.5px;color:var(--muted)">${esc(r.student_no)}</span>
              </div>
            </div>
            <input class="input grade-input" type="number" inputmode="decimal" min="0" max="${view.max_score}"
              step="0.5" value="${g ? g.score : ''}" aria-label="درجة ${esc(r.full_name)}"
              placeholder="— / ${view.max_score}">
          </div>`;
        }).join('')}
      </div>
      <div class="sticky-bar">
        <span class="sticky-bar__info" id="save-info">0 درجة جاهزة للحفظ</span>
        <button class="btn btn--primary" id="save-grades">${icon('check')} حفظ الدرجات</button>
      </div>`;

    const inputs = [...body.querySelectorAll('.grade-input')];
    const info = body.querySelector('#save-info');
    const refreshInfo = () => {
      const filled = inputs.filter((i) => i.value !== '').length;
      info.textContent = `${filled} درجة جاهزة للحفظ من ${inputs.length}`;
    };
    inputs.forEach((input) => input.addEventListener('input', refreshInfo));
    refreshInfo();

    body.querySelector('#save-grades').addEventListener('click', async (event) => {
      const btn = event.currentTarget;
      if (!view.title) {
        toast('اكتب عنوان التقييم أولًا', 'error');
        titleInput.focus();
        return;
      }
      const entries = inputs
        .filter((i) => i.value !== '')
        .map((i) => ({ student_id: Number(i.closest('[data-student]').dataset.student), score: Number(i.value) }));

      if (!entries.length) {
        toast('لم تُدخل أي درجة', 'error');
        return;
      }
      const over = entries.find((e) => e.score > view.max_score || e.score < 0);
      if (over) {
        toast(`الدرجة يجب أن تكون بين 0 و${view.max_score}`, 'error');
        return;
      }
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner"></span>';
      try {
        const { data } = await api.post('/api/grades/bulk', {
          course_id: Number(view.course_id),
          assessment: view.assessment,
          title: view.title,
          max_score: view.max_score,
          graded_at: view.graded_at,
          entries,
        });
        toast(`تم حفظ ${data.saved} درجة`, 'ok');
        await Promise.all([loadSheet(), loadLog()]);
      } catch (err) {
        toast(err.message, 'error');
        btn.disabled = false;
        btn.innerHTML = `${icon('check')} حفظ الدرجات`;
      }
    });
  }

  async function loadLog() {
    log.innerHTML = '<div class="skeleton" style="height:160px"></div>';
    const { data } = await api.get('/api/grades', { course_id: view.course_id, per_page: 25 });
    if (!data.length) {
      log.innerHTML = emptyState({ title: 'لا درجات بعد', message: 'ستظهر الدرجات هنا بعد الحفظ.' });
      return;
    }
    log.innerHTML = `<div class="table-wrap"><table class="table table--stack">
      <thead><tr><th>الطالب</th><th>التقييم</th><th>الدرجة</th><th>التاريخ</th><th></th></tr></thead>
      <tbody>${data.map((g) => `<tr data-grade="${g.id}">
        <td class="cell-main" data-label="">
          <a href="#/students/${g.student_id}"><strong>${esc(g.student_name)}</strong></a>
          <div style="font-size:11.5px;color:var(--muted)" class="ltr">${esc(g.student_no)}</div>
        </td>
        <td data-label="التقييم">${esc(g.title)}</td>
        <td data-label="الدرجة"><span dir="ltr" class="num"><b>${fmtNum(g.score, 1)}</b> / ${fmtNum(g.max_score)}</span></td>
        <td data-label="التاريخ">${esc(fmtDate(g.graded_at))}</td>
        <td data-label="">
          <div class="actions">
            <button class="btn btn--sm btn--icon" data-edit-grade="${g.id}" aria-label="تعديل">${icon('edit')}</button>
            <button class="btn btn--sm btn--icon btn--danger" data-del-grade="${g.id}" aria-label="حذف">${icon('trash')}</button>
          </div>
        </td>
      </tr>`).join('')}</tbody></table></div>`;

    log.querySelectorAll('[data-edit-grade]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const grade = data.find((g) => String(g.id) === btn.dataset.editGrade);
        editGrade(grade, async () => { await Promise.all([loadSheet(), loadLog()]); });
      });
    });
    log.querySelectorAll('[data-del-grade]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await confirmDialog({
          title: 'حذف الدرجة', message: 'سيتم حذف هذه الدرجة نهائيًا.', confirmLabel: 'حذف', danger: true,
        });
        if (!ok) return;
        try {
          await api.del(`/api/grades/${btn.dataset.delGrade}`);
          toast('تم حذف الدرجة', 'ok');
          await Promise.all([loadSheet(), loadLog()]);
        } catch (err) { toast(err.message, 'error'); }
      });
    });
  }

  function editGrade(grade, onDone) {
    openSheet({
      title: 'تعديل الدرجة',
      sub: `${grade.student_name} — ${grade.course_name}`,
      bodyHTML: `<div class="form-grid">
        <div class="field"><label for="score">الدرجة</label>
          <input class="input" id="score" name="score" type="number" step="0.5" min="0" value="${grade.score}" required></div>
        <div class="field"><label for="max_score_edit">الدرجة العظمى</label>
          <input class="input" id="max_score_edit" name="max_score" type="number" min="1" value="${grade.max_score}" required></div>
        <div class="field"><label for="graded_at_edit">التاريخ</label>
          <input class="input" id="graded_at_edit" name="graded_at" type="date" value="${grade.graded_at}"></div>
      </div>`,
      submitLabel: 'حفظ',
      onSubmit: async (values, { close }) => {
        await api.patch(`/api/grades/${grade.id}`, {
          score: Number(values.score),
          max_score: Number(values.max_score),
          graded_at: values.graded_at,
        });
        toast('تم تحديث الدرجة', 'ok');
        close();
        onDone?.();
      },
    });
  }

  courseSelect.addEventListener('change', () => { syncState(); loadSheet(); loadLog(); });
  assessmentSelect.addEventListener('change', () => {
    view.assessment = assessmentSelect.value;
    if (!titleInput.value.trim() || Object.values(assessmentLabels).includes(titleInput.value.trim())) {
      titleInput.value = assessmentLabels[view.assessment];
    }
    syncState();
    loadSheet();
  });
  let titleTimer;
  titleInput.addEventListener('input', () => {
    clearTimeout(titleTimer);
    titleTimer = setTimeout(() => { syncState(); loadSheet(); }, 450);
  });
  maxInput.addEventListener('change', () => {
    syncState();
    body.querySelectorAll('.grade-input').forEach((i) => {
      i.max = view.max_score;
      i.placeholder = `— / ${view.max_score}`;
    });
  });
  dateInput.addEventListener('change', syncState);

  if (!titleInput.value) titleInput.value = assessmentLabels[view.assessment];
  syncState();
  await Promise.all([loadSheet(), loadLog()]);
}
