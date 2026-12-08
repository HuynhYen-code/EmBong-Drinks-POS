const express = require('express');
const router = express.Router();
const toppingController = require('../controllers/toppingController');
const { requireAdmin } = require('../middleware/auth');

router.get('/', toppingController.getAll);
router.post('/', requireAdmin, toppingController.create);
router.put('/:id', requireAdmin, toppingController.update);
router.delete('/:id', requireAdmin, toppingController.delete);

module.exports = router;
