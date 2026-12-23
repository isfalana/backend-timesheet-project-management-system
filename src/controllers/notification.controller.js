const asyncHandler = require('../utils/asyncHandler');
const { successResponse } = require('../utils/response');
const notificationService = require('../services/notification.service');

const getNotifications = asyncHandler(async (req, res) => {
  const { items, unread_count } = await notificationService.getNotifications(req.user.id_nik);
  return successResponse(res, {
    message: 'Daftar notifikasi berhasil diambil',
    data: items,
    meta: { unread_count },
  });
});

const markAsRead = asyncHandler(async (req, res) => {
  const { notification, unread_count } = await notificationService.markAsRead(req.params.id, req.user.id_nik);
  return successResponse(res, {
    message: 'Notifikasi ditandai telah dibaca',
    data: notification,
    meta: { unread_count },
  });
});

const markAllAsRead = asyncHandler(async (req, res) => {
  const { unread_count } = await notificationService.markAllAsRead(req.user.id_nik);
  return successResponse(res, {
    message: 'Semua notifikasi ditandai telah dibaca',
    data: { unread_count },
    meta: { unread_count },
  });
});

module.exports = {
  getNotifications,
  markAsRead,
  markAllAsRead,
};
