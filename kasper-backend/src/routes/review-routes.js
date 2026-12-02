const express = require('express');
const review_controller = require('../controllers/review-controller.js');
const { protect } = require('../middlewares/auth-middleware.js');

const router = express.Router();

router.use(protect);

router.get('/', review_controller.list_my_reviews);
router.post('/', review_controller.create_my_review);

module.exports = router;