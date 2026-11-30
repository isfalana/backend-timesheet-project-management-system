const { ZodError } = require('zod');
const ApiError = require('../utils/ApiError');

const validate = (schemas) => (req, _res, next) => {
  try {
    if (schemas.params) {
      req.params = schemas.params.parse(req.params);
    }
    if (schemas.query) {
      req.query = schemas.query.parse(req.query);
    }
    if (schemas.body) {
      req.body = schemas.body.parse(req.body);
    }
    next();
  } catch (err) {
    if (err instanceof ZodError) {
      const details = err.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      }));
      return next(ApiError.badRequest('Validasi input gagal', details, 'VALIDATION_ERROR'));
    }
    next(err);
  }
};

module.exports = validate;
