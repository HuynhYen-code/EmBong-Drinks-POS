const express = require('express');
const router = express.Router();
const attendanceController = require('../controllers/attendanceController');
const { requireAdmin, requireStaff } = require('../middleware/auth');

// Staff routes
router.get('/my-today', requireStaff, attendanceController.getMyToday);
router.post('/check-in', requireStaff, attendanceController.checkIn);
router.post('/:id/expenses', requireStaff, attendanceController.addShiftExpense);
router.get('/:id/expenses', requireStaff, attendanceController.getShiftExpenses);
router.post('/:id/restocks', requireStaff, attendanceController.addShiftRestock);
router.delete('/:id/restocks/:restockId', requireStaff, attendanceController.deleteShiftRestock);
router.post('/:id/check-out', requireStaff, attendanceController.checkOut);

// Admin routes
router.get('/', requireAdmin, attendanceController.getAdminList);
router.post('/manual', requireAdmin, attendanceController.adminManualCreate);
router.post('/:id/award-kpi', requireAdmin, attendanceController.adminAwardKpi);
router.put('/:id', requireAdmin, attendanceController.adminUpdate);
router.delete('/:id', requireAdmin, attendanceController.adminDelete);

module.exports = router;
