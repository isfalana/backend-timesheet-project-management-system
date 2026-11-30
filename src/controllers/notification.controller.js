const asyncHandler = require('../utils/asyncHandler');
const { successResponse } = require('../utils/response');
const notificationService = require('../services/notification.service');

const getNotifications = asyncHandler(async (req, res) => {
  const data = await notificationService.getNotifications(req.user.id_nik);
  return successResponse(res, {
    message: 'Daftar notifikasi berhasil diambil',
    data,
  });
});

const markAsRead = asyncHandler(async (req, res) => {
  const data = await notificationService.markAsRead(req.params.id, req.user.id_nik);
  return successResponse(res, {
    message: 'Notifikasi ditandai telah dibaca',
    data,
  });
});

const markAllAsRead = asyncHandler(async (req, res) => {
  await notificationService.markAllAsRead(req.user.id_nik);
  return successResponse(res, {
    message: 'Semua notifikasi ditandai telah dibaca',
  });
});

module.exports = {
  getNotifications,
  markAsRead,
  markAllAsRead,
};
