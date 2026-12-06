const mongoose = require('mongoose');

const mathMessageSchema = new mongoose.Schema(
    {
        conversation: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'MathConversation',
            required: true,
        },
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        clientMessageId: {
            type: String,
            maxlength: [100, 'Client message id cannot exceed 100 characters'],
        },
        role: {
            type: String,
            enum: ['user', 'assistant'],
            required: true,
        },
        content: {
            type: String,
            required: true,
        },
        images: {
            type: [String],
            default: [],
        },
        imageHashes: {
            type: [String],
            default: [],
            select: false,
        },
        truncated: {
            type: Boolean,
            default: false,
        },
    },
    { timestamps: true }
);

mathMessageSchema.index(
    { conversation: 1, clientMessageId: 1, role: 1 },
    { unique: true, partialFilterExpression: { clientMessageId: { $type: 'string' } } }
);
mathMessageSchema.index({ conversation: 1, createdAt: 1, _id: 1 });

const MathMessage = mongoose.model('MathMessage', mathMessageSchema);
module.exports = { MathMessage };
