const mongoose = require('mongoose');

const mathConversationSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        title: {
            type: String,
            trim: true,
            maxlength: [100, 'Conversation title cannot exceed 100 characters'],
            default: 'New conversation',
        },
    },
    { timestamps: true }
);

mathConversationSchema.index({ user: 1, updatedAt: -1 });

const MathConversation = mongoose.model('MathConversation', mathConversationSchema);
module.exports = { MathConversation };
