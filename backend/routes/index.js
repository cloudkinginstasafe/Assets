const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');

// Controllers
const auth = require('../controllers/authController');
const assets = require('../controllers/assetController');
const assignments = require('../controllers/assignmentController');
const repairs = require('../controllers/repairController');
const master = require('../controllers/masterController');
const reports = require('../controllers/reportController');

const ADMIN = ['super_admin', 'it_admin'];
const MANAGE = ['super_admin', 'it_admin', 'asset_manager'];
const ALL = ['super_admin', 'it_admin', 'asset_manager', 'employee', 'auditor'];

// ========== AUTH ==========
router.post('/auth/login', auth.login);
router.get('/auth/me', authenticate, auth.getMe);
router.put('/auth/change-password', authenticate, auth.changePassword);

// ========== DASHBOARD ==========
router.get('/dashboard', authenticate, assets.getDashboardStats);

// ========== ASSETS ==========
router.get('/assets', authenticate, assets.getAssets);
router.get('/assets/:id', authenticate, assets.getAsset);
router.post('/assets', authenticate, authorize(...MANAGE), assets.createAsset);
router.put('/assets/:id', authenticate, authorize(...MANAGE), assets.updateAsset);
router.delete('/assets/:id', authenticate, authorize(...ADMIN), assets.deleteAsset);

// ========== ASSIGNMENTS ==========
router.get('/assignments', authenticate, assignments.getAssignments);
router.post('/assignments', authenticate, authorize(...MANAGE), assignments.assignAsset);
router.post('/assignments/return', authenticate, authorize(...MANAGE), assignments.returnAsset);
router.post('/assignments/reassign', authenticate, authorize(...MANAGE), assignments.reassignAsset);

// ========== REPAIRS ==========
router.get('/repairs', authenticate, repairs.getRepairs);
router.post('/repairs', authenticate, authorize(...MANAGE), repairs.createRepair);
router.put('/repairs/:id', authenticate, authorize(...MANAGE), repairs.updateRepair);

// ========== DEPARTMENTS ==========
router.get('/departments', authenticate, master.getDepartments);
router.post('/departments', authenticate, authorize(...ADMIN), master.createDepartment);
router.put('/departments/:id', authenticate, authorize(...ADMIN), master.updateDepartment);
router.delete('/departments/:id', authenticate, authorize('super_admin'), master.deleteDepartment);

// ========== LOCATIONS ==========
router.get('/locations', authenticate, master.getLocations);
router.post('/locations', authenticate, authorize(...ADMIN), master.createLocation);
router.put('/locations/:id', authenticate, authorize(...ADMIN), master.updateLocation);

// ========== CATEGORIES ==========
router.get('/categories', authenticate, master.getCategories);
router.post('/categories', authenticate, authorize(...ADMIN), master.createCategory);
router.put('/categories/:id', authenticate, authorize(...ADMIN), master.updateCategory);

// ========== VENDORS ==========
router.get('/vendors', authenticate, master.getVendors);
router.get('/vendors/:id', authenticate, master.getVendor);
router.post('/vendors', authenticate, authorize(...ADMIN), master.createVendor);
router.put('/vendors/:id', authenticate, authorize(...ADMIN), master.updateVendor);
router.delete('/vendors/:id', authenticate, authorize('super_admin'), master.deleteVendor);

// ========== DEVICE USERS ==========
router.get('/device-users', authenticate, master.getDeviceUsers);
router.get('/device-users/:id', authenticate, master.getDeviceUser);
router.post('/device-users', authenticate, authorize(...ADMIN), master.createDeviceUser);
router.put('/device-users/:id', authenticate, authorize(...ADMIN), master.updateDeviceUser);

// ========== MOVEMENTS ==========
router.get('/movements', authenticate, master.getMovements);
router.post('/movements', authenticate, authorize(...MANAGE), master.createMovement);

// ========== WARRANTY ==========
router.get('/warranty-alerts', authenticate, master.getWarrantyAlerts);

// ========== AUDIT LOGS ==========
router.get('/audit-logs', authenticate, authorize('super_admin', 'it_admin', 'auditor'), master.getAuditLogs);

// ========== NOTIFICATIONS ==========
router.get('/notifications', authenticate, master.getNotifications);
router.put('/notifications/:id/read', authenticate, master.markNotificationRead);

// ========== SYSTEM USERS ==========
router.get('/system-users', authenticate, authorize('super_admin'), master.getSystemUsers);
router.post('/system-users', authenticate, authorize('super_admin'), master.createSystemUser);
router.put('/system-users/:id', authenticate, authorize('super_admin'), master.updateSystemUser);

// ========== REPORTS ==========
router.get('/reports/asset-summary', authenticate, reports.assetSummaryReport);
router.get('/reports/assignments', authenticate, reports.assignmentReport);
router.get('/reports/repairs', authenticate, reports.repairReport);
router.get('/reports/warranty', authenticate, reports.warrantyReport);
router.get('/reports/rental-renewal', authenticate, reports.rentalRenewalReport);
router.get('/reports/vendors', authenticate, reports.vendorReport);

module.exports = router;
