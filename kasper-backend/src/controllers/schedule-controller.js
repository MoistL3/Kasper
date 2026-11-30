const schedule_service = require('../services/schedule-service.js');

const get_my_schedule = async (req, res, next) => {
    try {
        const schedule = await schedule_service.get_my_schedule(req.user._id);
        res.status(200).json({ status: 'success', data: { schedule } });
    } catch (error) {
        next(error);
    }
};

const update_my_schedule = async (req, res, next) => {
    try {
        const schedule = await schedule_service.update_notes(req.user._id, req.body);
        res.status(200).json({ status: 'success', data: { schedule } });
    } catch (error) {
        next(error);
    }
};

const set_my_schedule_image = async (req, res, next) => {
    try {
        const schedule = await schedule_service.set_image(req.user._id, req.file);
        res.status(200).json({ status: 'success', data: { schedule } });
    } catch (error) {
        next(error);
    }
};

const remove_my_schedule_image = async (req, res, next) => {
    try {
        const schedule = await schedule_service.remove_image(req.user._id);
        res.status(200).json({ status: 'success', data: { schedule } });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    get_my_schedule,
    update_my_schedule,
    set_my_schedule_image,
    remove_my_schedule_image,
};