const task_service = require('../services/task-service.js');

const list_my_tasks = async (req, res, next) => {
    try {
        const result = await task_service.list_tasks(req.user._id, req.query);
        res.status(200).json({ status: 'success', data: result });
    } catch (error) {
        next(error);
    }
};

const create_my_task = async (req, res, next) => {
    try {
        const task = await task_service.create_task(req.user._id, req.body);
        res.status(201).json({ status: 'success', data: { task } });
    } catch (error) {
        next(error);
    }
};

const update_my_task = async (req, res, next) => {
    try {
        const task = await task_service.update_task(req.user._id, req.params.id, req.body);
        res.status(200).json({ status: 'success', data: { task } });
    } catch (error) {
        next(error);
    }
};

const delete_my_task = async (req, res, next) => {
    try {
        await task_service.delete_task(req.user._id, req.params.id);
        res.status(204).send();
    } catch (error) {
        next(error);
    }
};

module.exports = { list_my_tasks, create_my_task, update_my_task, delete_my_task };