/* شاشة تسجيل الدخول */
import { api } from '../api.js';
import { brandMark, esc, icon } from '../ui.js';

const POINTS = [
  'إدارة كاملة للطلاب والمقررات والدرجات',
  'تسجيل الحضور لكل حصة في ثوانٍ',
  'لوحة تحكم برسوم تُقرأ على الهاتف',
];

export function render(container, { onLoggedIn, message } = {}) {
  container.innerHTML = `
    <div class="login">
      <section class="login__brand">
        <div style="display:flex;align-items:center;gap:12px">
          <span class="login__mark">${brandMark}</span>
          <div>
            <div class="login__name">ثانوية النور</div>
            <div class="login__tag">نظام إدارة المدرسة</div>
          </div>
        </div>
        <p class="login__pitch">لوحة واحدة تجمع الطلاب والمقررات والدرجات والحضور،
          بواجهة عربية تعمل بسلاسة على الهاتف قبل الحاسوب.</p>
        <div class="login__points">
          ${POINTS.map((p) => `<div class="login__point">${icon('check')}<span>${esc(p)}</span></div>`).join('')}
        </div>
      </section>

      <section class="login__form-wrap">
        <div class="login__card">
          <h1 class="login__title">تسجيل الدخول</h1>
          <p class="login__sub">أدخل بيانات حسابك للوصول إلى لوحة الإدارة.</p>

          <form class="login__form" id="login-form" novalidate>
            ${message ? `<div class="badge badge--warn" style="justify-content:flex-start">${esc(message)}</div>` : ''}
            <div class="field">
              <label for="email">البريد الإلكتروني</label>
              <input class="input" id="email" name="email" type="email" dir="ltr" autocomplete="username"
                inputmode="email" placeholder="you@school.test" required>
            </div>
            <div class="field">
              <label for="password">كلمة المرور</label>
              <input class="input" id="password" name="password" type="password" dir="ltr"
                autocomplete="current-password" placeholder="••••••••" required>
            </div>
            <div id="login-error" role="alert" style="font-size:12.5px;color:var(--danger);min-height:18px"></div>
            <button class="btn btn--primary" type="submit" style="min-height:44px">دخول</button>
          </form>

          <div class="demo-box">
            <div class="demo-box__title">حسابان تجريبيان للعرض</div>
            <div class="demo-box__row">
              <button class="demo-chip" type="button" data-email="admin@school.test" data-password="admin123">
                ${icon('teachers')}<b>مدير المدرسة</b> admin@school.test
              </button>
              <button class="demo-chip" type="button" data-email="teacher@school.test" data-password="teacher123">
                ${icon('courses')}<b>معلم</b> teacher@school.test
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>`;

  const form = container.querySelector('#login-form');
  const email = container.querySelector('#email');
  const password = container.querySelector('#password');
  const errorBox = container.querySelector('#login-error');
  const submit = form.querySelector('button[type="submit"]');

  container.querySelectorAll('.demo-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      email.value = chip.dataset.email;
      password.value = chip.dataset.password;
      errorBox.textContent = '';
      submit.focus();
    });
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorBox.textContent = '';
    submit.disabled = true;
    const label = submit.textContent;
    submit.innerHTML = '<span class="spinner"></span>';
    try {
      await api.post('/api/auth/login', { email: email.value.trim(), password: password.value });
      onLoggedIn();
    } catch (err) {
      errorBox.textContent = err.message || 'تعذّر تسجيل الدخول';
      submit.disabled = false;
      submit.textContent = label;
    }
  });

  email.focus();
}
