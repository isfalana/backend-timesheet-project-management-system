const { ActivityLog } = require('../models');

const recordActivity = async ({
  userId = null,
  action,
  entityType,
  entityId = null,
  metadata = null,
  ipAddress = null,
  transaction = null,
}) => {
  return ActivityLog.create(
    {
      user_id: userId,
      action,
      entity_type: entityType,
      entity_id: entityId,
      metadata,
      ip_address: ipAddress,
    },
    transaction ? { transaction } : undefined
  );
};

module.exports = {
  recordActivity,
};
