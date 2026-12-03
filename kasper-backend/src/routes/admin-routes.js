
const express = require('express');
const admin_controller = require('../controllers/admin-controller.js');
const { protect, require_admin } = require('../middlewares/auth-middleware.js');
const { audit } = require('../middlewares/audit-middleware.js');

const router = express.Router();

router.use(protect, require_admin); // every admin route: signed in AND allow-listed

router.get('/stats', admin_controller.get_stats);
router.get('/audit-log', admin_controller.get_audit_log);
router.get('/users', admin_controller.list_users);

router.get('/users/:id', audit('view_user'), admin_controller.get_user);
router.patch('/users/:id/status', audit('set_user_status'), admin_controller.set_user_status);
router.get('/users/:id/folders', audit('view_folders'), admin_controller.list_user_folders);
router.get('/users/:id/folders/:folderId/files', audit('view_files'), admin_controller.list_user_files);
router.get('/users/:id/tasks', audit('view_tasks'), admin_controller.list_user_tasks);
router.get('/users/:id/schedule', audit('view_schedule'), admin_controller.get_user_schedule);
router.get('/users/:id/reviews', audit('view_reviews'), admin_controller.list_user_reviews);

module.exports = router;