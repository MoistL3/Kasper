const mongoose = require('mongoose');

const folderFileSchema = new mongoose.Schema(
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
        name: { type: String, required: true }, // original file name shown to the user
        key: { type: String, required: true }, // S3 key; the signed URL is generated on read
        contentType: { type: String, required: true },
        size: { type: Number, required: true },
    },
    { timestamps: true }
);

folderFileSchema.index({ folder: 1, createdAt: -1 });
folderFileSchema.index({ key: 1 }, { unique: true });

const FolderFile = mongoose.model('FolderFile', folderFileSchema);
module.exports = { FolderFile };