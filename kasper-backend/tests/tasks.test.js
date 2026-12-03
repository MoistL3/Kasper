const request = require('supertest');
const mongoose = require('mongoose');

const app = require('../src/app');
const { Task } = require('../src/models/Task');
const { createUser } = require('./helper');

const randomId = () => String(new mongoose.Types.ObjectId());

const listTasks = (authorization) =>
    request(app).get('/api/tasks').set('Authorization', authorization);

const createTask = (authorization, body) =>
    request(app).post('/api/tasks').set('Authorization', authorization).send(body);

const updateTask = (authorization, id, body) =>
    request(app).patch(`/api/tasks/${id}`).set('Authorization', authorization).send(body);

const deleteTask = (authorization, id) =>
    request(app).delete(`/api/tasks/${id}`).set('Authorization', authorization);

describe('Tasks API', () => {
    // ---------------------------------------------------------------------
    describe('authentication', () => {
        it.each([
            ['GET /api/tasks', () => request(app).get('/api/tasks')],
            ['POST /api/tasks', () => request(app).post('/api/tasks').send({ title: 'x' })],
            [
                'PATCH /api/tasks/:id',
                () => request(app).patch(`/api/tasks/${randomId()}`).send({ completed: true }),
            ],
            ['DELETE /api/tasks/:id', () => request(app).delete(`/api/tasks/${randomId()}`)],
        ])('rejects unauthenticated %s', async (_name, makeRequest) => {
            const res = await makeRequest();
            expect(res.status).toBe(401);
        });
    });

    // ---------------------------------------------------------------------
    describe('POST /api/tasks', () => {
        it('creates a task with defaults (medium priority, no deadline, not completed)', async () => {
            const { user, authorization } = await createUser();

            const res = await createTask(authorization, { title: 'Read chapter 3' });

            expect(res.status).toBe(201);
            expect(res.body.status).toBe('success');
            expect(res.body.data.task).toEqual({
                id: expect.any(String),
                title: 'Read chapter 3',
                deadline: null,
                priority: 'medium',
                completed: false,
                createdAt: expect.any(String),
            });
            expect(await Task.countDocuments({ user: user._id })).toBe(1);
        });

        it('stores the deadline as UTC midnight and returns it as YYYY-MM-DD', async () => {
            const { user, authorization } = await createUser();

            const res = await createTask(authorization, {
                title: 'Submit report',
                deadline: '2026-12-10',
                priority: 'high',
            });

            expect(res.status).toBe(201);
            expect(res.body.data.task.deadline).toBe('2026-12-10');
            expect(res.body.data.task.priority).toBe('high');

            const saved = await Task.findOne({ user: user._id });
            expect(saved.deadline.toISOString()).toBe('2026-12-10T00:00:00.000Z');
        });

        it('accepts a leap day', async () => {
            const { authorization } = await createUser();
            const res = await createTask(authorization, { title: 'Leap', deadline: '2028-02-29' });

            expect(res.status).toBe(201);
            expect(res.body.data.task.deadline).toBe('2028-02-29');
        });

        it.each([
            ['null', null],
            ['an empty string', ''],
        ])('treats %s as "no deadline"', async (_label, deadline) => {
            const { authorization } = await createUser();
            const res = await createTask(authorization, { title: 'No deadline', deadline });

            expect(res.status).toBe(201);
            expect(res.body.data.task.deadline).toBeNull();
        });

        it('trims the title', async () => {
            const { authorization } = await createUser();
            const res = await createTask(authorization, { title: '   Study databases   ' });

            expect(res.status).toBe(201);
            expect(res.body.data.task.title).toBe('Study databases');
        });

        it.each([
            ['missing', undefined],
            ['null', null],
            ['empty', ''],
            ['whitespace only', '   '],
            ['a number', 123],
            ['an array', ['x']],
            ['an operator object (NoSQL injection)', { $ne: null }],
        ])('rejects a title that is %s', async (_label, title) => {
            const { authorization } = await createUser();
            const res = await createTask(authorization, { title });

            expect(res.status).toBe(400);
            expect(res.body.message).toBe('Please provide a title');
        });

        it('accepts a title of exactly 120 characters and rejects 121', async () => {
            const { authorization } = await createUser();

            const ok = await createTask(authorization, { title: 'a'.repeat(120) });
            expect(ok.status).toBe(201);

            const tooLong = await createTask(authorization, { title: 'a'.repeat(121) });
            expect(tooLong.status).toBe(400);
            expect(tooLong.body.message).toBe('Title cannot exceed 120 characters');
        });

        it.each([
            ['an unknown value', 'urgent'],
            ['the wrong case', 'HIGH'],
            ['an empty string', ''],
            ['null', null],
            ['a number', 1],
            ['an operator object', { $ne: '' }],
        ])('rejects a priority that is %s', async (_label, priority) => {
            const { authorization } = await createUser();
            const res = await createTask(authorization, { title: 'x', priority });

            expect(res.status).toBe(400);
            expect(res.body.message).toBe('Priority must be low, medium or high');
        });

        it.each([
            ['another format', '12/10/2026', 'deadline must be a date in YYYY-MM-DD format'],
            ['no zero padding', '2026-2-3', 'deadline must be a date in YYYY-MM-DD format'],
            ['a timestamp', '2026-12-10T10:00:00Z', 'deadline must be a date in YYYY-MM-DD format'],
            ['a number', 20261210, 'deadline must be a date in YYYY-MM-DD format'],
            ['an operator object', { $gt: '' }, 'deadline must be a date in YYYY-MM-DD format'],
            ['a day that does not exist', '2026-02-31', 'deadline is not a valid date'],
            ['Feb 29 in a non-leap year', '2027-02-29', 'deadline is not a valid date'],
            ['month 13', '2026-13-01', 'deadline is not a valid date'],
        ])('rejects a deadline that is %s', async (_label, deadline, message) => {
            const { authorization } = await createUser();
            const res = await createTask(authorization, { title: 'x', deadline });

            expect(res.status).toBe(400);
            expect(res.body.message).toBe(message);
        });

        it('stops at 200 tasks per user', async () => {
            const { user, authorization } = await createUser();
            await Task.insertMany(
                Array.from({ length: 200 }, (_, i) => ({ user: user._id, title: `Task ${i}` }))
            );

            const res = await createTask(authorization, { title: 'One too many' });

            expect(res.status).toBe(400);
            expect(res.body.message).toBe('You can have at most 200 tasks');
            expect(await Task.countDocuments({ user: user._id })).toBe(200);
        });

        it('does not count other users toward the limit', async () => {
            const first = await createUser();
            const second = await createUser();
            await Task.insertMany(
                Array.from({ length: 200 }, (_, i) => ({ user: first.user._id, title: `Task ${i}` }))
            );

            const res = await createTask(second.authorization, { title: 'Mine' });
            expect(res.status).toBe(201);
        });

        it('ignores a "user" field in the body (cannot create tasks for someone else)', async () => {
            const me = await createUser();
            const victim = await createUser();

            const res = await createTask(me.authorization, { title: 'Sneaky', user: String(victim.user._id) });

            expect(res.status).toBe(201);
            expect(await Task.countDocuments({ user: victim.user._id })).toBe(0);
            expect(await Task.countDocuments({ user: me.user._id })).toBe(1);
        });
    });

    // ---------------------------------------------------------------------
    describe('GET /api/tasks', () => {
        it('returns an empty list for a new user', async () => {
            const { authorization } = await createUser();
            const res = await listTasks(authorization);

            expect(res.status).toBe(200);
            expect(res.body.data.tasks).toEqual([]);
        });

        it('lists only my tasks, newest first', async () => {
            const me = await createUser();
            const other = await createUser();
            const now = Date.now();

            await Task.create({ user: me.user._id, title: 'oldest', createdAt: new Date(now - 3000) });
            await Task.create({ user: me.user._id, title: 'newest', createdAt: new Date(now - 1000) });
            await Task.create({ user: me.user._id, title: 'middle', createdAt: new Date(now - 2000) });
            await Task.create({ user: other.user._id, title: 'not mine' });

            const res = await listTasks(me.authorization);

            expect(res.status).toBe(200);
            expect(res.body.data.tasks.map((t) => t.title)).toEqual(['newest', 'middle', 'oldest']);
        });
    });

    // ---------------------------------------------------------------------
    describe('PATCH /api/tasks/:id', () => {
        it('marks a task as completed and back', async () => {
            const { user, authorization } = await createUser();
            const task = await Task.create({ user: user._id, title: 'Toggle me' });

            const done = await updateTask(authorization, task._id, { completed: true });
            expect(done.status).toBe(200);
            expect(done.body.data.task.completed).toBe(true);
            expect((await Task.findById(task._id)).completed).toBe(true);

            const undone = await updateTask(authorization, task._id, { completed: false });
            expect(undone.status).toBe(200);
            expect(undone.body.data.task.completed).toBe(false);
        });

        it('only changes "completed" (mass assignment is ignored)', async () => {
            const me = await createUser();
            const other = await createUser();
            const task = await Task.create({ user: me.user._id, title: 'Original', priority: 'low' });

            const res = await updateTask(me.authorization, task._id, {
                completed: true,
                title: 'Hacked',
                priority: 'high',
                user: String(other.user._id),
            });

            expect(res.status).toBe(200);
            const saved = await Task.findById(task._id);
            expect(saved.title).toBe('Original');
            expect(saved.priority).toBe('low');
            expect(String(saved.user)).toBe(String(me.user._id));
        });

        it('rejects a body without "completed"', async () => {
            const { user, authorization } = await createUser();
            const task = await Task.create({ user: user._id, title: 'x' });

            const res = await updateTask(authorization, task._id, {});

            expect(res.status).toBe(400);
            expect(res.body.message).toBe('Nothing to update');
        });

        it.each([['a string', 'true'], ['a number', 1], ['null', null], ['an object', { $ne: false }]])(
            'rejects "completed" when it is %s',
            async (_label, completed) => {
                const { user, authorization } = await createUser();
                const task = await Task.create({ user: user._id, title: 'x' });

                const res = await updateTask(authorization, task._id, { completed });

                expect(res.status).toBe(400);
                expect(res.body.message).toBe('completed must be a boolean');
            }
        );

        it("returns 404 for someone else's task and leaves it untouched", async () => {
            const me = await createUser();
            const other = await createUser();
            const task = await Task.create({ user: other.user._id, title: 'Private' });

            const res = await updateTask(me.authorization, task._id, { completed: true });

            expect(res.status).toBe(404);
            expect((await Task.findById(task._id)).completed).toBe(false);
        });

        it.each(['not-an-id', '123', 'null'])('returns 404 for the malformed id "%s"', async (id) => {
            const { authorization } = await createUser();
            const res = await updateTask(authorization, id, { completed: true });

            expect(res.status).toBe(404);
            expect(res.body.message).toBe('Task not found');
        });

        it('returns 404 for a well-formed id that does not exist', async () => {
            const { authorization } = await createUser();
            const res = await updateTask(authorization, randomId(), { completed: true });

            expect(res.status).toBe(404);
        });
    });

    // ---------------------------------------------------------------------
    describe('DELETE /api/tasks/:id', () => {
        it('deletes my task (204) and a second delete returns 404', async () => {
            const { user, authorization } = await createUser();
            const task = await Task.create({ user: user._id, title: 'Delete me' });

            const first = await deleteTask(authorization, task._id);
            expect(first.status).toBe(204);
            expect(await Task.countDocuments({ _id: task._id })).toBe(0);

            const second = await deleteTask(authorization, task._id);
            expect(second.status).toBe(404);
        });

        it("returns 404 for someone else's task and keeps it", async () => {
            const me = await createUser();
            const other = await createUser();
            const task = await Task.create({ user: other.user._id, title: 'Private' });

            const res = await deleteTask(me.authorization, task._id);

            expect(res.status).toBe(404);
            expect(await Task.countDocuments({ _id: task._id })).toBe(1);
        });

        it('returns 404 for a malformed id', async () => {
            const { authorization } = await createUser();
            const res = await deleteTask(authorization, 'not-an-id');

            expect(res.status).toBe(404);
        });
    });
});