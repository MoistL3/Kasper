const math_service = require('../services/math-service.js');
const math_conversation_service = require('../services/math-conversation-service.js');

const ask_math = async (req, res, next) => {
    try {
        const result = await math_service.ask_math_assistant(req.user._id, req.body);
        res.status(200).json({ status: 'success', data: result });
    } catch (error) {
        next(error);
    }
};

const list_conversations = async (req, res, next) => {
    try {
        const conversations = await math_conversation_service.list_conversations(req.user._id);
        res.status(200).json({ status: 'success', data: { conversations } });
    } catch (error) {
        next(error);
    }
};

const create_conversation = async (req, res, next) => {
    try {
        const conversation = await math_conversation_service.create_conversation(req.user._id);
        res.status(201).json({ status: 'success', data: { conversation } });
    } catch (error) {
        next(error);
    }
};

const get_conversation = async (req, res, next) => {
    try {
        const result = await math_conversation_service.get_conversation(req.user._id, req.params.id);
        res.status(200).json({ status: 'success', data: result });
    } catch (error) {
        next(error);
    }
};

module.exports = { ask_math, list_conversations, create_conversation, get_conversation };