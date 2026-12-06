const express = require('express');
const auth_controller = require('../controllers/auth-controller.js');
const { protect } = require('../middlewares/auth-middleware.js');
const { create_rate_limiter } = require('../middlewares/rate-limit-middleware.js');

const router = express.Router();

const auth_key = (req) => {
    const email = typeof req.body?.email === 'string'
        ? req.body.email.trim().toLowerCase()
        : 'no-email';
    return `${req.ip}:${email}`;
};

const register_limit = create_rate_limiter({
    windowMs: 15 * 60 * 1000,
    max: Number(process.env.AUTH_REGISTER_LIMIT) || 5,
    message: 'Too many registration attempts.',
    keyGenerator: auth_key,
});
const login_limit = create_rate_limiter({
    windowMs: 15 * 60 * 1000,
    max: Number(process.env.AUTH_LOGIN_LIMIT) || 10,
    message: 'Too many login attempts.',
    keyGenerator: auth_key,
});
const verify_limit = create_rate_limiter({
    windowMs: 15 * 60 * 1000,
    max: Number(process.env.AUTH_VERIFY_LIMIT) || 20,
    message: 'Too many verification attempts.',
    keyGenerator: auth_key,
});
const resend_limit = create_rate_limiter({
    windowMs: 60 * 60 * 1000,
    max: Number(process.env.AUTH_RESEND_LIMIT) || 3,
    message: 'Too many verification email requests.',
    keyGenerator: auth_key,
});
const me_limit = create_rate_limiter({
    windowMs: 60 * 1000,
    max: Number(process.env.AUTH_ME_LIMIT) || 60,
    message: 'Too many session requests.',
});
const password_limit = create_rate_limiter({
    windowMs: 15 * 60 * 1000,
    max: Number(process.env.AUTH_PASSWORD_LIMIT) || 5,
    message: 'Too many password change attempts.',
});
const delete_limit = create_rate_limiter({
    windowMs: 60 * 60 * 1000,
    max: Number(process.env.AUTH_DELETE_LIMIT) || 3,
    message: 'Too many account deletion attempts.',
});

const in_test_environment = (limiter) => (req, res, next) =>
    process.env.NODE_ENV === 'test' ? next() : limiter(req, res, next);

router.post('/register', in_test_environment(register_limit), auth_controller.register_user);
router.post('/verify-email', in_test_environment(verify_limit), auth_controller.verify_email);
router.post('/resend-code', in_test_environment(resend_limit), auth_controller.resend_code);
router.post('/login', in_test_environment(login_limit), auth_controller.login_user);
router.get('/me', protect, me_limit, auth_controller.get_me);
router.patch('/password', protect, password_limit, auth_controller.change_password);
router.delete('/account', protect, delete_limit, auth_controller.delete_account);


module.exports = router;