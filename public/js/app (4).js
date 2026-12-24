/* الهيكل العام: القائمة الجانبية، الشريط العلوي، والتوجيه */
import { api, ApiError } from './api.js';
import { state } from './store.js';
import { icon, brandMark, esc, initials, roleLabels, toast } from './ui.js';
import * as dashboardView from './views/dashboard.js';
import * as studentsView from './views/students.js';
import * as teachersView from './views/teachers.js';
import * as coursesView from './views/courses.js';
import * as gradesView from './views/grades.js';
import * as attendanceView from './views/attendance.js';
import * as loginView from './views/login.js';

const ROUTES = [
  { key: 'dashboard', title: 'لوحة التحكم', crumb: 'نظرة عامة على المدرسة', icon: 'dashboard', group: 'الرئيسية', view: dashboardView },
  { key: 'students', title: 'الطلاب', crumb: 'سجلات الطلاب والتسجيل', icon: 'students', group: 'الإدارة', view: studentsView },
  { key: 'teachers', title: 'المعلمون', crumb: 'هيئة التدريس', icon: 'teachers', group: 'الإدارة', view: teachersView, adminOnly: true },
  { key: 'courses', title: 'المقررات', crumb: 'المقررات والصفوف', icon: 'courses', group: 'الإدارة', view: coursesView },
  { key: 'grades', title: 'الدرجات', crumb: 'التقييمات وإدخال الدرجات', icon: 'grades', group: 'التقييم', view: gradesView },
  { key: 'attendance', title: 'الحضور', crumb: 'سجل الحضور والغياب', icon: 'attendance', group: 'التقييم', view: attendanceView },
];

const appEl = document.getElementById('app');

function routesFor(user) {
  return ROUTES.filter((r) => !r.adminOnly || user.role === 'admin');
}

export function navigate(path) {
  if (location.hash === `#/${path}`) route();
  else location.hash = `#/${path}`;
}

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, search] = raw.split('?');
  const [key, param] = path.split('/');
  const query = Object.fromEntries(new URLSearchParams(search || ''));
  return { key: key || 'dashboard', param: param || null, query };
}

function navMarkup(user, activeKey) {
  const groups = new Map();
  for (const r of routesFor(user)) {
    if (!groups.has(r.group)) groups.set(r.group, []);
    groups.get(r.group).push(r);
  }
  return [...groups.entries()].map(([group, items]) => `
    <div class="nav-group">
      <div class="nav-label">${esc(group)}</div>
      ${items.map((item) => `
        <a class="nav-item ${item.key === activeKey ? 'is-active' : ''}" href="#/${item.key}"
           ${item.key === activeKey ? 'aria-current="page"' : ''}>
          ${icon(item.icon)}<span>${esc(item.title)}</span>
        </a>`).join('')}
    </div>`).join('');
}

function shellMarkup(user, activeKey) {
  const teacherName = user.teacher ? user.teacher.full_name : null;
  return `
    <div class="shell">
      <aside class="sidebar" id="sidebar" aria-label="القائمة الرئيسية">
        <div class="sidebar__head">
          <span class="brand-mark">${brandMark}</span>
          <div class="brand-text">
            <strong>ثانوية النور</strong>
            <span>لوحة الإدارة</span>
          </div>
          <button class="sidebar__close" id="sidebar-close" aria-label="إغلاق القائمة">${icon('close')}</button>
        </div>
        <nav class="sidebar__nav">${navMarkup(user, activeKey)}</nav>
        <div class="sidebar__foot">
          <div class="user-card">
            <span class="avatar">${esc(initials(user.name))}</span>
            <div class="user-card__meta">
              <strong>${esc(user.name)}</strong>
              <span>${esc(user.teacher ? `معلم · ${user.teacher.subject}` : (roleLabels[user.role] || ''))}</span>
            </div>
            <button class="user-card__out" id="logout" aria-label="تسجيل الخروج" title="تسجيل الخروج">${icon('logout')}</button>
          </div>
        </div>
      </aside>
      <div class="backdrop" id="backdrop"></div>
      <div class="main">
        <header class="topbar">
          <button class="topbar__menu" id="menu-toggle" aria-label="فتح القائمة">${icon('menu')}</button>
          <div class="topbar__titles">
            <div class="topbar__title" id="page-title">لوحة التحكم</div>
            <div class="topbar__crumb" id="page-crumb"></div>
          </div>
          <div class="topbar__actions">
            <span class="badge badge--plain badge--muted">${esc(roleLabels[user.role])}</span>
            <span class="avatar" aria-hidden="true">${esc(initials(user.name))}</span>
          </div>
        </header>
        <main class="content" id="main">
          <div id="outlet"></div>
        </main>
      </div>
    </div>`;
}

