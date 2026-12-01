const mongoose = require('mongoose');

const recentActivitySchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },

        key: {
            type: String,
            required: true,
            maxlength: 220,
        },

        type: {
            type: String,
            enum: ['page', 'folder', 'file'],
            required: true,
        },

        title: {
            type: String,
            required: true,
            maxlength: 150,
        },

        subtitle: {
            type: String,
            default: '',
            maxlength: 200,
        },

        icon: {
            type: String,
            default: 'file',
            maxlength: 30,
        },

        path: {
            type: String,
            required: true,
            maxlength: 500,
        },

        folderId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Folder',
            default: null,
        },

        fileId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'FolderFile',
            default: null,
        },

        lastOpenedAt: {
            type: Date,
            default: Date.now,
        },
    },
    { timestamps: true }
);

// Prevent duplicate activity records for the same user and item.
recentActivitySchema.index(
    { user: 1, key: 1 },
    { unique: true }
);

// Retrieve the most recently opened items first.
recentActivitySchema.index(
    { user: 1, lastOpenedAt: -1 }
);

const RecentActivity = mongoose.model(
    'RecentActivity',
    recentActivitySchema
);

module.exports = { RecentActivity };