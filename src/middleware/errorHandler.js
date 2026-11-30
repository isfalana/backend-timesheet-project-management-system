const multer = require('multer');
const { ValidationError, UniqueConstraintError, ForeignKeyConstraintError } = require('sequelize');
const ApiError = require('../utils/ApiError');
const { sendError } = require('../utils/response');
const env = require('../config/env');

const notFoundHandler = (req, res) => {
  return sendError(res, {
    statusCode: 404,
    code: 'ROUTE_NOT_FOUND',
    message: `Endpoint ${req.method} ${req.originalUrl} tidak ditemukan`,
  });
};

const errorHandler = (err, _req, res, _next) => {
  if (err instanceof ApiError) {
    return sendError(res, {
      statusCode: err.statusCode,
      code: err.code,
      message: err.message,
      details: err.details,
    });
  }

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return sendError(res, {
        statusCode: 400,
        code: 'FILE_TOO_LARGE',
        message: `Ukuran file melebihi batas maksimal ${env.MAX_FILE_SIZE_MB} MB`,
      });
    }
    return sendError(res, {
      statusCode: 400,
      code: 'UPLOAD_ERROR',
      message: err.message,
    });
  }

  if (err instanceof UniqueConstraintError) {
    const details = err.errors.map((e) => ({ field: e.path, message: e.message }));
    return sendError(res, {
      statusCode: 409,
      code: 'DUPLICATE_ENTRY',
      message: 'Data sudah terdaftar (duplikat)',
      details,
    });
  }

  if (err instanceof ValidationError) {
    const details = err.errors.map((e) => ({ field: e.path, message: e.message }));
    return sendError(res, {
      statusCode: 400,
      code: 'DB_VALIDATION_ERROR',
      message: 'Data tidak memenuhi aturan validasi database',
      details,
    });
  }

  if (err instanceof ForeignKeyConstraintError) {
    return sendError(res, {
      statusCode: 409,
      code: 'FOREIGN_KEY_CONFLICT',
      message: 'Relasi data tidak valid atau masih digunakan oleh data lain',
    });
  }

  if (!env.isTest) {
    console.error('[Unhandled Error]', err);
  }

  return sendError(res, {
    statusCode: 500,
    code: 'INTERNAL_SERVER_ERROR',
    message: env.isProduction ? 'Terjadi kesalahan internal server' : err.message || 'Terjadi kesalahan internal server',
  });
};

module.exports = {
  notFoundHandler,
  errorHandler,
};
