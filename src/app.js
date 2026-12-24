'use strict';
const path = require('node:path');
const express = require('express');
const { getDb } = require('./db');
const { ApiError } = require('./lib/errors');
const { attachUser, purgeExpired } = require('./lib/auth');

function createApp({ db = getDb(), root = path.join(__dirname, '..') } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '200kb' }));

  // ترويسات أمان أساسية
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Content-Security-Policy',
      "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self'; connect-src 'self'");
    next();
  });

  purgeExpired(db);
  app.use(attachUser(db));

  const api = express.Router();
  api.use('/auth', require('./routes/auth')(db));
  api.use('/meta', require('./routes/meta')(db));
  api.use('/dashboard', require('./routes/dashboard')(db));
  api.use('/students', require('./routes/students')(db));
  api.use('/teachers', require('./routes/teachers')(db));
  api.use('/courses', require('./routes/courses')(db));
  api.use('/grades', require('./routes/grades')(db));
  api.use('/attendance', require('./routes/attendance')(db));
  api.get('/health', (_req, res) => res.json({ data: { ok: true, time: new Date().toISOString() } }));
  api.use((_req, _res, next) => next(ApiError.notFound('المسار غير موجود')));
  app.use('/api', api);

  // الواجهة
  const publicDir = path.join(root, 'public');
  app.use(express.static(publicDir, { extensions: ['html'], maxAge: '1h', setHeaders(res, file) {
    if (file.endsWith('.woff2')) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  } }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(publicDir, 'index.html'));
  });

  // معالج الأخطاء
  app.use((err, req, res, _next) => {
    if (err instanceof ApiError) {
      return res.status(err.status).json({
        error: { code: err.code, message: err.message, ...(err.fields ? { fields: err.fields } : {}) },
      });
    }
    if (err && err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: { code: 'bad_json', message: 'صيغة JSON غير صحيحة' } });
    }
    console.error('[error]', req.method, req.originalUrl, err);
    res.status(500).json({ error: { code: 'server_error', message: 'حدث خطأ غير متوقع في الخادم' } });
  });

  return app;
}

module.exports = { createApp };
