/* الطلاب: قائمة، بحث، إضافة/تعديل، وصفحة تفاصيل */
import { api } from '../api.js';
import { state } from '../store.js';
import {
  attendanceBadge, confirmDialog, emptyState, esc, fmtDate, fmtNum, fmtPct, icon, initials,
  openSheet, progressCell, statusLabels, toast, todayIso,
} from '../ui.js';

const isAdmin = () => state.user.role === 'admin';

const listState = { page: 1, q: '', class_name: '', status: '', per_page: 20 };

export async function render(outlet, { param, navigate }) {
  if (param) return renderDetail(outlet, param, navigate);
  return renderList(outlet, navigate);
}

/* ------------------------------- القائمة -------------------------------- */
async function renderList(outlet, navigate) {
  outlet.innerHTML = `
    <div class="page-head">
      <div class="page-head__text">
        <h1>الطلاب</h1>
        <p id="students-count">جارٍ التحميل…</p>
      </div>
      <div class="page-head__actions">
        ${isAdmin() ? `<button class="btn btn--primary" id="add-student">${icon('plus')} إضافة طالب</button>` : ''}
      </div>
    </div>
    <div class="card">
      <div class="card__body">
        <div class="toolbar">
          <div class="search">
            ${icon('search')}
            <input class="input" id="q" type="search" placeholder="ابحث بالاسم أو رقم الطالب أو الهاتف" value="${esc(listState.q)}">
          </div>
          <select class="select" id="filter-class" aria-label="تصفية بالصف">
            <option value="">كل الصفوف</option>
            ${state.meta.classes.map((c) => `<option value="${esc(c)}" ${c === listState.class_name ? 'selected' : ''}>${esc(c)}</option>`).join('')}
          </select>
          <select class="select" id="filter-status" aria-label="تصفية بالحالة">
            <option value="">كل الحالات</option>
            <option value="active" ${listState.status === 'active' ? 'selected' : ''}>نشط</option>
            <option value="graduated" ${listState.status === 'graduated' ? 'selected' : ''}>متخرج</option>
            <option value="withdrawn" ${listState.status === 'withdrawn' ? 'selected' : ''}>منسحب</option>
          </select>
        </div>
        <div id="students-table">${'<div class="skeleton" style="height:280px"></div>'}</div>
        <div class="pagination" id="students-pagination"></div>
      </div>
    </div>`;

  const tableHost = outlet.querySelector('#students-table');
  const pagination = outlet.querySelector('#students-pagination');
  const countEl = outlet.querySelector('#students-count');

  async function load() {
    tableHost.innerHTML = '<div class="skeleton" style="height:280px"></div>';
    const { data, meta } = await api.get('/api/students', {
      page: listState.page, per_page: listState.per_page,
      q: listState.q, class_name: listState.class_name, status: listState.status,
    });
    countEl.textContent = `${fmtNum(meta.total)} طالبًا${listState.q || listState.class_name ? ' في نتائج البحث' : ' مسجّلًا في المدرسة'}`;

    if (!data.length) {
      tableHost.innerHTML = emptyState({ title: 'لا توجد نتائج', message: 'جرّب تعديل كلمة البحث أو إزالة التصفية.' });
      pagination.innerHTML = '';
      return;
    }

    tableHost.innerHTML = `<div class="table-wrap"><table class="table table--stack">
      <thead><tr>
        <th>الطالب</th><th>الصف</th><th>ولي الأمر</th><th>المقررات</th>
        <th>متوسط الدرجات</th><th>الحضور</th><th>الحالة</th><th></th>
      </tr></thead>
      <tbody>${data.map(rowMarkup).join('')}</tbody></table></div>`;

    pagination.innerHTML = `
      <span>صفحة ${fmtNum(meta.page)} من ${fmtNum(meta.pages)} — ${fmtNum(meta.total)} سجل</span>
      <span class="pagination__buttons">
        <button class="btn btn--sm" data-page="${meta.page - 1}" ${meta.page <= 1 ? 'disabled' : ''}>${icon('chevronLeft')} السابق</button>
        <button class="btn btn--sm" data-page="${meta.page + 1}" ${meta.page >= meta.pages ? 'disabled' : ''}>التالي ${icon('chevron')}</button>
      </span>`;

    pagination.querySelectorAll('[data-page]').forEach((btn) => {
      btn.addEventListener('click', () => { listState.page = Number(btn.dataset.page); load(); });
    });
    bindRowActions(tableHost, load);
  }

  let timer;
  outlet.querySelector('#q').addEventListener('input', (event) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      listState.q = event.target.value.trim();
      listState.page = 1;
      load();
    }, 260);
  });
  outlet.querySelector('#filter-class').addEventListener('change', (e) => {
    listState.class_name = e.target.value; listState.page = 1; load();
  });
  outlet.querySelector('#filter-status').addEventListener('change', (e) => {
    listState.status = e.target.value; listState.page = 1; load();
  });
  outlet.querySelector('#add-student')?.addEventListener('click', () => studentForm({ onDone: load }));

  await load();
}

