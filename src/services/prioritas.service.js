const { Prioritas } = require('../models');

const getPrioritasList = async () => {
  return Prioritas.findAll({
    where: { is_active: true },
    order: [['urutan', 'ASC']],
  });
};

module.exports = {
  getPrioritasList,
};
