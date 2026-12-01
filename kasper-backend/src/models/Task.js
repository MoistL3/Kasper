const mongoose = require('mongoose');

const taskSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        title: {
            type: String,
            trim: true,
            required: [true, 'Title is required'],
            maxlength: [120, 'Title cannot exceed 120 characters'],
        },
        deadline: { type: Date, default: null },
        priority: {
            type: String,
            enum: {
                values: ['low', 'medium', 'high'],
                message: 'Priority must be low, medium or high',
            },
            default: 'medium',
        },
        completed: { type: Boolean, default: false },
    },
    { timestamps: true }
);

taskSchema.index({ user: 1, createdAt: -1 });

const Task = mongoose.model('Task', taskSchema);
module.exports = { Task };