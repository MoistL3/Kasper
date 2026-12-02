const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },

        rating: {
            type: Number,
            required: true,
            min: 1,
            max: 5,
            validate: {
                validator: Number.isInteger,
                message: 'Rating must be an integer',
            },
        },

        category: {
            type: String,
            enum: ['general', 'bug', 'suggestion'],
            default: 'general',
            required: true,
        },

        title: {
            type: String,
            trim: true,
            maxlength: 100,
            default: '',
        },

        message: {
            type: String,
            trim: true,
            required: true,
            maxlength: 2000,
        },

        page: {
            type: String,
            trim: true,
            maxlength: 300,
            default: '',
        },

        status: {
            type: String,
            enum: ['new', 'in_review', 'resolved'],
            default: 'new',
        },
    },
    { timestamps: true }
);

reviewSchema.index({ createdAt: -1 });
reviewSchema.index({ user: 1, createdAt: -1 });

const Review = mongoose.model('Review', reviewSchema);

module.exports = { Review };