function rowMarkup(s) {
  return `<tr data-id="${s.id}">
    <td class="cell-main" data-label="">
      <div class="cell-person">
        <span class="avatar avatar--sm">${esc(initials(s.full_name))}</span>
        <div>
          <strong>${esc(s.full_name)}</strong>
          <span class="ltr">${esc(s.student_no)}</span>
        </div>
      </div>
    </td>
    <td data-label="الصف">${esc(s.class_name)}</td>
    <td data-label="ولي الأمر">${esc(s.guardian_name || '—')}<br><span style="font-size:11.5px;color:var(--muted)" class="ltr">${esc(s.guardian_phone || '')}</span></td>
    <td data-label="المقررات">${fmtNum(s.courses_count)}</td>
    <td data-label="متوسط الدرجات">${progressCell(s.avg_grade)}</td>
    <td data-label="الحضور">${progressCell(s.attendance_rate)}</td>
    <td data-label="الحالة">${s.status === 'active'
      ? '<span class="badge badge--ok">نشط</span>'
      : s.status === 'graduated' ? '<span class="badge badge--info">متخرج</span>'
      : '<span class="badge badge--muted">منسحب</span>'}</td>
    <td data-label="">
      <div class="actions">
        <a class="btn btn--sm" href="#/students/${s.id}" aria-label="عرض ملف ${esc(s.full_name)}">${icon('chevronLeft')} عرض</a>
        ${isAdmin() ? `<button class="btn btn--sm btn--icon" data-edit="${s.id}" aria-label="تعديل">${icon('edit')}</button>
        <button class="btn btn--sm btn--icon btn--danger" data-delete="${s.id}" aria-label="حذف">${icon('trash')}</button>` : ''}
      </div>
    </td>
  </tr>`;
}

function bindRowActions(host, reload) {
  host.querySelectorAll('[data-edit]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.edit;
      const { data } = await api.get(`/api/students/${id}`);
      studentForm({ student: data.student, onDone: reload });
    });
  });
  host.querySelectorAll('[data-delete]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.delete;
      const row = btn.closest('tr');
      const name = row.querySelector('.cell-person strong').textContent;
      const ok = await confirmDialog({
        title: 'حذف الطالب',
        message: `سيتم حذف ${name} مع درجاته وحضوره نهائيًا. لا يمكن التراجع.`,
        confirmLabel: 'حذف نهائي',
        danger: true,
      });
      if (!ok) return;
      try {
        await api.del(`/api/students/${id}`);
        toast('تم حذف الطالب', 'ok');
        reload();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  });
}

