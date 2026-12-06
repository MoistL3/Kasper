const request = require('supertest');
const mongoose = require('mongoose');

jest.mock('../src/services/storage-service.js');

const app = require('../src/app');
const storage = require('../src/services/storage-service');
const { createUser } = require('./helper');
const { Profile } = require('../src/models/Profile');

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

describe('Profile API', () => {
    beforeEach(() => {
        storage.get_signed_url.mockImplementation(async (key) => `https://storage.test/${key}`);
        storage.upload_avatar.mockImplementation(async (userId) => `avatars/${userId}/photo.png`);
        storage.delete_object.mockResolvedValue(undefined);
    });

    it('requires authentication for every profile route', async () => {
        const get = await request(app).get('/api/profile/me');
        const patch = await request(app).patch('/api/profile/me').send({ bio: 'x' });
        const put = await request(app).put('/api/profile/me/avatar');
        const remove = await request(app).delete('/api/profile/me/avatar');

        expect([get.status, patch.status, put.status, remove.status]).toEqual([401, 401, 401, 401]);
    });

    it('lazily creates a profile and returns a null avatar', async () => {
        const { authorization } = await createUser();
        const res = await request(app).get('/api/profile/me').set('Authorization', authorization);

        expect(res.status).toBe(200);
        expect(res.body.data.profile.bio).toBe('');
        expect(res.body.data.profile.avatarUrl).toBeNull();
        expect(await Profile.countDocuments()).toBe(1);
    });

    it('updates and validates a bio', async () => {
        const { authorization } = await createUser();
        const res = await request(app)
            .patch('/api/profile/me')
            .set('Authorization', authorization)
            .send({ bio: '  Building Kasper  ' });

        expect(res.status).toBe(200);
        expect(res.body.data.profile.bio).toBe('Building Kasper');

        const bad = await request(app)
            .patch('/api/profile/me')
            .set('Authorization', authorization)
            .send({ bio: 'x'.repeat(301) });
        expect(bad.status).toBe(400);

        const noUpdate = await request(app)
            .patch('/api/profile/me')
            .set('Authorization', authorization)
            .send({});
        expect(noUpdate.status).toBe(400);
    });

    it('uploads, replaces and removes an avatar with S3 cleanup', async () => {
        const { user, authorization } = await createUser();

        const uploaded = await request(app)
            .put('/api/profile/me/avatar')
            .set('Authorization', authorization)
            .attach('avatar', PNG, { filename: 'avatar.png', contentType: 'image/png' });
        expect(uploaded.status).toBe(200);
        expect(uploaded.body.data.profile.avatarUrl).toMatch(/^https:\/\/storage\.test\/avatars\//);

        const profile = await Profile.findOne({ user: user._id });
        const firstKey = profile.avatar.key;

        const replaced = await request(app)
            .put('/api/profile/me/avatar')
            .set('Authorization', authorization)
            .attach('avatar', PNG, { filename: 'new.png', contentType: 'image/png' });
        expect(replaced.status).toBe(200);
        expect(storage.delete_object).toHaveBeenCalledWith(firstKey);

        const removed = await request(app)
            .delete('/api/profile/me/avatar')
            .set('Authorization', authorization);
        expect(removed.status).toBe(200);
        expect(removed.body.data.profile.avatarUrl).toBeNull();
    });

    it('rejects invalid image bytes and oversized avatar uploads', async () => {
        const { authorization } = await createUser();

        const invalid = await request(app)
            .put('/api/profile/me/avatar')
            .set('Authorization', authorization)
            .attach('avatar', Buffer.from('not an image'), {
                filename: 'fake.png',
                contentType: 'image/png',
            });
        expect(invalid.status).toBe(400);

        const oversized = await request(app)
            .put('/api/profile/me/avatar')
            .set('Authorization', authorization)
            .attach('avatar', Buffer.alloc(2 * 1024 * 1024 + 1), {
                filename: 'large.png',
                contentType: 'image/png',
            });
        expect(oversized.status).toBe(413);
    });

    it('cleans a newly uploaded avatar if MongoDB save fails', async () => {
        const { user, authorization } = await createUser();
        const saveSpy = jest.spyOn(Profile.prototype, 'save').mockRejectedValueOnce(new Error('db down'));

        const res = await request(app)
            .put('/api/profile/me/avatar')
            .set('Authorization', authorization)
            .attach('avatar', PNG, { filename: 'avatar.png', contentType: 'image/png' });

        expect(res.status).toBe(500);
        expect(storage.delete_object).toHaveBeenCalled();
        expect(await Profile.countDocuments({ user: user._id })).toBe(1);
        saveSpy.mockRestore();
    });
});
