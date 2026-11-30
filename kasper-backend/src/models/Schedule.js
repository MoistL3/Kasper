const mongoose = require('mongoose');

const imageSchema = new mongoose.Schema(
    {
        key: { type: String, required: true },
        contentType: { type: String, required: true },
        updatedAt: { type: Date, default: Date.now },
    },
    { _id: false }
);

const scheduleSchema = new mongoose.Schema(
    {
        // unique = one schedule per user (1:1), same pattern as Profile
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
            unique: true,
        },
        notes: {
            type: String,
            trim: true,
            maxlength: [2000, 'Notes cannot exceed 2000 characters'],
            default: '',
        },
        // Only the S3 key is stored; the signed URL is generated on read
        image: { type: imageSchema, default: null },
    },
    { timestamps: true }
);

const Schedule = mongoose.model('Schedule', scheduleSchema);
module.exports = { Schedule };