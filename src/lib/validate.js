'use strict';
const { ApiError } = require('./errors');

const ASSESSMENTS = ['quiz', 'homework', 'project', 'monthly', 'final'];
const ATTENDANCE = ['present', 'absent', 'late', 'excused'];

function fail(fields) { throw ApiError.validation(fields); }

function str(body, key, { label, required = false, min = 1, max = 120 } = {}) {
  const raw = body[key];
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    if (required) fail({ [key]: `${label || key} مطلوب` });
    return null;
  }
  const v = String(raw).trim();
  if (v.length < min) fail({ [key]: `${label || key} قصير جدًا` });
  if (v.length > max) fail({ [key]: `${label || key} أطول من ${max} حرفًا` });
  return v;
}

function int(body, key, { label, required = false, min = -Infinity, max = Infinity } = {}) {
  const raw = body[key];
  if (raw === undefined || raw === null || raw === '') {
    if (required) fail({ [key]: `${label || key} مطلوب` });
    return null;
  }
  const v = Number(raw);
  if (!Number.isInteger(v)) fail({ [key]: `${label || key} يجب أن يكون رقمًا صحيحًا` });
  if (v < min || v > max) fail({ [key]: `${label || key} يجب أن يكون بين ${min} و${max}` });
  return v;
}

function num(body, key, { label, required = false, min = -Infinity, max = Infinity } = {}) {
  const raw = body[key];
  if (raw === undefined || raw === null || raw === '') {
    if (required) fail({ [key]: `${label || key} مطلوب` });
    return null;
  }
  const v = Number(raw);
  if (!Number.isFinite(v)) fail({ [key]: `${label || key} يجب أن يكون رقمًا` });
  if (v < min || v > max) fail({ [key]: `${label || key} يجب أن يكون بين ${min} و${max}` });
  return v;
}

function oneOf(body, key, allowed, { label, required = false } = {}) {
  const v = str(body, key, { label, required });
  if (v === null) return null;
  if (!allowed.includes(v)) fail({ [key]: `${label || key} غير صالح` });
  return v;
}

function date(body, key, { label, required = false } = {}) {
  const v = str(body, key, { label, required, max: 10 });
  if (v === null) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) {
    fail({ [key]: `${label || key} يجب أن يكون تاريخًا بصيغة YYYY-MM-DD` });
  }
  return v;
}

function email(body, key = 'email', { label = 'البريد الإلكتروني', required = true } = {}) {
  const v = str(body, key, { label, required, max: 160 });
  if (v === null) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) fail({ [key]: `${label} غير صحيح` });
  return v.toLowerCase();
}

function phone(body, key, { label = 'رقم الهاتف', required = false } = {}) {
  const v = str(body, key, { label, required, max: 24 });
  if (v === null) return null;
  if (!/^[+0-9\s()-]{6,24}$/.test(v)) fail({ [key]: `${label} غير صحيح` });
  return v;
}

function idParam(value, label = 'المعرّف') {
  const v = Number(value);
  if (!Number.isInteger(v) || v < 1) throw ApiError.badRequest(`${label} غير صحيح`);
  return v;
}

/**
 * مُدقّق يجمع كل أخطاء الحقول ثم يرميها مرة واحدة (422)،
 * حتى تعرض الواجهة الخطأ بجانب كل حقل بدلًا من الأول فقط.
 */
class Validator {
  constructor(body = {}) {
    this.body = body || {};
    this.errors = {};
  }
  _run(fn) {
    try {
      return fn();
    } catch (err) {
      if (err instanceof ApiError && err.fields) {
        Object.assign(this.errors, err.fields);
        return null;
      }
      throw err;
    }
  }
  str(key, opts) { return this._run(() => str(this.body, key, opts)); }
  int(key, opts) { return this._run(() => int(this.body, key, opts)); }
  num(key, opts) { return this._run(() => num(this.body, key, opts)); }
  oneOf(key, allowed, opts) { return this._run(() => oneOf(this.body, key, allowed, opts)); }
  date(key, opts) { return this._run(() => date(this.body, key, opts)); }
  email(key = 'email', opts) { return this._run(() => email(this.body, key, opts)); }
  phone(key, opts) { return this._run(() => phone(this.body, key, opts)); }
  throwIfErrors() {
    if (Object.keys(this.errors).length) throw ApiError.validation(this.errors);
  }
}

module.exports = {
  str, int, num, oneOf, date, email, phone, idParam, Validator, ASSESSMENTS, ATTENDANCE,
};
