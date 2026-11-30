const { sequelize } = require('../models');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');

const checkHealth = asyncHandler(async (_req, res) => {
  await sequelize.authenticate();
  return sendSuccess(res, {
    message: 'Service sehat dan terhubung ke database',
    data: {
      status: 'UP',
      database: 'CONNECTED',
      timestamp: new Date().toISOString(),
    },
  });
});

module.exports = {
  checkHealth,
};
