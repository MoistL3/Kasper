const request = require('supertest');
const mongoose = require('mongoose');

const app = require('../src/app');
const { createUser } = require('./helper');
const { Folder } = require('../src/models/Folder');
const { FolderFile } = require('../src/models/FolderFile');
const { RecentActivity } = require('../src/models/RecentActivity');
const { Review } = require('../src/models/Review');

describe('Recent activity API', () => {
    it('requires authentication', async () => {
        expect((await request(app).get('/api/recent')).status).toBe(401);
        expect((await request(app).post('/api/recent').send({ type: 'page', path: '/tasks' })).status).toBe(401);
    });

    it('records page visits and exposes only the latest activities', async () => {
        const { authorization } = await createUser();

        for (const path of ['/tasks', '/folders', '/schedule', '/gpa', '/math', '/profile', '/tasks']) {
            await request(app)
                .post('/api/recent')
                .set('Authorization', authorization)
                .send({ type: 'page', path });
        }

        const res = await request(app).get('/api/recent').set('Authorization', authorization);
        expect(res.status).toBe(200);
        expect(res.body.data.activities).toHaveLength(6);
        expect(res.body.data.activities[0].title).toBe('Tasks');
        expect(await RecentActivity.countDocuments()).toBeLessThanOrEqual(6);
    });

    it('records owned folders and files and rejects unsupported activities', async () => {
        const { user, authorization } = await createUser();
        const folder = await Folder.create({ user: user._id, name: 'Algorithms' });
        const file = await FolderFile.create({
            user: user._id,
            folder: folder._id,
            name: 'lecture.pdf',
            key: 'folders/x/y/lecture.pdf',
            contentType: 'application/pdf',
            size: 100,
        });

        const folderRes = await request(app)
            .post('/api/recent')
            .set('Authorization', authorization)
            .send({ type: 'folder', folderId: String(folder._id) });
        expect(folderRes.status).toBe(200);
        expect(folderRes.body.data.activity.title).toBe('Algorithms');

        const fileRes = await request(app)
            .post('/api/recent')
            .set('Authorization', authorization)
            .send({ type: 'file', folderId: String(folder._id), fileId: String(file._id) });
        expect(fileRes.status).toBe(200);
        expect(fileRes.body.data.activity.title).toBe('lecture.pdf');

        const unsupported = await request(app)
            .post('/api/recent')
            .set('Authorization', authorization)
            .send({ type: 'weird' });
        expect(unsupported.status).toBe(400);
    });

    it('rejects invalid ObjectIds, unsupported paths and other users data', async () => {
        const { authorization } = await createUser();
        const other = await createUser();
        const folder = await Folder.create({ user: other.user._id, name: 'Private' });

        expect((await request(app).post('/api/recent').set('Authorization', authorization).send({
            type: 'folder',
            folderId: 'not-an-id',
        })).status).toBe(400);

        expect((await request(app).post('/api/recent').set('Authorization', authorization).send({
            type: 'folder',
            folderId: String(folder._id),
        })).status).toBe(404);

        expect((await request(app).post('/api/recent').set('Authorization', authorization).send({
            type: 'page',
            path: '/unknown',
        })).status).toBe(400);
    });
});

describe('Review API', () => {
    it('requires authentication', async () => {
        expect((await request(app).get('/api/reviews')).status).toBe(401);
        expect((await request(app).post('/api/reviews').send({ rating: 5, message: 'Great' })).status).toBe(401);
    });

    it('creates and lists a review with persistence', async () => {
        const { user, authorization } = await createUser();
        const res = await request(app)
            .post('/api/reviews')
            .set('Authorization', authorization)
            .send({
                rating: 5,
                category: 'suggestion',
                title: 'Calendar improvement',
                message: 'Please add reminders.',
                page: '/schedule',
            });

        expect(res.status).toBe(201);
        expect(res.body.data.review).toMatchObject({
            rating: 5,
            category: 'suggestion',
            status: 'new',
        });
        expect(await Review.countDocuments({ user: user._id })).toBe(1);

        const list = await request(app).get('/api/reviews').set('Authorization', authorization);
        expect(list.status).toBe(200);
        expect(list.body.data.reviews).toHaveLength(1);
    });

    it('validates rating, category, title, message and page', async () => {
        const { authorization } = await createUser();
        const cases = [
            { rating: 0, message: 'x' },
            { rating: 3.5, message: 'x' },
            { rating: 5, category: 'other', message: 'x' },
            { rating: 5, title: 'x'.repeat(101), message: 'x' },
            { rating: 5, message: '' },
            { rating: 5, message: 'x'.repeat(2001) },
            { rating: 5, message: 'x', page: 'x'.repeat(301) },
        ];

        for (const body of cases) {
            const res = await request(app).post('/api/reviews').set('Authorization', authorization).send(body);
            expect(res.status).toBe(400);
        }
    });

    it('lists at most 10 reviews and isolates users', async () => {
        const first = await createUser();
        const second = await createUser();

        await Review.insertMany(Array.from({ length: 12 }, (_, i) => ({
            user: first.user._id,
            rating: 4,
            category: 'general',
            message: `Review ${i}`,
        })));
        await Review.create({ user: second.user._id, rating: 5, message: 'Second user' });

        const res = await request(app).get('/api/reviews').set('Authorization', first.authorization);
        expect(res.status).toBe(200);
        expect(res.body.data.reviews).toHaveLength(10);
        expect(res.body.data.reviews.every((review) => review.message !== 'Second user')).toBe(true);
    });
});
