const express = require('express');
const router = express.Router();
const menuItemController = require('../controllers/menuItemController');
const { requireAdmin } = require('../middleware/auth');

router.get('/', menuItemController.getAll);
router.post('/', requireAdmin, menuItemController.create);
router.post('/migrate-categories', requireAdmin, menuItemController.migrateCategories);
router.put('/:id', requireAdmin, menuItemController.update);
router.delete('/size/:id', requireAdmin, menuItemController.deleteSize);
router.delete('/item/:id', requireAdmin, menuItemController.deleteItem);

module.exports = router;
