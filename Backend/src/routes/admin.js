const express = require('express');
const router = express.Router();
const { authenticateToken, requireAdmin } = require('../middleware/auth');
const groupManagement = require('../controllers/admin/groupManagement');
const manageGroupController = require('../controllers/admin/manageGroupController');
const groupMessaging = require('../controllers/admin/groupMessaging');
const monthlyCollection = require('../controllers/admin/monthlyCollection');
const userManagement = require('../controllers/admin/userManagement');
const reportsController = require('../controllers/admin/reportsController');
const settingsController = require('../controllers/admin/settingsController');
const deviceController = require('../controllers/admin/deviceController');
const collectionAnalytics = require('../controllers/admin/chitCollectionAnalyticsController');
const dataExportController = require('../controllers/admin/dataExportController');
const { otpRateLimiter, authAttemptRateLimiter } = require('../middleware/rateLimiter');
const {
  validateCreateGroupPayload,
  validatePaymentStatusPayload,
  validateSendOtpPayload,
  validateVerifyOtpPayload,
} = require('../middleware/validators');

// Using the new Manage Group separate controller page
router.post('/groups/createGroup', authenticateToken, requireAdmin, validateCreateGroupPayload, manageGroupController.createGroup);
router.get('/groups/getGroups', authenticateToken, requireAdmin, manageGroupController.getGroups);

// Group Info internals
router.post('/groups/updateGroup', authenticateToken, requireAdmin, groupManagement.updateGroup);
router.post('/groups/renameGroup', authenticateToken, requireAdmin, groupManagement.renameGroup);

router.post('/groups/addMembers', authenticateToken, requireAdmin, groupManagement.addGroupMembers);
router.get('/groups/getMembers', authenticateToken, requireAdmin, groupManagement.getGroupMembers);
router.post('/groups/removeMembers', authenticateToken, requireAdmin, groupManagement.removeGroupMembers);
router.post('/groups/activate', authenticateToken, requireAdmin, groupManagement.activateGroup);
router.post('/groups/delete', authenticateToken, requireAdmin, groupManagement.deleteGroup);
router.post('/groups/saveMonthlyDetails', authenticateToken, requireAdmin, groupManagement.saveGroupMonthlyDetails);
router.post('/groups/saveAuctionWinner', authenticateToken, requireAdmin, groupManagement.saveAuctionWinner);
router.post('/groups/deleteAuctionWinner', authenticateToken, requireAdmin, groupManagement.deleteAuctionWinner);
router.post('/groups/toggleMemberAuctionPrize', authenticateToken, requireAdmin, groupManagement.toggleMemberAuctionPrize);
router.post('/groups/notifyAuctionMembers', authenticateToken, requireAdmin, groupManagement.notifyAuctionMembers);
router.get('/groups/getMonthlySnapshot', authenticateToken, requireAdmin, groupManagement.getGroupMonthSnapshot);
router.get('/groups/getCompletedAuctions', authenticateToken, requireAdmin, groupManagement.getCompletedAuctions);
router.get('/groups/getPendingAuctionWinner', authenticateToken, requireAdmin, groupManagement.getPendingAuctionWinner);
router.get('/auctions/status', authenticateToken, requireAdmin, groupManagement.getActiveAuctionAdminStatus);
router.get('/dashboard-overview', authenticateToken, requireAdmin, groupManagement.getDashboardOverview);
router.get('/notifications', authenticateToken, requireAdmin, groupManagement.getAdminNotifications);
router.post('/notifications/broadcast', authenticateToken, requireAdmin, groupManagement.broadcastAnnouncement);

router.post('/users/addUser', authenticateToken, requireAdmin, userManagement.addUser);
router.get('/users/getAllUsers', authenticateToken, requireAdmin, userManagement.getAllUsers);
router.get('/users/locations', authenticateToken, requireAdmin, userManagement.getUserLocations);
router.post('/users/updateUser', authenticateToken, requireAdmin, userManagement.updateUser);
router.post('/users/deleteUser', authenticateToken, requireAdmin, userManagement.deleteUser);
router.post('/users/updatePassword', authenticateToken, requireAdmin, userManagement.updatePassword);
router.post('/users/resetPassword', authenticateToken, requireAdmin, userManagement.resetPassword);
router.get('/users/:userId/passwordDetails', authenticateToken, requireAdmin, userManagement.getUserPasswordDetails);
router.post('/users/block', authenticateToken, requireAdmin, userManagement.blockUser);
router.post('/users/unblock', authenticateToken, requireAdmin, userManagement.unblockUser);

router.get('/collections/getMemberHistory', authenticateToken, requireAdmin, monthlyCollection.getMemberPaymentHistory);
router.get('/collections/defaulters', authenticateToken, requireAdmin, monthlyCollection.getGlobalDefaulters);

router.get('/reports/groups', authenticateToken, requireAdmin, reportsController.getReportGroups);
router.get('/reports/group-members', authenticateToken, requireAdmin, reportsController.getGroupMemberPayments);
router.post(
  '/reports/payment-status',
  authenticateToken,
  requireAdmin,
  validatePaymentStatusPayload,
  reportsController.updateMemberPaymentStatus,
);
router.get('/reports/member-chit-card', authenticateToken, requireAdmin, reportsController.getMemberChitCard);
router.post(
  '/reports/send-otp',
  authenticateToken,
  requireAdmin,
  otpRateLimiter,
  validateSendOtpPayload,
  reportsController.sendPaymentOTP,
);
router.post(
  '/reports/verify-otp',
  authenticateToken,
  requireAdmin,
  authAttemptRateLimiter,
  validateVerifyOtpPayload,
  reportsController.verifyPaymentOTP,
);

// System Settings (Auction Engine & Platform Configuration)
router.get('/settings/auction', authenticateToken, requireAdmin, settingsController.getAuctionSettings);
router.post('/settings/auction', authenticateToken, requireAdmin, settingsController.saveAuctionSettings);
router.get('/settings/platform', authenticateToken, requireAdmin, settingsController.getPlatformConfig);
router.post('/settings/platform', authenticateToken, requireAdmin, settingsController.savePlatformConfig);

// Single-Device Security & Session Revocation
router.get('/devices/bindings', authenticateToken, requireAdmin, deviceController.getDeviceBindings);
router.post('/devices/revoke', authenticateToken, requireAdmin, deviceController.revokeDeviceBinding);
router.get('/devices/logs', authenticateToken, requireAdmin, deviceController.getDeviceRevocationLogs);

// Monthly & Cumulative Chit Collections Analytics & Revenue Calculator
router.get('/collections/analytics/overview', authenticateToken, requireAdmin, collectionAnalytics.getAnalyticsOverview);
router.get('/collections/analytics/cumulative-monthly', authenticateToken, requireAdmin, collectionAnalytics.getCumulativeMonthlyCollections);
router.get('/collections/analytics/group-monthly', authenticateToken, requireAdmin, collectionAnalytics.getGroupMonthlyCollections);
router.get('/collections/analytics/groups-list', authenticateToken, requireAdmin, collectionAnalytics.getChitGroupsList);
router.post('/collections/analytics/calculate', authenticateToken, requireAdmin, collectionAnalytics.calculateChitCollection);

// Corporate Data Export & Complete Single-Group Audit Extraction
router.get('/export/group-complete', authenticateToken, requireAdmin, dataExportController.getCompleteGroupExport);

module.exports = router;