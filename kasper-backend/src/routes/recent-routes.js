const express = require('express');
const recent_controller = require('../controllers/recent-controller.js');
const { protect } = require('../middlewares/auth-middleware.js');

const router = express.Router();

router.use(protect);

router.get('/', recent_controller.get_my_recent_activities);
router.post('/', recent_controller.record_my_activity);

module.exports = router;