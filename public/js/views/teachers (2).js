/* المعلمون: قائمة هيئة التدريس + إضافة/تعديل (للمدير) */
import { api } from '../api.js';
import { state } from '../store.js';
import {
  confirmDialog, emptyState, esc, fmtDate, fmtNum, fmtPct, icon, initials, openSheet, toast,
} from '../ui.js';

const isAdmin = () => state.user.role === 'admin';

export async function render(outlet) {
  outlet.innerHTML = `
    <div class="page-head">
      <div class="page-head__text">
        <h1>المعلمون</h1>
        <p id="teachers-count">جارٍ التحميل…</p>
      </div>
      <div class="page-head__actions">
        ${isAdmin() ? `<button class="btn btn--primary" id="add-teacher">${icon('plus')} إضافة معلم</button>` : ''}
      </div>
    </div>
    <div class="card"><div class="card__body">
      <div id="teachers-body"><div class="skeleton" style="height:260px"></div></div>
    </div></div>`;

  const host = outlet.querySelector('#teachers-body');
  const countEl = outlet.querySelector('#teachers-count');

  async function load() {
    const { data } = await api.get('/api/teachers');
    countEl.textContent = `${fmtNum(data.length)} معلمًا في هيئة التدريس`;
    if (!data.length) {
      host.innerHTML = emptyState({ title: 'لا معلمون', message: 'أضف أول معلم للبدء.' });
      return;
    }
    host.innerHTML = `<div class="table-wrap"><table class="table table--stack">
      <thead><tr><th>المعلم</th><th>المادة</th><th>المقررات</th><th>الطلاب</th><th>تاريخ التعيين</th><th>الحالة</th><th></th></tr></thead>
      <tbody>${data.map((t) => `<tr data-teacher="${t.id}">
        <td class="cell-main" data-label="">
          <div class="cell-person">
            <span class="avatar avatar--sm">${esc(initials(t.full_name))}</span>
            <div><strong>${esc(t.full_name)}</strong><span class="ltr">${esc(t.email)}</span></div>
          </div>
        </td>
        <td data-label="المادة">${esc(t.subject)}</td>
        <td data-label="المقررات">${fmtNum(t.courses_count)}</td>
        <td data-label="الطلاب">${fmtNum(t.students_count)}</td>
        <td data-label="التعيين">${esc(fmtDate(t.hire_date))}</td>
        <td data-label="الحالة">${t.status === 'active'
          ? '<span class="badge badge--ok">نشط</span>'
          : '<span class="badge badge--muted">غير نشط</span>'}</td>
        <td data-label="">
          <div class="actions">
            <button class="btn btn--sm" data-view="${t.id}">${icon('chevronLeft')} الملف</button>
            ${isAdmin() ? `<button class="btn btn--sm btn--icon" data-edit="${t.id}" aria-label="تعديل">${icon('edit')}</button>
            <button class="btn btn--sm btn--icon btn--danger" data-del="${t.id}" aria-label="حذف">${icon('trash')}</button>` : ''}
          </div>
        </td>
      </tr>`).join('')}</tbody></table></div>`;

    host.querySelectorAll('[data-view]').forEach((btn) => btn.addEventListener('click', () => viewTeacher(btn.dataset.view)));
    host.querySelectorAll('[data-edit]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const teacher = data.find((t) => String(t.id) === btn.dataset.edit);
        teacherForm({ teacher, onDone: load });
      });
    });
    host.querySelectorAll('[data-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const teacher = data.find((t) => String(t.id) === btn.dataset.del);
        const ok = await confirmDialog({
          title: 'حذف المعلم',
          message: `سيُحذف ${teacher.full_name} من هيئة التدريس، وستبقى مقرراته بدون معلم.`,
          confirmLabel: 'حذف', danger: true,
        });
        if (!ok) return;
        try {
          await api.del(`/api/teachers/${teacher.id}`);
          toast('تم حذف المعلم', 'ok');
          load();
        } catch (err) { toast(err.message, 'error'); }
      });
    });
  }

  async function viewTeacher(id) {
    const { data } = await api.get(`/api/teachers/${id}`);
    const t = data.teacher;
    openSheet({
      title: t.full_name,
      sub: `${t.subject} · ${t.email}`,
      submitLabel: 'إغلاق',
      cancelLabel: 'إغلاق',
      bodyHTML: `
        <div class="stat-row">
          <div class="stat-mini"><span>المقررات</span><strong>${fmtNum(t.courses_count)}</strong></div>
          <div class="stat-mini"><span>الطلاب</span><strong>${fmtNum(t.students_count)}</strong></div>
          <div class="stat-mini"><span>التعيين</span><strong style="font-size:13px">${esc(fmtDate(t.hire_date))}</strong></div>
        </div>
        <div class="list-plain">
          <div class="list-row"><span class="list-row__label">الهاتف</span><span class="list-row__value ltr">${esc(t.phone || '—')}</span></div>
        </div>
        <h3 class="card__title" style="margin:16px 0 8px">المقررات</h3>
        ${data.courses.length ? `<div class="list-plain">${data.courses.map((c) => `
          <a class="list-row" href="#/courses/${c.id}" style="text-decoration:none;color:inherit">
            <span class="list-row__label">${esc(c.name)} · ${esc(c.class_name)}</span>
            <span class="list-row__value">${fmtNum(c.students_count)} طالبًا · ${fmtPct(c.avg_grade, 1)}</span>
          </a>`).join('')}</div>`
          : emptyState({ title: 'لا مقررات', message: 'لم يُسنَد لهذا المعلم أي مقرر.' })}
      `,
      onSubmit: async (values, { close }) => { close(); },
    });
  }

  function teacherForm({ teacher = null, onDone }) {
    const editing = Boolean(teacher);
    openSheet({
      title: editing ? 'تعديل بيانات المعلم' : 'إضافة معلم',
      sub: editing ? esc(teacher.email) : 'سيُضاف إلى هيئة التدريس فورًا',
      bodyHTML: `<div class="form-grid">
        <div class="field"><label for="full_name">الاسم الكامل</label>
          <input class="input" id="full_name" name="full_name" required value="${esc(teacher?.full_name || '')}"></div>
        <div class="field"><label for="email">البريد الإلكتروني</label>
          <input class="input" id="email" name="email" type="email" dir="ltr" required value="${esc(teacher?.email || '')}"></div>
        <div class="form-grid form-grid--2">
          <div class="field"><label for="subject">المادة</label>
            <input class="input" id="subject" name="subject" list="subjects" required value="${esc(teacher?.subject || '')}">
            <datalist id="subjects">${state.meta.subjects.map((s) => `<option value="${esc(s)}"></option>`).join('')}</datalist>
          </div>
          <div class="field"><label for="phone">الهاتف</label>
            <input class="input" id="phone" name="phone" dir="ltr" value="${esc(teacher?.phone || '')}"></div>
        </div>
        <div class="form-grid form-grid--2">
          <div class="field"><label for="hire_date">تاريخ التعيين</label>
            <input class="input" id="hire_date" name="hire_date" type="date" value="${esc(teacher?.hire_date || '')}"></div>
          <div class="field"><label for="status">الحالة</label>
            <select class="select" id="status" name="status">
              <option value="active" ${teacher?.status === 'active' ? 'selected' : ''}>نشط</option>
              <option value="inactive" ${teacher?.status === 'inactive' ? 'selected' : ''}>غير نشط</option>
            </select></div>
        </div>
      </div>`,
      submitLabel: editing ? 'حفظ' : 'إضافة',
      onSubmit: async (values, { close }) => {
        const payload = {
          full_name: values.full_name,
          email: values.email,
          subject: values.subject,
          phone: values.phone || null,
          hire_date: values.hire_date || null,
          status: values.status,
        };
        if (editing) await api.patch(`/api/teachers/${teacher.id}`, payload);
        else await api.post('/api/teachers', payload);
        toast(editing ? 'تم تحديث بيانات المعلم' : 'تمت إضافة المعلم', 'ok');
        close();
        onDone?.();
      },
    });
  }

  outlet.querySelector('#add-teacher')?.addEventListener('click', () => teacherForm({ onDone: load }));
  await load();
}
