const { Notification, Task } = require('../models');
const ApiError = require('../utils/ApiError');

const getNotifications = async (idNik) => {
  const [items, unreadCount] = await Promise.all([
    Notification.findAll({
      where: { id_nik: idNik },
      include: [
        {
          model: Task,
          as: 'task',
          attributes: ['id', 'title', 'status', 'id_prioritas', 'deadline'],
        },
      ],
      order: [['created_at', 'DESC']],
      limit: 50,
    }),
    Notification.count({ where: { id_nik: idNik, is_read: false } }),
  ]);

  return { items, unread_count: unreadCount };
};

const markAsRead = async (idNotification, idNik) => {
  const notif = await Notification.findOne({
    where: { id_notification: idNotification, id_nik: idNik },
  });
  if (!notif) {
    throw ApiError.notFound('Notifikasi tidak ditemukan');
  }
  if (!notif.is_read) {
    await notif.update({ is_read: true });
  }
  const unreadCount = await Notification.count({ where: { id_nik: idNik, is_read: false } });
  return { notification: notif, unread_count: unreadCount };
};

const markAllAsRead = async (idNik) => {
  await Notification.update(
    { is_read: true },
    { where: { id_nik: idNik, is_read: false } }
  );
  return { unread_count: 0 };
};

const createNotification = async ({ id_nik, id_task = null, title, body, type = 'INFO' }, options = {}) => {
  if (!id_nik) return null;
  return Notification.create(
    {
      id_nik,
      id_task,
      title,
      body,
      type,
      is_read: false,
    },
    options.transaction ? { transaction: options.transaction } : undefined
  );
};

module.exports = {
  getNotifications,
  markAsRead,
  markAllAsRead,
  createNotification,
};
