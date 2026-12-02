const { Review } = require('../models/Review.js');
const { BadRequestError } = require('../utils/errors.js');

const CATEGORIES = ['general', 'bug', 'suggestion'];
const MAX_REVIEWS = 10;

const to_public_review = (review) => ({
    id: review._id,
    rating: review.rating,
    category: review.category,
    title: review.title,
    message: review.message,
    page: review.page,
    status: review.status,
    createdAt: review.createdAt,
});

const create_review = async (user_id, payload = {}) => {
    const { rating, category = 'general', title = '', message, page = '' } = payload;

    // Validate rating
    if (
        typeof rating !== 'number' ||
        !Number.isInteger(rating) ||
        rating < 1 ||
        rating > 5
    ) {
        throw new BadRequestError('Rating must be an integer between 1 and 5');
    }

    // Validate category
    if (!CATEGORIES.includes(category)) {
        throw new BadRequestError('Invalid feedback category');
    }

    // Validate title
    if (typeof title !== 'string' || title.trim().length > 100) {
        throw new BadRequestError('Title cannot exceed 100 characters');
    }

    // Validate message
    if (typeof message !== 'string' || !message.trim()) {
        throw new BadRequestError('Please provide your feedback');
    }

    if (message.trim().length > 2000) {
        throw new BadRequestError('Message cannot exceed 2000 characters');
    }

    // Validate page
    if (typeof page !== 'string' || page.length > 300) {
        throw new BadRequestError('Invalid page path');
    }

    const review = await Review.create({
        user: user_id,
        rating,
        category,
        title: title.trim(),
        message: message.trim(),
        page: page.trim(),
    });

    return to_public_review(review);
};

const list_my_reviews = async (user_id) => {
    const reviews = await Review.find({ user: user_id })
        .sort({ createdAt: -1 })
        .limit(MAX_REVIEWS)
        .lean();

    return reviews.map(to_public_review);
};

module.exports = {
    create_review,
    list_my_reviews,
};