function bindShell() {
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('backdrop');
  const open = () => { sidebar.classList.add('is-open'); backdrop.classList.add('is-open'); };
  const close = () => { sidebar.classList.remove('is-open'); backdrop.classList.remove('is-open'); };

  document.getElementById('menu-toggle')?.addEventListener('click', open);
  document.getElementById('sidebar-close')?.addEventListener('click', close);
  backdrop?.addEventListener('click', close);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  document.querySelectorAll('.nav-item').forEach((a) => a.addEventListener('click', close));

  document.getElementById('logout')?.addEventListener('click', async () => {
    try { await api.post('/api/auth/logout', {}); } catch { /* تجاهل */ }
    state.user = null;
    renderLogin();
  });
}

async function route() {
  const { key, param, query } = parseHash();
  const view = ROUTES.find((r) => r.key === key) || ROUTES[0];
  if (view.adminOnly && state.user.role !== 'admin') return navigate('dashboard');

  const outlet = document.getElementById('outlet');
  if (!outlet) return;

  document.querySelectorAll('.nav-item').forEach((a) => {
    a.classList.toggle('is-active', a.getAttribute('href') === `#/${view.key}`);
  });
  const titleEl = document.getElementById('page-title');
  const crumbEl = document.getElementById('page-crumb');
  if (titleEl) titleEl.textContent = view.title;
  if (crumbEl) crumbEl.textContent = view.crumb;
  document.title = `${view.title} — ثانوية النور`;

  outlet.innerHTML = `<div class="skeleton" style="height:120px;margin-bottom:12px"></div>
    <div class="skeleton" style="height:280px"></div>`;
  window.scrollTo({ top: 0, behavior: 'instant' });

  try {
    await view.view.render(outlet, { param, query, navigate });
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      state.user = null;
      renderLogin();
      return;
    }
    outlet.innerHTML = `<div class="card"><div class="card__body">
      <div class="empty">${icon('alert')}<strong>تعذّر تحميل الصفحة</strong>
      <p>${esc(err.message || 'خطأ غير معروف')}</p>
      <p style="margin-top:12px"><button class="btn" id="retry">إعادة المحاولة</button></p></div>
    </div></div>`;
    outlet.querySelector('#retry')?.addEventListener('click', () => location.reload());
  }
}

function renderLogin(message) {
  appEl.innerHTML = '';
  loginView.render(appEl, { onLoggedIn: boot, message });
}

async function boot() {
  try {
    const { data } = await api.get('/api/auth/me');
    if (!data.user) {
      renderLogin();
      return;
    }
    state.user = data.user;
    const meta = await api.get('/api/meta');
    state.meta = meta.data;

    const { key } = parseHash();
    appEl.innerHTML = shellMarkup(state.user, key);
    bindShell();
    if (!location.hash) location.hash = '#/dashboard';
    await route();
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      renderLogin();
      return;
    }
    appEl.innerHTML = `<div style="padding:40px;text-align:center">
      <p>${esc(err.message || 'تعذّر تشغيل التطبيق')}</p>
      <button class="btn" id="retry-app" style="margin-top:12px">إعادة المحاولة</button></div>`;
    appEl.querySelector('#retry-app')?.addEventListener('click', () => location.reload());
  }
}

window.addEventListener('hashchange', () => { if (state.user) route(); });
boot();
