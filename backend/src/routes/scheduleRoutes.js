const express = require('express');
const router = express.Router();
const scheduleController = require('../controllers/scheduleController');
const { requireAdmin, requireStaff } = require('../middleware/auth');

// Staff routes
router.get('/my-availability', requireStaff, scheduleController.getMyAvailability);
router.put('/my-availability', requireStaff, scheduleController.saveMyAvailability);
router.get('/published', requireStaff, scheduleController.getPublishedSchedule);

// Admin routes
router.get('/week', requireAdmin, scheduleController.getWeekData);
router.post('/auto-generate', requireAdmin, scheduleController.autoGenerate);
router.post('/assign', requireAdmin, scheduleController.assignSingle);
router.put('/assign/:id', requireAdmin, scheduleController.updateAssignment);
router.delete('/assign/:id', requireAdmin, scheduleController.deleteAssignment);
router.post('/publish', requireAdmin, scheduleController.publishWeek);
router.get('/export-excel', requireAdmin, scheduleController.exportWeekExcel);

module.exports = router;
