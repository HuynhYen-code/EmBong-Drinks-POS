const express = require('express');
const router = express.Router();
const payrollController = require('../controllers/payrollController');
const { requireAdmin, requireStaff } = require('../middleware/auth');

router.get('/my-payslip', requireStaff, payrollController.getMyPayslip);

router.get('/summary', requireAdmin, payrollController.getSummary);
router.get('/payslip/:employeeId', requireAdmin, payrollController.getPayslip);
router.post('/adjustments', requireAdmin, payrollController.addAdjustment);
router.delete('/adjustments/:id', requireAdmin, payrollController.deleteAdjustment);
router.post('/mark-paid', requireAdmin, payrollController.markPaid);
router.delete('/payments/:id', requireAdmin, payrollController.deletePayment);
router.get('/export-excel', requireAdmin, payrollController.exportExcel);

module.exports = router;
