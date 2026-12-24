/* المقررات: بطاقات، تفاصيل المقرر، وسجل الطلاب */
import { api } from '../api.js';
import { state } from '../store.js';
import {
  attendanceBadge, confirmDialog, emptyState, esc, fmtDate, fmtNum, fmtPct, icon, initials,
  openSheet, progressCell, toast,
} from '../ui.js';

const isAdmin = () => state.user.role === 'admin';

export async function render(outlet, { param, navigate }) {
  if (param) return renderDetail(outlet, param, navigate);
  return renderList(outlet, navigate);
}

async function renderList(outlet, navigate) {
  const [{ data: courses }, { data: teachers }] = await Promise.all([
    api.get('/api/courses'),
    api.get('/api/teachers').catch(() => ({ data: [] })),
  ]);

  outlet.innerHTML = `
    <div class="page-head">
      <div class="page-head__text">
        <h1>${isAdmin() ? 'المقررات' : 'مقرراتي'}</h1>
        <p>${fmtNum(courses.length)} مقررًا · ${esc(state.meta.terms[0] || '')}</p>
      </div>
      <div class="page-head__actions">
        ${isAdmin() ? `<button class="btn btn--primary" id="add-course">${icon('plus')} إضافة مقرر</button>` : ''}
      </div>
    </div>
    ${courses.length ? `<div class="grid grid--2">${courses.map((c) => courseCard(c)).join('')}</div>`
      : `<div class="card"><div class="card__body">${emptyState({ title: 'لا مقررات', message: 'أضف أول مقرر للبدء.' })}</div></div>`}`;

  outlet.querySelectorAll('[data-course]').forEach((el) => {
    el.addEventListener('click', (event) => {
      if (event.target.closest('[data-action]')) return;
      navigate(`courses/${el.dataset.course}`);
    });
  });
  outlet.querySelector('#add-course')?.addEventListener('click', () => courseForm({ teachers, onDone: () => renderList(outlet, navigate) }));
  outlet.querySelectorAll('[data-edit-course]').forEach((btn) => {
    btn.addEventListener('click', async (event) => {
      event.stopPropagation();
      const { data } = await api.get(`/api/courses/${btn.dataset.editCourse}`);
      courseForm({ course: data.course, teachers, onDone: () => renderList(outlet, navigate) });
    });
  });
  outlet.querySelectorAll('[data-del-course]').forEach((btn) => {
    btn.addEventListener('click', async (event) => {
      event.stopPropagation();
      const ok = await confirmDialog({
        title: 'حذف المقرر',
        message: 'سيُحذف المقرر مع درجاته وحضوره. لا يمكن التراجع.',
        confirmLabel: 'حذف', danger: true,
      });
      if (!ok) return;
      try {
        await api.del(`/api/courses/${btn.dataset.delCourse}`);
        toast('تم حذف المقرر', 'ok');
        renderList(outlet, navigate);
      } catch (err) { toast(err.message, 'error'); }
    });
  });
}

function courseCard(c) {
  return `<article class="card span-4" data-course="${c.id}" style="cursor:pointer">
    <div class="card__body">
      <div style="display:flex;align-items:flex-start;gap:10px">
        <span class="kpi__icon" style="width:36px;height:36px">${icon('courses')}</span>
        <div style="min-width:0;flex:1">
          <div class="card__title">${esc(c.name)}</div>
          <div class="card__sub"><span class="ltr">${esc(c.code)}</span> · ${esc(c.class_name)}</div>
        </div>
        ${isAdmin() ? `<div style="display:flex;gap:4px">
          <button class="btn btn--sm btn--icon" data-edit-course="${c.id}" data-action="edit" aria-label="تعديل">${icon('edit')}</button>
          <button class="btn btn--sm btn--icon btn--danger" data-del-course="${c.id}" data-action="del" aria-label="حذف">${icon('trash')}</button>
        </div>` : ''}
      </div>
      <div class="list-plain" style="margin-top:12px">
        <div class="list-row"><span class="list-row__label">المعلم</span><span class="list-row__value">${esc(c.teacher_name || 'غير مُسنَد')}</span></div>
        <div class="list-row"><span class="list-row__label">القاعة والحصص</span><span class="list-row__value"><span class="ltr">${esc(c.room || '—')}</span> · ${fmtNum(c.weekly_hours)} حصص أسبوعيًا</span></div>
      </div>
      <div class="stat-row" style="margin-top:12px;margin-bottom:0">
        <div class="stat-mini"><span>الطلاب</span><strong>${fmtNum(c.students_count)}</strong></div>
        <div class="stat-mini"><span>متوسط الدرجات</span><strong>${fmtNum(c.avg_grade, 1)}</strong></div>
        <div class="stat-mini"><span>الحضور</span><strong>${fmtPct(c.attendance_rate)}</strong></div>
      </div>
    </div>
  </article>`;
}

