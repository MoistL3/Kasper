const mongoose = require('mongoose');

const folderSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        name: {
            type: String,
            trim: true,
            required: [true, 'Folder name is required'],
            maxlength: [60, 'Folder name cannot exceed 60 characters'],
        },
    },
    { timestamps: true }
);

// One name per user, case-insensitive ("Math" and "math" collide)
folderSchema.index(
    { user: 1, name: 1 },
    { unique: true, collation: { locale: 'en', strength: 2 } }
);

const Folder = mongoose.model('Folder', folderSchema);
module.exports = { Folder };