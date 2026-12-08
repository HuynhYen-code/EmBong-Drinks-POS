const express = require('express');
const router = express.Router();
const materialController = require('../controllers/materialController');
const { requireAdmin } = require('../middleware/auth');

router.get('/', requireAdmin, materialController.getAll);
router.post('/', requireAdmin, materialController.create);
router.put('/:id', requireAdmin, materialController.update);
router.delete('/:id', requireAdmin, materialController.delete);

module.exports = router;
