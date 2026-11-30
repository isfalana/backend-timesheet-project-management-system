const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const unitService = require('../services/unit.service');

const listUnits = asyncHandler(async (req, res) => {
  const { items, meta } = await unitService.listUnits(req.query, req.user);
  return sendSuccess(res, { data: items, meta });
});

const getUnitById = asyncHandler(async (req, res) => {
  const unit = await unitService.getUnitById(req.params.id, req.user);
  return sendSuccess(res, { data: unit });
});

const createUnit = asyncHandler(async (req, res) => {
  const unit = await unitService.createUnit(req.body, req.user.id_nik, req.ip);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Unit kerja berhasil dibuat',
    data: unit,
  });
});

const updateUnit = asyncHandler(async (req, res) => {
  const unit = await unitService.updateUnit(req.params.id, req.body, req.user.id_nik, req.ip);
  return sendSuccess(res, {
    message: 'Unit kerja berhasil diperbarui',
    data: unit,
  });
});

const assignHead = asyncHandler(async (req, res) => {
  const unit = await unitService.assignUnitHead(req.params.id, req.body.nik_karyawan, req.user.id_nik, req.ip);
  return sendSuccess(res, {
    message: 'Kepala unit berhasil ditetapkan',
    data: unit,
  });
});

const assignMembers = asyncHandler(async (req, res) => {
  const unit = await unitService.assignMembers(req.params.id, req.body.user_ids, req.user.id_nik, req.ip);
  return sendSuccess(res, {
    message: 'Anggota unit berhasil diperbarui',
    data: unit,
  });
});

module.exports = {
  listUnits,
  getUnitById,
  createUnit,
  updateUnit,
  assignHead,
  assignMembers,
};
