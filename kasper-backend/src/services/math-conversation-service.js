const mongoose = require('mongoose');
const { MathConversation } = require('../models/MathConversation.js');
const { MathMessage } = require('../models/MathMessage.js');
const { NotFoundError } = require('../utils/errors.js');

const to_public_conversation = (conversation) => ({
    id: String(conversation._id),
    title: conversation.title,
    createdAt: conversation.createdAt,
    updatedAt: conversation.updatedAt,
});

const list_conversations = async (user_id) => {
    const conversations = await MathConversation.find({ user: user_id })
        .sort({ updatedAt: -1, _id: -1 })
        .lean();
    return conversations.map(to_public_conversation);
};

const create_conversation = async (user_id) => {
    const conversation = await MathConversation.create({ user: user_id });
    return to_public_conversation(conversation);
};

const find_conversation = async (user_id, conversation_id) => {
    if (!mongoose.isValidObjectId(conversation_id)) {
        throw new NotFoundError('Conversation not found');
    }

    const conversation = await MathConversation.findOne({
        _id: conversation_id,
        user: user_id,
    });
    if (!conversation) throw new NotFoundError('Conversation not found');
    return conversation;
};

const get_conversation = async (user_id, conversation_id) => {
    const conversation = await find_conversation(user_id, conversation_id);
    const messages = await MathMessage.find({
        conversation: conversation._id,
        user: user_id,
    })
        .sort({ createdAt: 1, _id: 1 })
        .lean();

    return {
        conversation: to_public_conversation(conversation),
        messages: messages.map((message) => ({
            id: String(message._id),
            clientMessageId: message.clientMessageId ?? null,
            role: message.role,
            content: message.content,
            images: message.images,
            truncated: message.truncated,
            createdAt: message.createdAt,
        })),
    };
};

module.exports = { list_conversations, create_conversation, find_conversation, get_conversation, to_public_conversation };
