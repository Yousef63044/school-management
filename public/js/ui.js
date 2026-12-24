/* أدوات الواجهة: أيقونات، تنسيق، تنبيهات، نوافذ */

export const esc = (value) => String(value ?? '')
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;').replaceAll("'", '&#39;');

const ICONS = {
  dashboard: '<rect x="3" y="3" width="7" height="9" rx="2"/><rect x="14" y="3" width="7" height="5" rx="2"/><rect x="14" y="12" width="7" height="9" rx="2"/><rect x="3" y="16" width="7" height="5" rx="2"/>',
  students: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  teachers: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/><path d="m9 15 2 2 4-4"/>',
  courses: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  grades: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
  attendance: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="m9 16 2 2 4-4"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  close: '<path d="M18 6 6 18M6 6l12 12"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
  edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4z"/>',
  trash: '<path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
  chevron: '<path d="m15 18-6-6 6-6"/>',
  chevronLeft: '<path d="m9 18 6-6-6-6"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  alert: '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5M12 15V3"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  award: '<circle cx="12" cy="8" r="6"/><path d="m9 13-2 9 5-3 5 3-2-9"/>',
  trend: '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>',
  book: '<path d="M4 4h6a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4z"/><path d="M20 4h-6a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>',
  sparkle: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4"/><path d="m6.3 6.3 2.8 2.8M14.9 14.9l2.8 2.8M17.7 6.3l-2.8 2.8M9.1 14.9l-2.8 2.8"/>',
};

export function icon(name, cls = '') {
  const body = ICONS[name] || ICONS.info;
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

export const brandMark = `<svg viewBox="0 0 64 64" aria-hidden="true">
  <path d="M32 12 56 24 32 36 8 24Z" fill="#fff"/>
  <path d="M18 30v11c0 4.4 6.3 8 14 8s14-3.6 14-8V30l-14 7Z" fill="#9fd8cc"/>
  <path d="M52 26v14" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".65"/>
</svg>`;

/* ------------------------------- تنسيق ---------------------------------- */
const AR = 'ar-EG-u-nu-latn';
const dateFmt = new Intl.DateTimeFormat(AR, { day: 'numeric', month: 'long', year: 'numeric' });
const weekdayFmt = new Intl.DateTimeFormat(AR, { weekday: 'long', day: 'numeric', month: 'long' });

export const fmtDate = (iso) => (iso ? dateFmt.format(new Date(iso)) : '—');
export const fmtShort = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
};
export const fmtWeekday = (iso) => (iso ? weekdayFmt.format(new Date(iso)) : '—');
export const fmtNum = (n, digits = 0) => (n === null || n === undefined || Number.isNaN(Number(n))
  ? '—' : Number(n).toLocaleString(AR, { minimumFractionDigits: digits, maximumFractionDigits: digits }));
export const fmtPct = (n, digits = 0) => (n === null || n === undefined ? '—' : `${fmtNum(n, digits)}%`);

export function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '؟';
  const first = parts[0][0] || '';
  if (parts.length === 1) return first;
  const family = parts[parts.length - 1].replace(/^ال/, '');
  return `${first}${family[0] || ''}`;
}

export function todayIso() {
  const d = new Date();
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
}

/* ------------------------------ التنبيهات -------------------------------- */
export function toast(message, type = 'info') {
  const host = document.getElementById('toasts');
  if (!host) return;
  const node = document.createElement('div');
  node.className = `toast toast--${type}`;
  node.innerHTML = `${icon(type === 'error' ? 'alert' : type === 'ok' ? 'check' : 'info')}<span>${esc(message)}</span>`;
  host.appendChild(node);
  setTimeout(() => {
    node.style.transition = 'opacity .2s, transform .2s';
    node.style.opacity = '0';
    node.style.transform = 'translateY(6px)';
    setTimeout(() => node.remove(), 220);
  }, 3200);
}

/* ------------------------------- النوافذ -------------------------------- */
/**
 * نافذة نموذج قابلة لإعادة الاستخدام.
 * onSubmit(values, helpers) — ارمِ ApiError لإظهار الأخطاء بجانب الحقول.
 */
