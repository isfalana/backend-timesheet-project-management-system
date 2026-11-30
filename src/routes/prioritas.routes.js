const express = require('express');
const { authenticate } = require('../middleware/auth');
const prioritasController = require('../controllers/prioritas.controller');

const router = express.Router();

router.use(authenticate);

router.get('/', prioritasController.getPrioritasList);

module.exports = router;
