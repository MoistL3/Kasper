const express = require('express');
const auth_controller = require('../controllers/auth-controller.js');
const { protect } = require('../middlewares/auth-middleware.js');

const router = express.Router();

router.post('/register', auth_controller.register_user);
router.post('/verify-email', auth_controller.verify_email);
router.post('/resend-code', auth_controller.resend_code);
router.post('/login', auth_controller.login_user);
router.get('/me', protect, auth_controller.get_me);
router.patch('/password', protect, auth_controller.change_password);
router.delete('/account', protect, auth_controller.delete_account);

module.exports = router;