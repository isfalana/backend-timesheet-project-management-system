class ApiError extends Error {
  constructor(statusCode, message, code = 'INTERNAL_ERROR', details = null) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Error.captureStackTrace(this, this.constructor);
  }

  static badRequest(message, details = null, code = 'BAD_REQUEST') {
    return new ApiError(400, message, code, details);
  }

  static unauthorized(message = 'Autentikasi diperlukan', code = 'UNAUTHORIZED') {
    return new ApiError(401, message, code);
  }

  static forbidden(message = 'Anda tidak memiliki akses untuk aksi ini', code = 'FORBIDDEN') {
    return new ApiError(403, message, code);
  }

  static notFound(message = 'Data tidak ditemukan', code = 'NOT_FOUND') {
    return new ApiError(404, message, code);
  }

  static conflict(message, details = null, code = 'CONFLICT') {
    return new ApiError(409, message, code, details);
  }

  static unprocessable(message, details = null, code = 'UNPROCESSABLE_ENTITY') {
    return new ApiError(422, message, code, details);
  }
}

module.exports = ApiError;