/* -------------------------------- النموذج -------------------------------- */
export function studentForm({ student = null, onDone } = {}) {
  const editing = Boolean(student);
  const body = `
    <div class="form-grid">
      <div class="field">
        <label for="full_name">اسم الطالب الكامل</label>
        <input class="input" id="full_name" name="full_name" required value="${esc(student?.full_name || '')}">
      </div>
      <div class="form-grid form-grid--2">
        <div class="field">
          <label for="gender">الجنس</label>
          <select class="select" id="gender" name="gender">
            <option value="male" ${student?.gender === 'male' ? 'selected' : ''}>ذكر</option>
            <option value="female" ${student?.gender === 'female' ? 'selected' : ''}>أنثى</option>
          </select>
        </div>
        <div class="field">
          <label for="class_name">الصف</label>
          <select class="select" id="class_name" name="class_name">
            ${state.meta.classes.map((c) => `<option value="${esc(c)}" ${student?.class_name === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="form-grid form-grid--2">
        <div class="field">
          <label for="birth_date">تاريخ الميلاد</label>
          <input class="input" id="birth_date" name="birth_date" type="date" value="${esc(student?.birth_date || '')}">
        </div>
        <div class="field">
          <label for="student_no">رقم الطالب</label>
          <input class="input" id="student_no" name="student_no" dir="ltr" placeholder="تلقائي"
            value="${esc(student?.student_no || '')}">
        </div>
      </div>
      <div class="form-grid form-grid--2">
        <div class="field">
          <label for="guardian_name">اسم ولي الأمر</label>
          <input class="input" id="guardian_name" name="guardian_name" value="${esc(student?.guardian_name || '')}">
        </div>
        <div class="field">
          <label for="guardian_phone">هاتف ولي الأمر</label>
          <input class="input" id="guardian_phone" name="guardian_phone" dir="ltr" inputmode="tel"
            value="${esc(student?.guardian_phone || '')}">
        </div>
      </div>
      <div class="form-grid form-grid--2">
        <div class="field">
          <label for="status">الحالة</label>
          <select class="select" id="status" name="status">
            <option value="active" ${student?.status === 'active' ? 'selected' : ''}>نشط</option>
            <option value="graduated" ${student?.status === 'graduated' ? 'selected' : ''}>متخرج</option>
            <option value="withdrawn" ${student?.status === 'withdrawn' ? 'selected' : ''}>منسحب</option>
          </select>
        </div>
        <div class="field">
          <label for="enrolled_at">تاريخ التسجيل</label>
          <input class="input" id="enrolled_at" name="enrolled_at" type="date" value="${esc(student?.enrolled_at || todayIso())}">
        </div>
      </div>
      ${editing ? '' : `<label class="list-row" style="gap:8px">
        <input type="checkbox" name="enroll_class_courses" checked>
        <span>تسجيل الطالب تلقائيًا في مقررات صفه</span>
      </label>`}
    </div>`;

  openSheet({
    title: editing ? 'تعديل بيانات الطالب' : 'إضافة طالب جديد',
    sub: editing ? esc(student.full_name) : 'سيُضاف السجل فورًا إلى قاعدة البيانات',
    bodyHTML: body,
    submitLabel: editing ? 'حفظ التعديلات' : 'إضافة الطالب',
    onSubmit: async (values, { close }) => {
      const payload = {
        full_name: values.full_name,
        gender: values.gender,
        class_name: values.class_name,
        birth_date: values.birth_date || null,
        guardian_name: values.guardian_name || null,
        guardian_phone: values.guardian_phone || null,
        status: values.status,
      };
      if (!editing) {
        payload.enrolled_at = values.enrolled_at || todayIso();
        payload.enroll_class_courses = values.enroll_class_courses === 'on';
        if (values.student_no) payload.student_no = values.student_no;
        await api.post('/api/students', payload);
        toast('تمت إضافة الطالب', 'ok');
      } else {
        await api.patch(`/api/students/${student.id}`, payload);
        toast('تم تحديث بيانات الطالب', 'ok');
      }
      close();
      onDone?.();
    },
  });
}

/* -------------------------------- التفاصيل ------------------------------- */
async function renderDetail(outlet, id, navigate) {
  const { data } = await api.get(`/api/students/${id}`);
  const s = data.student;
  const gradesPct = s.avg_grade;

  outlet.innerHTML = `
    <div style="margin-bottom:10px">
      <button class="btn btn--sm" id="back">${icon('chevron')} رجوع إلى الطلاب</button>
    </div>
    <div class="page-head">
      <div class="page-head__text">
        <h1>${esc(s.full_name)}</h1>
        <p><span class="ltr">${esc(s.student_no)}</span> · ${esc(s.class_name)} · مسجّل منذ ${esc(fmtDate(s.enrolled_at))}</p>
      </div>
      <div class="page-head__actions">
        ${isAdmin() ? `<button class="btn" id="edit-student">${icon('edit')} تعديل</button>` : ''}
      </div>
    </div>

    <div class="grid grid--2">
      <section class="card span-4">
        <div class="card__body">
          <div class="profile">
            <span class="avatar avatar--lg">${esc(initials(s.full_name))}</span>
            <div>
              <div class="profile__name">${esc(s.full_name)}</div>
              <div class="profile__meta">${s.gender === 'male' ? 'طالب' : 'طالبة'} · ${esc(s.class_name)}</div>
            </div>
          </div>
          <div class="stat-row">
            <div class="stat-mini"><span>متوسط الدرجات</span><strong>${fmtNum(gradesPct, 1)}</strong></div>
            <div class="stat-mini"><span>نسبة الحضور</span><strong>${fmtPct(s.attendance_rate, 1)}</strong></div>
            <div class="stat-mini"><span>المقررات</span><strong>${fmtNum(s.courses_count)}</strong></div>
          </div>
          <div class="list-plain">
            <div class="list-row"><span class="list-row__label">ولي الأمر</span><span class="list-row__value">${esc(s.guardian_name || '—')}</span></div>
            <div class="list-row"><span class="list-row__label">الهاتف</span><span class="list-row__value ltr">${esc(s.guardian_phone || '—')}</span></div>
            <div class="list-row"><span class="list-row__label">تاريخ الميلاد</span><span class="list-row__value">${esc(fmtDate(s.birth_date))}</span></div>
            <div class="list-row"><span class="list-row__label">الحالة</span><span class="list-row__value">${s.status === 'active' ? '<span class="badge badge--ok">نشط</span>' : s.status === 'graduated' ? '<span class="badge badge--info">متخرج</span>' : '<span class="badge badge--muted">منسحب</span>'}</span></div>
          </div>
        </div>
      </section>

      <section class="card span-8">
        <div class="card__head">
          <div>
            <h2 class="card__title">المقررات المسجّلة</h2>
            <p class="card__sub">${fmtNum(data.enrollments.length)} مقررات هذا الفصل</p>
          </div>
        </div>
        <div class="card__body">
          <div class="table-wrap"><table class="table table--stack">
            <thead><tr><th>المقرر</th><th>المعلم</th><th>الدرجة</th><th>الحضور</th></tr></thead>
            <tbody>${data.enrollments.map((e) => `
              <tr>
                <td class="cell-main" data-label="">
                  <strong>${esc(e.name)}</strong>
                  <div style="font-size:11.5px;color:var(--muted)" class="ltr">${esc(e.code)}</div>
                </td>
                <td data-label="المعلم">${esc(e.teacher_name || '—')}</td>
                <td data-label="الدرجة">${progressCell(e.percentage)}</td>
                <td data-label="الحضور">${progressCell(e.attendance_rate)}</td>
              </tr>`).join('')}</tbody>
          </table></div>
        </div>
      </section>

      <section class="card span-2">
        <div class="card__head"><div><h2 class="card__title">آخر الدرجات</h2>
          <p class="card__sub">أحدث ${fmtNum(Math.min(10, data.grades.length))} تقييمات</p></div></div>
        <div class="card__body">
          ${data.grades.length ? `<div class="table-wrap"><table class="table table--stack">
            <thead><tr><th>التقييم</th><th>المقرر</th><th>الدرجة</th><th>التاريخ</th></tr></thead>
            <tbody>${data.grades.slice(0, 10).map((g) => `
              <tr>
                <td class="cell-main" data-label="">${esc(g.title)}</td>
                <td data-label="المقرر">${esc(g.course_name)}</td>
                <td data-label="الدرجة"><span dir="ltr" class="num"><b>${fmtNum(g.score, 1)}</b> / ${fmtNum(g.max_score)}</span></td>
                <td data-label="التاريخ">${esc(fmtDate(g.graded_at))}</td>
              </tr>`).join('')}</tbody></table></div>`
            : emptyState({ title: 'لا درجات بعد', message: 'لم تُسجَّل أي درجة لهذا الطالب.' })}
        </div>
      </section>

      <section class="card span-1">
        <div class="card__head"><div><h2 class="card__title">آخر الحضور</h2>
          <p class="card__sub">${fmtNum(data.attendance.length)} سجلًا</p></div></div>
        <div class="card__body">
          ${data.attendance.length ? `<div class="list-plain">${data.attendance.slice(0, 12).map((a) => `
            <div class="list-row">
              <span class="list-row__label">${esc(fmtDate(a.session_date))}</span>
              <span style="font-size:11.5px;color:var(--muted)">${esc(a.course_code)}</span>
              <span class="list-row__value">${attendanceBadge(a.status)}</span>
            </div>`).join('')}</div>`
            : emptyState({ title: 'لا سجلات حضور', message: 'لم تُسجَّل أي حصة بعد.' })}
        </div>
      </section>
    </div>`;

  outlet.querySelector('#back').addEventListener('click', () => navigate('students'));
  outlet.querySelector('#edit-student')?.addEventListener('click', () => {
    studentForm({ student: s, onDone: () => renderDetail(outlet, id, navigate) });
  });
}
