const express = require('express');
const schedule_controller = require('../controllers/schedule-controller.js');
const { protect } = require('../middlewares/auth-middleware.js');
const { schedule_upload } = require('../middlewares/upload-middleware.js');

const router = express.Router();

router.use(protect); // every schedule route is private

router.get('/me', schedule_controller.get_my_schedule);
router.patch('/me', schedule_controller.update_my_schedule);
router.put('/me/image', schedule_upload, schedule_controller.set_my_schedule_image);
router.delete('/me/image', schedule_controller.remove_my_schedule_image);

module.exports = router;