export function openSheet({ title, sub = '', bodyHTML, submitLabel = 'حفظ', cancelLabel = 'إلغاء', onSubmit, wide = false }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'sheet';
  dialog.innerHTML = `
    <div class="sheet__panel" ${wide ? 'style="max-width:640px;margin:auto"' : ''}>
      <div class="sheet__head">
        <div>
          <div class="sheet__title">${esc(title)}</div>
          ${sub ? `<div class="sheet__sub">${esc(sub)}</div>` : ''}
        </div>
        <button class="sheet__close" type="button" aria-label="إغلاق">${icon('close')}</button>
      </div>
      <form novalidate>
        <div class="sheet__body">${bodyHTML}</div>
        <div class="sheet__foot">
          <button class="btn btn--primary" type="submit">${esc(submitLabel)}</button>
          <button class="btn" type="button" data-close>${esc(cancelLabel)}</button>
        </div>
      </form>
    </div>`;
  document.body.appendChild(dialog);
  dialog.showModal();

  const form = dialog.querySelector('form');
  const submitBtn = dialog.querySelector('button[type="submit"]');
  const close = () => { dialog.close(); dialog.remove(); };
  dialog.querySelector('.sheet__close').addEventListener('click', close);
  dialog.querySelector('[data-close]').addEventListener('click', close);
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  dialog.addEventListener('click', (e) => { if (e.target === dialog) close(); });

  const clearErrors = () => {
    form.querySelectorAll('.field__error').forEach((n) => n.remove());
    form.querySelectorAll('[aria-invalid="true"]').forEach((n) => n.removeAttribute('aria-invalid'));
  };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearErrors();
    const values = Object.fromEntries(new FormData(form).entries());
    submitBtn.disabled = true;
    const original = submitBtn.textContent;
    submitBtn.innerHTML = '<span class="spinner"></span>';
    try {
      await onSubmit(values, { form, close });
    } catch (err) {
      if (err && err.fields) {
        for (const [key, message] of Object.entries(err.fields)) {
          const input = form.querySelector(`[name="${key}"]`);
          const field = input ? input.closest('.field') : null;
          if (field) {
            input.setAttribute('aria-invalid', 'true');
            const msg = document.createElement('div');
            msg.className = 'field__error';
            msg.textContent = message;
            field.appendChild(msg);
          }
        }
        toast('تحقّق من الحقول المميزة بالأحمر', 'error');
      } else {
        toast(err.message || 'تعذّر الحفظ', 'error');
      }
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = original;
    }
  });

  return { dialog, close };
}

export function confirmDialog({ title, message, confirmLabel = 'تأكيد', danger = false }) {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'sheet';
    dialog.innerHTML = `
      <div class="sheet__panel" style="max-width:420px;margin:auto">
        <div class="sheet__head">
          <div>
            <div class="sheet__title">${esc(title)}</div>
            <div class="sheet__sub">${esc(message)}</div>
          </div>
        </div>
        <div class="sheet__foot">
          <button class="btn ${danger ? 'btn--danger' : 'btn--primary'}" data-ok>${esc(confirmLabel)}</button>
          <button class="btn" data-cancel>إلغاء</button>
        </div>
      </div>`;
    document.body.appendChild(dialog);
    dialog.showModal();
    const done = (value) => { dialog.close(); dialog.remove(); resolve(value); };
    dialog.querySelector('[data-ok]').addEventListener('click', () => done(true));
    dialog.querySelector('[data-cancel]').addEventListener('click', () => done(false));
    dialog.addEventListener('cancel', (e) => { e.preventDefault(); done(false); });
  });
}

/* ------------------------------ عناصر جاهزة ------------------------------ */
export const statusLabels = { present: 'حاضر', absent: 'غائب', late: 'متأخر', excused: 'بعذر' };
export const assessmentLabels = {
  quiz: 'اختبار قصير', homework: 'واجب', project: 'مشروع', monthly: 'اختبار شهري', final: 'اختبار نهائي',
};
export const roleLabels = { admin: 'مدير المدرسة', teacher: 'معلم' };
export const classOrder = ['الصف الأول الثانوي', 'الصف الثاني الثانوي', 'الصف الثالث الثانوي'];

export function attendanceBadge(status) {
  const map = { present: 'ok', late: 'warn', absent: 'danger', excused: 'info' };
  return `<span class="badge badge--${map[status] || 'muted'}">${esc(statusLabels[status] || status)}</span>`;
}

export function scoreTone(value) {
  if (value === null || value === undefined) return 'muted';
  if (value >= 75) return 'ok';
  if (value >= 60) return 'warn';
  return 'danger';
}

export function progressCell(value, { tone = true } = {}) {
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  const cls = tone ? (v >= 75 ? '' : v >= 60 ? ' progress--warn' : ' progress--danger') : '';
  return `<div class="score-cell"><div class="progress${cls}" style="--v:${v}"><i></i></div>
    <span>${value === null || value === undefined ? '—' : fmtPct(value)}</span></div>`;
}

export function emptyState({ title, message, action = '' }) {
  return `<div class="empty">${icon('search')}<strong>${esc(title)}</strong>${esc(message || '')}${action}</div>`;
}

export function skeletonRows(rows = 5, height = 46) {
  return Array.from({ length: rows }, () => `<div class="skeleton" style="height:${height}px;margin-bottom:8px"></div>`).join('');
}
