const sendSuccess = (res, { statusCode = 200, message = 'OK', data = null, meta = null } = {}) => {
  const payload = {
    success: true,
    message,
    data,
  };
  if (meta !== null && meta !== undefined) {
    payload.meta = meta;
  }
  return res.status(statusCode).json(payload);
};

const sendError = (res, { statusCode = 500, code = 'INTERNAL_ERROR', message = 'Terjadi kesalahan server', details = null } = {}) => {
  const errorBody = {
    code,
    message,
  };
  if (details !== null && details !== undefined) {
    errorBody.details = details;
  }
  return res.status(statusCode).json({
    success: false,
    error: errorBody,
  });
};

module.exports = {
  sendSuccess,
  sendError,
  successResponse: sendSuccess,
};
