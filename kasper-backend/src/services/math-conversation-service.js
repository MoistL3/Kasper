const mongoose = require('mongoose');
const { MathConversation } = require('../models/MathConversation.js');
const { MathMessage } = require('../models/MathMessage.js');
const { NotFoundError } = require('../utils/errors.js');
const storage = require('./storage-service.js');
const { detect_image_type } = require('../utils/image-type.js');
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;

const to_int = (value, fallback, min, max) => {
    const n = Number.parseInt(value, 10);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

const to_public_conversation = (conversation) => ({
    id: String(conversation._id),
    title: conversation.title,
    createdAt: conversation.createdAt,
    updatedAt: conversation.updatedAt,
});

const list_conversations = async (user_id, { page, limit } = {}) => {
    const current_page = to_int(page, 1, 1, 1_000_000);
    const page_size = to_int(limit, DEFAULT_PAGE_SIZE, 1, MAX_PAGE_SIZE);
    const filter = { user: user_id };
    const [conversations, total] = await Promise.all([
        MathConversation.find(filter)
            .sort({ updatedAt: -1, _id: -1 })
            .skip((current_page - 1) * page_size)
            .limit(page_size)
            .lean(),
        MathConversation.countDocuments(filter),
    ]);
    return {
        conversations: conversations.map(to_public_conversation),
        total,
        page: current_page,
        pages: Math.max(1, Math.ceil(total / page_size)),
    };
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
        .sort({ createdAt: 1, _id: 1 });

    const publicMessages = await Promise.all(messages.map(async (message) => {
        const publicImages = await Promise.all((message.images ?? []).map(async (image) => {
            if (typeof image === 'string' && image.startsWith('data:image/')) {
                const match = /^data:image\/(?:jpeg|png|webp);base64,(.+)$/.exec(image);
                if (match) {
                    const buffer = Buffer.from(match[1], 'base64');
                    const mimetype = detect_image_type(buffer);
                    if (mimetype) {
                        const key = await storage.upload_math_image(
                            user_id,
                            String(conversation._id),
                            { buffer, mimetype }
                        );
                        return { legacy: true, key, url: await storage.get_signed_url(key) };
                    }
                }
            }
            return typeof image === 'string' && image.startsWith('data:image/')
                ? { legacy: true, url: image }
                : { key: true, url: await storage.get_signed_url(image) };
        }));

        const migratedKeys = publicImages.filter((item) => item.legacy && item.key).map((item) => item.key);
        if (migratedKeys.length > 0) {
            const existingKeys = (message.images ?? []).filter((item) => !String(item).startsWith('data:image/'));
            message.images = [...existingKeys, ...migratedKeys];
            await message.save();
        }

        return {
            id: String(message._id),
            clientMessageId: message.clientMessageId ?? null,
            role: message.role,
            content: message.content,
            images: publicImages.map((item) => item.url),
            truncated: message.truncated,
            createdAt: message.createdAt,
        };
    }));

    return {
        conversation: to_public_conversation(conversation),
        messages: publicMessages,
    };
};

module.exports = { list_conversations, create_conversation, find_conversation, get_conversation, to_public_conversation };
