const express = require('express');
const router = express.Router();
const prepController = require('../controllers/prepController');
const { requireAdmin } = require('../middleware/auth');

router.get('/', requireAdmin, prepController.getAll);
router.post('/', requireAdmin, prepController.create);
router.put('/:id', requireAdmin, prepController.update);
router.delete('/:id', requireAdmin, prepController.delete);

module.exports = router;
