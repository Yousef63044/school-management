'use strict';
const express = require('express');
const { ApiError } = require('../lib/errors');
const { str } = require('../lib/validate');
const auth = require('../lib/auth');

const attempts = new Map();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 10;

function tooManyAttempts(ip) {
  const now = Date.now();
  const rec = attempts.get(ip);
  if (!rec || now - rec.first > WINDOW_MS) return false;
  return rec.count >= MAX_ATTEMPTS;
}
function noteAttempt(ip) {
  const now = Date.now();
  const rec = attempts.get(ip);
  if (!rec || now - rec.first > WINDOW_MS) attempts.set(ip, { first: now, count: 1 });
  else rec.count += 1;
}

module.exports = (db) => {
  const router = express.Router();
  const secureCookie = process.env.NODE_ENV === 'production' && process.env.COOKIE_SECURE === 'true';

  router.post('/login', (req, res) => {
    const ip = req.ip || 'unknown';
    if (tooManyAttempts(ip)) throw new ApiError(429, 'too_many_attempts', 'محاولات كثيرة. حاول بعد عشر دقائق.');
    const email = str(req.body, 'email', { label: 'البريد الإلكتروني', required: true, max: 160 });
    const password = str(req.body, 'password', { label: 'كلمة المرور', required: true, max: 200 });

    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase());
    if (!user || !auth.verifyPassword(password, user.password_hash)) {
      noteAttempt(ip);
      throw new ApiError(401, 'invalid_credentials', 'البريد الإلكتروني أو كلمة المرور غير صحيحة');
    }
    attempts.delete(ip);

    const { token, expires } = auth.createSession(db, user.id);
    db.prepare("UPDATE users SET last_login_at = datetime('now') WHERE id = ?").run(user.id);
    db.prepare(`INSERT INTO activity_log (user_id, user_name, action, entity, entity_label)
                VALUES (?, ?, 'login', 'session', ?)`).run(user.id, user.name, `تسجيل دخول (${user.role === 'admin' ? 'مدير' : 'معلم'})`);
    res.setHeader('Set-Cookie', auth.cookieHeader(token, expires, secureCookie));
    res.json({ data: { user: publicUser(db, user) } });
  });

  router.post('/logout', (req, res) => {
    auth.destroySession(db, req.sessionToken);
    res.setHeader('Set-Cookie', auth.clearCookieHeader(secureCookie));
    res.json({ data: { ok: true } });
  });

  router.get('/me', (req, res) => {
    if (!req.user) return res.status(200).json({ data: { user: null } });
    res.json({ data: { user: publicUser(db, req.user) } });
  });

  return router;
};

function publicUser(db, user) {
  let teacher = null;
  if (user.teacher_id) {
    teacher = db.prepare('SELECT id, full_name, subject FROM teachers WHERE id = ?').get(user.teacher_id) || null;
  }
  return {
    id: user.id, name: user.name, email: user.email, role: user.role,
    teacher_id: user.teacher_id || null, teacher,
  };
}
