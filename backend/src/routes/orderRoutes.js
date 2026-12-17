const express = require('express');
const router = express.Router();
const orderController = require('../controllers/orderController');
const { requireAdmin, requireStaffOrAdmin } = require('../middleware/auth');

// Nghiệp vụ: Hóa đơn đã thanh toán là bất biến (chỉ thêm mới & xem/xuất thống kê, tuyệt đối KHÔNG xóa/sửa)
router.post('/checkout', requireStaffOrAdmin, orderController.create);
router.get('/pos-shift-orders', requireStaffOrAdmin, orderController.getPosShiftOrders);
router.get('/stats', requireAdmin, orderController.getStats);
router.get('/history', requireAdmin, orderController.getDailyHistory);
router.get('/export-monthly', requireAdmin, orderController.exportMonthlyExcel);

module.exports = router;
