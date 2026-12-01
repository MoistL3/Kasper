const mongoose = require('mongoose');
const { Task } = require('../models/Task.js');
const { BadRequestError, NotFoundError } = require('../utils/errors.js');

const PRIORITIES = ['low', 'medium', 'high'];
const MAX_TITLE_LENGTH = 120;
const MAX_TASKS_PER_USER = 200;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// "YYYY-MM-DD" -> Date at UTC midnight. Empty means "no deadline".
const parse_deadline = (value) => {
    if (value === undefined || value === null || value === '') return null;
    if (typeof value !== 'string' || !DATE_RE.test(value)) {
        throw new BadRequestError('deadline must be a date in YYYY-MM-DD format');
    }
    const date = new Date(`${value}T00:00:00.000Z`);
    // The round-trip check rejects impossible dates such as 2026-02-31
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
        throw new BadRequestError('deadline is not a valid date');
    }
    return date;
};

const to_public_task = (task) => ({
    id: task._id,
    title: task.title,
    deadline: task.deadline ? task.deadline.toISOString().slice(0, 10) : null,
    priority: task.priority,
    completed: task.completed,
    createdAt: task.createdAt,
});

const assert_valid_id = (task_id) => {
    if (!mongoose.isValidObjectId(task_id)) {
        throw new NotFoundError('Task not found');
    }
};

const list_tasks = async (user_id) => {
    const tasks = await Task.find({ user: user_id }).sort({ createdAt: -1 });
    return tasks.map(to_public_task);
};

const create_task = async (user_id, { title, deadline, priority } = {}) => {
    if (typeof title !== 'string' || title.trim() === '') {
        throw new BadRequestError('Please provide a title');
    }
    if (title.trim().length > MAX_TITLE_LENGTH) {
        throw new BadRequestError(`Title cannot exceed ${MAX_TITLE_LENGTH} characters`);
    }
    if (priority !== undefined && !PRIORITIES.includes(priority)) {
        throw new BadRequestError('Priority must be low, medium or high');
    }
    const parsed_deadline = parse_deadline(deadline);

    if ((await Task.countDocuments({ user: user_id })) >= MAX_TASKS_PER_USER) {
        throw new BadRequestError(`You can have at most ${MAX_TASKS_PER_USER} tasks`);
    }

    const task = await Task.create({
        user: user_id,
        title,
        deadline: parsed_deadline,
        priority: priority ?? 'medium',
    });
    return to_public_task(task);
};

const update_task = async (user_id, task_id, { completed } = {}) => {
    assert_valid_id(task_id);
    if (completed === undefined) {
        throw new BadRequestError('Nothing to update');
    }
    if (typeof completed !== 'boolean') {
        throw new BadRequestError('completed must be a boolean');
    }

    // Filtering by user too: you can never touch someone else's task
    const task = await Task.findOneAndUpdate(
        { _id: task_id, user: user_id },
        { completed },
        { new: true }
    );
    if (!task) throw new NotFoundError('Task not found');
    return to_public_task(task);
};

const delete_task = async (user_id, task_id) => {
    assert_valid_id(task_id);
    const task = await Task.findOneAndDelete({ _id: task_id, user: user_id });
    if (!task) throw new NotFoundError('Task not found');
};

module.exports = { list_tasks, create_task, update_task, delete_task };