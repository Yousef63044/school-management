'use strict';

class ApiError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields || null;
  }
  static badRequest(message, fields) { return new ApiError(400, 'bad_request', message, fields); }
  static unauthorized(message = 'يجب تسجيل الدخول أولًا') { return new ApiError(401, 'unauthorized', message); }
  static forbidden(message = 'لا تملك صلاحية تنفيذ هذا الإجراء') { return new ApiError(403, 'forbidden', message); }
  static notFound(message = 'العنصر غير موجود') { return new ApiError(404, 'not_found', message); }
  static conflict(message, fields) { return new ApiError(409, 'conflict', message, fields); }
  static validation(fields, message = 'تحقق من الحقول المدخلة') {
    return new ApiError(422, 'validation_failed', message, fields);
  }
}

module.exports = { ApiError };
