const asyncHandler = require('../utils/asyncHandler');
const { successResponse } = require('../utils/response');
const prioritasService = require('../services/prioritas.service');

const getPrioritasList = asyncHandler(async (req, res) => {
  const data = await prioritasService.getPrioritasList();
  return successResponse(res, {
    message: 'Daftar prioritas berhasil diambil',
    data,
  });
});

module.exports = {
  getPrioritasList,
};
