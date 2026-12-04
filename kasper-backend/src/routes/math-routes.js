const express = require('express');
const math_controller = require('../controllers/math-controller.js');
const { protect } = require('../middlewares/auth-middleware.js');
const { create_rate_limiter } = require('../middlewares/rate-limit-middleware.js');

const router = express.Router();

// The provider quota is shared by all users, so every user gets a small personal budget
const per_minute = create_rate_limiter({
    windowMs: 60 * 1000,
    max: Number(process.env.MATH_RATE_LIMIT_PER_MIN) || 8,
    message: 'You are sending questions too fast.',
});
const per_day = create_rate_limiter({
    windowMs: 24 * 60 * 60 * 1000,
    max: Number(process.env.MATH_DAILY_LIMIT) || 60,
    message: 'You reached the daily limit for the math assistant.',
});

// Images travel as base64 inside the JSON (about 4/3 of their size, up to 3 per request).
// This big parser runs LAST (after auth + rate limits), so only signed-in users can make the server read 10MB.
const math_json_parser = express.json({ limit: '10mb' });

router.use(protect); // private: only signed-in users can spend the quota

router.get('/conversations', math_controller.list_conversations);
router.post('/conversations', math_controller.create_conversation);
router.get('/conversations/:id', math_controller.get_conversation);
router.post('/chat', per_minute, per_day, math_json_parser, math_controller.ask_math);

module.exports = router;