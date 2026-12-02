const review_service = require('../services/review-service.js');

const create_my_review = async (req, res, next) => {
    try {
        const review = await review_service.create_review(
            req.user._id,
            req.body
        );

        res.status(201).json({
            status: 'success',
            data: {
                review,
            },
        });
    } catch (error) {
        next(error);
    }
};

const list_my_reviews = async (req, res, next) => {
    try {
        const reviews = await review_service.list_my_reviews(req.user._id);

        res.status(200).json({
            status: 'success',
            data: {
                reviews,
            },
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    create_my_review,
    list_my_reviews,
};