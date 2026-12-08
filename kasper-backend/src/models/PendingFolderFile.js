const mongoose = require('mongoose');

const pendingFolderFileSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        folder: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Folder',
            required: true,
        },
        name: { type: String, required: true },
        key: { type: String, required: true, unique: true },
        contentType: { type: String, required: true },
        size: { type: Number, required: true },
        expiresAt: { type: Date, required: true },
    },
    { timestamps: true }
);

pendingFolderFileSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const PendingFolderFile = mongoose.model('PendingFolderFile', pendingFolderFileSchema);
module.exports = { PendingFolderFile };
