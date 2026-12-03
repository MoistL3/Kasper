const request = require('supertest');
const mongoose = require('mongoose');

jest.mock('../src/services/storage-service.js');

const app = require('../src/app');
const storage = require('../src/services/storage-service');
const { sync_admin_roles } = require('../src/services/admin-service');
const { User } = require('../src/models/User');
const { Folder } = require('../src/models/Folder');
const { FolderFile } = require('../src/models/FolderFile');
const { Task } = require('../src/models/Task');
const { Schedule } = require('../src/models/Schedule');
const { AdminAuditLog } = require('../src/models/AdminAuditLog');
const { createUser } = require('./helper');

const ADMIN_EMAIL = 'boss@kasper.dev';
const randomId = () => String(new mongoose.Types.ObjectId());
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const createAdmin = (overrides = {}) => createUser({ email: ADMIN_EMAIL, role: 'admin', ...overrides });
const get = (authorization, url) => request(app).get(url).set('Authorization', authorization);

describe('Admin API', () => {
    beforeAll(() => {
        process.env.ADMIN_EMAILS = ` ${ADMIN_EMAIL}, Second@Kasper.dev `; // spaces + case on purpose
    });
    afterAll(() => {
        delete process.env.ADMIN_EMAILS;
    });
    beforeEach(() => {
        jest.clearAllMocks();
        storage.get_signed_url.mockImplementation(async (key) => `https://storage.test/${key}`);
        storage.get_file_url.mockImplementation(async (key) => `https://storage.test/${key}`);
    });

    describe('access control', () => {
        it.each([
            ['/api/admin/stats'],
            ['/api/admin/users'],
            ['/api/admin/audit-log'],
            [`/api/admin/users/${randomId()}`],
            [`/api/admin/users/${randomId()}/folders`],
            [`/api/admin/users/${randomId()}/tasks`],
        ])('rejects unauthenticated GET %s', async (url) => {
            expect((await request(app).get(url)).status).toBe(401);
        });

        it('rejects a normal student (403)', async () => {
            const { authorization } = await createUser();
            expect((await get(authorization, '/api/admin/users')).status).toBe(403);
        });

        it('rejects role "admin" when the email is not on the allow-list', async () => {
            const { authorization } = await createUser({ role: 'admin' }); // random email
            expect((await get(authorization, '/api/admin/users')).status).toBe(403);
        });

        it('rejects an allow-listed email that has not been verified', async () => {
            const { authorization } = await createAdmin({ isEmailVerified: false });
            expect((await get(authorization, '/api/admin/users')).status).toBe(403);
        });

        it('lets a verified allow-listed admin in', async () => {
            const { authorization } = await createAdmin();
            expect((await get(authorization, '/api/admin/users')).status).toBe(200);
        });

        it('revokes access as soon as the email leaves the allow-list', async () => {
            const { authorization } = await createAdmin();
            process.env.ADMIN_EMAILS = 'someone-else@kasper.dev';
            try {
                expect((await get(authorization, '/api/admin/users')).status).toBe(403);
            } finally {
                process.env.ADMIN_EMAILS = ` ${ADMIN_EMAIL}, Second@Kasper.dev `;
            }
        });
    });

    describe('users', () => {
        it('lists users without any secret fields', async () => {
            const admin = await createAdmin();
            await createUser({ name: 'Alice Smith', email: 'alice@kasper.dev' });

            const res = await get(admin.authorization, '/api/admin/users');

            expect(res.status).toBe(200);
            expect(res.body.data.total).toBe(2);
            res.body.data.users.forEach((user) => {
                expect(user).not.toHaveProperty('password');
                expect(user).not.toHaveProperty('verificationCodeHash');
            });
        });

        it('searches by name or email, case-insensitively', async () => {
            const admin = await createAdmin();
            await createUser({ name: 'Alice Smith', email: 'alice@kasper.dev' });
            await createUser({ name: 'Bob Jones', email: 'bob@kasper.dev' });

            const res = await get(admin.authorization, '/api/admin/users?search=ALICE');

            expect(res.body.data.users.map((u) => u.email)).toEqual(['alice@kasper.dev']);
        });

        it('treats the search text literally (no regex injection)', async () => {
            const admin = await createAdmin();
            await createUser({ name: 'Alice Smith', email: 'alice@kasper.dev' });

            const res = await get(admin.authorization, '/api/admin/users?search=.*');

            expect(res.body.data.total).toBe(0);
        });

        it('paginates', async () => {
            const admin = await createAdmin();
            await Promise.all([createUser(), createUser(), createUser()]);

            const res = await get(admin.authorization, '/api/admin/users?limit=2&page=2');

            expect(res.body.data).toMatchObject({ total: 4, page: 2, pages: 2 });
            expect(res.body.data.users).toHaveLength(2);
        });

        it('returns counts for one user', async () => {
            const admin = await createAdmin();
            const { user } = await createUser();
            const folder = await Folder.create({ user: user._id, name: 'Math' });
            await FolderFile.create({
                user: user._id, folder: folder._id, name: 'a.pdf', key: 'k', contentType: 'application/pdf', size: 1,
            });
            await Task.create({ user: user._id, title: 'open' });
            await Task.create({ user: user._id, title: 'done', completed: true });

            const res = await get(admin.authorization, `/api/admin/users/${user._id}`);

            expect(res.status).toBe(200);
            expect(res.body.data.counts).toEqual({ folders: 1, files: 1, tasks: 2, openTasks: 1, reviews: 0 });
        });

        it.each(['not-an-id', randomId()])('returns 404 for the user id "%s"', async (id) => {
            const admin = await createAdmin();
            expect((await get(admin.authorization, `/api/admin/users/${id}`)).status).toBe(404);
        });
    });

    describe("reading another user's data", () => {
        it('lists folders and files (with signed URLs, no storage keys)', async () => {
            const admin = await createAdmin();
            const { user } = await createUser();
            const folder = await Folder.create({ user: user._id, name: 'Math' });
            await FolderFile.create({
                user: user._id, folder: folder._id, name: 'notes.pdf',
                key: 'folders/x/y/z.pdf', contentType: 'application/pdf', size: 10,
            });

            const folders = await get(admin.authorization, `/api/admin/users/${user._id}/folders`);
            expect(folders.body.data.folders[0]).toMatchObject({ name: 'Math', fileCount: 1 });

            const files = await get(admin.authorization, `/api/admin/users/${user._id}/folders/${folder._id}/files`);
            expect(files.status).toBe(200);
            expect(files.body.data.files[0]).toMatchObject({ name: 'notes.pdf', url: 'https://storage.test/folders/x/y/z.pdf' });
            expect(files.body.data.files[0]).not.toHaveProperty('key');
        });

        it('returns 404 when the folder belongs to a different user', async () => {
            const admin = await createAdmin();
            const owner = await createUser();
            const other = await createUser();
            const folder = await Folder.create({ user: owner.user._id, name: 'Math' });

            const res = await get(admin.authorization, `/api/admin/users/${other.user._id}/folders/${folder._id}/files`);

            expect(res.status).toBe(404);
        });

        it('lists tasks', async () => {
            const admin = await createAdmin();
            const { user } = await createUser();
            await Task.create({ user: user._id, title: 'Read chapter 3' });

            const res = await get(admin.authorization, `/api/admin/users/${user._id}/tasks`);

            expect(res.body.data.tasks.map((t) => t.title)).toEqual(['Read chapter 3']);
        });

        it('reads the schedule without creating one as a side effect', async () => {
            const admin = await createAdmin();
            const { user } = await createUser();

            const res = await get(admin.authorization, `/api/admin/users/${user._id}/schedule`);

            expect(res.status).toBe(200);
            expect(res.body.data.schedule).toEqual({ notes: '', imageUrl: null });
            expect(await Schedule.countDocuments({ user: user._id })).toBe(0);
        });
    });

    describe('PATCH /api/admin/users/:id/status', () => {
        const setStatus = (authorization, id, body) =>
            request(app).patch(`/api/admin/users/${id}/status`).set('Authorization', authorization).send(body);

        it('disables a user, who is then locked out immediately', async () => {
            const admin = await createAdmin();
            const target = await createUser();

            const res = await setStatus(admin.authorization, target.user._id, { isActive: false });

            expect(res.status).toBe(200);
            expect(res.body.data.user.isActive).toBe(false);
            expect((await get(target.authorization, '/api/tasks')).status).toBe(401);

            await setStatus(admin.authorization, target.user._id, { isActive: true });
            expect((await get(target.authorization, '/api/tasks')).status).toBe(200);
        });

        it('rejects a non-boolean value', async () => {
            const admin = await createAdmin();
            const target = await createUser();
            expect((await setStatus(admin.authorization, target.user._id, { isActive: 'false' })).status).toBe(400);
        });

        it('does not let an admin disable themselves', async () => {
            const admin = await createAdmin();
            expect((await setStatus(admin.authorization, admin.user._id, { isActive: false })).status).toBe(400);
        });

        it('does not let an admin disable another admin', async () => {
            const admin = await createAdmin();
            const other = await createUser({ email: 'second@kasper.dev', role: 'admin' });
            expect((await setStatus(admin.authorization, other.user._id, { isActive: false })).status).toBe(403);
        });
    });

    describe('audit log', () => {
        it('records successful reads (who, what, whose) and skips failed ones', async () => {
            const admin = await createAdmin();
            const { user } = await createUser();

            await get(admin.authorization, `/api/admin/users/${user._id}/tasks`);
            await get(admin.authorization, `/api/admin/users/${randomId()}/tasks`); // 404
            await sleep(100); // the log is written after the response

            const entries = await AdminAuditLog.find();
            expect(entries).toHaveLength(1);
            expect(entries[0]).toMatchObject({ adminEmail: ADMIN_EMAIL, action: 'view_tasks' });
            expect(String(entries[0].targetUser)).toBe(String(user._id));

            const res = await get(admin.authorization, '/api/admin/audit-log');
            expect(res.body.data.entries[0].targetUser.email).toBe(user.email);
        });
    });

    describe('sync_admin_roles', () => {
        it('promotes verified allow-listed users and demotes everyone else', async () => {
            const listed = await createUser({ email: 'second@kasper.dev' });
            const unverified = await createUser({ email: ADMIN_EMAIL, isEmailVerified: false });
            const stale = await createUser({ email: 'old@kasper.dev', role: 'admin' });

            await sync_admin_roles();

            expect((await User.findById(listed.user._id)).role).toBe('admin');
            expect((await User.findById(unverified.user._id)).role).toBe('student');
            expect((await User.findById(stale.user._id)).role).toBe('student');
        });
    });
});