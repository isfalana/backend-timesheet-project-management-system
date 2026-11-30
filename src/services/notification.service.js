const { Notification, Task } = require('../models');

const getNotifications = async (idNik) => {
  return Notification.findAll({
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
  });
};

const markAsRead = async (idNotification, idNik) => {
  const notif = await Notification.findOne({
    where: { id_notification: idNotification, id_nik: idNik },
  });
  if (notif) {
    await notif.update({ is_read: true });
  }
  return notif;
};

const markAllAsRead = async (idNik) => {
  return Notification.update(
    { is_read: true },
    { where: { id_nik: idNik, is_read: false } }
  );
};

const createNotification = async ({ id_nik, id_task = null, title, body, type = 'INFO' }, options = {}) => {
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