function courseForm({ course = null, teachers = [], onDone }) {
  const editing = Boolean(course);
  const body = `
    <div class="form-grid">
      <div class="form-grid form-grid--2">
        <div class="field"><label for="name">اسم المقرر</label>
          <input class="input" id="name" name="name" required value="${esc(course?.name || '')}"></div>
        <div class="field"><label for="code">رمز المقرر</label>
          <input class="input" id="code" name="code" dir="ltr" required placeholder="MATH-101" value="${esc(course?.code || '')}"></div>
      </div>
      <div class="form-grid form-grid--2">
        <div class="field"><label for="class_name">الصف</label>
          <select class="select" id="class_name" name="class_name">
            ${state.meta.classes.map((c) => `<option value="${esc(c)}" ${course?.class_name === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
          </select></div>
        <div class="field"><label for="teacher_id">المعلم</label>
          <select class="select" id="teacher_id" name="teacher_id">
            <option value="">غير مُسنَد</option>
            ${teachers.map((t) => `<option value="${t.id}" ${course?.teacher_id === t.id ? 'selected' : ''}>${esc(t.full_name)} — ${esc(t.subject)}</option>`).join('')}
          </select></div>
      </div>
      <div class="form-grid form-grid--2">
        <div class="field"><label for="weekly_hours">الحصص الأسبوعية</label>
          <input class="input" id="weekly_hours" name="weekly_hours" type="number" min="1" max="12" value="${course?.weekly_hours ?? 3}"></div>
        <div class="field"><label for="room">القاعة</label>
          <input class="input" id="room" name="room" value="${esc(course?.room || '')}"></div>
      </div>
      <div class="form-grid form-grid--2">
        <div class="field"><label for="capacity">السعة</label>
          <input class="input" id="capacity" name="capacity" type="number" min="1" max="60" value="${course?.capacity ?? 30}"></div>
        <div class="field"><label for="term">الفصل الدراسي</label>
          <input class="input" id="term" name="term" value="${esc(course?.term || state.meta.terms[0] || '')}"></div>
      </div>
    </div>`;

  openSheet({
    title: editing ? 'تعديل المقرر' : 'إضافة مقرر',
    sub: editing ? esc(course.code) : 'سيُسجَّل طلاب الصف تلقائيًا في المقرر',
    bodyHTML: body,
    submitLabel: editing ? 'حفظ' : 'إضافة',
    onSubmit: async (values, { close }) => {
      const payload = {
        name: values.name,
        code: values.code,
        class_name: values.class_name,
        teacher_id: values.teacher_id ? Number(values.teacher_id) : null,
        weekly_hours: Number(values.weekly_hours) || 3,
        room: values.room || null,
        capacity: Number(values.capacity) || 30,
        term: values.term || state.meta.terms[0] || '2026/2027 — الفصل الأول',
      };
      if (editing) await api.patch(`/api/courses/${course.id}`, payload);
      else await api.post('/api/courses', payload);
      toast(editing ? 'تم تحديث المقرر' : 'تمت إضافة المقرر', 'ok');
      close();
      onDone?.();
    },
  });
}

/* ------------------------------- التفاصيل -------------------------------- */
async function renderDetail(outlet, id, navigate) {
  const { data } = await api.get(`/api/courses/${id}`);
  const { course, roster, assessments, recent_sessions } = data;

  outlet.innerHTML = `
    <div class="page-head">
      <div class="page-head__text">
        <button class="btn btn--sm" id="back" style="margin-bottom:8px">${icon('chevron')} رجوع إلى المقررات</button>
        <h1>${esc(course.name)}</h1>
        <p><span class="ltr">${esc(course.code)}</span> · ${esc(course.class_name)} · ${esc(course.term)}</p>
      </div>
      <div class="page-head__actions">
        <a class="btn" href="#/grades?course=${course.id}">${icon('grades')} إدخال درجات</a>
        <a class="btn" href="#/attendance?course=${course.id}">${icon('attendance')} تسجيل حضور</a>
      </div>
    </div>

    <div class="grid grid--2">
      <section class="card span-4">
        <div class="card__body">
          <div class="stat-row">
            <div class="stat-mini"><span>الطلاب</span><strong>${fmtNum(course.students_count)}</strong></div>
            <div class="stat-mini"><span>المتوسط</span><strong>${fmtNum(course.avg_grade, 1)}</strong></div>
            <div class="stat-mini"><span>الحضور</span><strong>${fmtPct(course.attendance_rate)}</strong></div>
          </div>
          <div class="list-plain">
            <div class="list-row"><span class="list-row__label">المعلم</span><span class="list-row__value">${esc(course.teacher_name || 'غير مُسنَد')}</span></div>
            <div class="list-row"><span class="list-row__label">القاعة</span><span class="list-row__value ltr">${esc(course.room || '—')}</span></div>
            <div class="list-row"><span class="list-row__label">الحصص الأسبوعية</span><span class="list-row__value">${fmtNum(course.weekly_hours)}</span></div>
            <div class="list-row"><span class="list-row__label">السعة</span><span class="list-row__value">${fmtNum(course.capacity)}</span></div>
          </div>
        </div>
      </section>

      <section class="card span-8">
        <div class="card__head"><div><h2 class="card__title">التقييمات</h2>
          <p class="card__sub">${fmtNum(assessments.length)} تقييمات مسجّلة</p></div></div>
        <div class="card__body">
          ${assessments.length ? `<div class="table-wrap"><table class="table table--stack">
            <thead><tr><th>التقييم</th><th>الدرجة العظمى</th><th>عدد الطلاب</th><th>المتوسط</th></tr></thead>
            <tbody>${assessments.map((a) => `<tr>
              <td class="cell-main" data-label="">${esc(a.title)}</td>
              <td data-label="العظمى">${fmtNum(a.max_score)}</td>
              <td data-label="الطلاب">${fmtNum(a.graded)}</td>
              <td data-label="المتوسط">${progressCell(a.avg_percentage)}</td>
            </tr>`).join('')}</tbody></table></div>`
            : emptyState({ title: 'لا تقييمات', message: 'ابدأ بإدخال درجات من صفحة الدرجات.' })}
        </div>
      </section>

      <section class="card span-2">
        <div class="card__head"><div><h2 class="card__title">سجل الطلاب</h2>
          <p class="card__sub">${fmtNum(roster.length)} طالبًا مسجّلًا</p></div></div>
        <div class="card__body">
          <div class="table-wrap"><table class="table table--stack">
            <thead><tr><th>الطالب</th><th>الدرجة</th><th>الحضور</th><th>الغياب</th></tr></thead>
            <tbody>${roster.map((r) => `<tr>
              <td class="cell-main" data-label="">
                <a href="#/students/${r.student_id}"><strong>${esc(r.full_name)}</strong></a>
                <div style="font-size:11.5px;color:var(--muted)" class="ltr">${esc(r.student_no)}</div>
              </td>
              <td data-label="الدرجة">${progressCell(r.percentage)}</td>
              <td data-label="الحضور">${progressCell(r.attendance_rate)}</td>
              <td data-label="الغياب">${fmtNum(r.absent)} من ${fmtNum(r.sessions)}</td>
            </tr>`).join('')}</tbody></table></div>
        </div>
      </section>

      <section class="card span-1">
        <div class="card__head"><div><h2 class="card__title">آخر الحصص</h2>
          <p class="card__sub">أحدث ${fmtNum(recent_sessions.length)} حصص</p></div></div>
        <div class="card__body">
          ${recent_sessions.length ? `<div class="list-plain">${recent_sessions.map((s) => `
            <div class="list-row">
              <span class="list-row__label">${esc(fmtDate(s.session_date))}</span>
              <span class="list-row__value">${fmtNum(s.attended)} / ${fmtNum(s.total)} حاضرًا</span>
            </div>`).join('')}</div>` : emptyState({ title: 'لا حصص', message: 'لم يُسجَّل حضور بعد.' })}
        </div>
      </section>
    </div>`;

  outlet.querySelector('#back').addEventListener('click', () => navigate('courses'));
}
