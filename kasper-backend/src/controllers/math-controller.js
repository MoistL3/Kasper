const math_service = require('../services/math-service.js');

const ask_math = async (req, res, next) => {
    try {
        const result = await math_service.ask_math_assistant(req.body);
        res.status(200).json({ status: 'success', data: result });
    } catch (error) {
        next(error);
    }
};

module.exports = { ask_math };