const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');

jest.mock('../src/services/storage-service.js');

const { User } = require('../src/models/User');
const { Schedule } = require('../src/models/Schedule');
const storage = require('../src/services/storage-service');
const scheduleRoutes = require('../src/routes/schedule-routes');
const errorHandler = require('../src/middlewares/error-middleware');

// Mount the actual router in a tiny test app. This exercises the real router, 3dd ro
// protect middleware, controller, service, model and error middleware without
// depending on whether src/app.js has mounted /api/schedule yet.
const app = express();
app.use(express.json());
app.use('/api/schedule', scheduleRoutes);
app.use(errorHandler);

const PNG_BUFFER = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x00,
]);
const JPEG_BUFFER = Buffer.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46,
    0x49, 0x46, 0x00, 0x01,
]);
const WEBP_BUFFER = Buffer.from('RIFF0000WEBPxxxx', 'ascii');

const createUser = async (overrides = {}) => {
    const user = await User.create({
        name: 'Schedule Test User',
        email: `schedule-${Math.random().toString(16).slice(2)}@kasper.dev`,
        password: 'Passw0rd!123',
        college: 'Computers & AI',
        department: 'Computer Science',
        isEmailVerified: true,
        ...overrides,
    });

    const token = jwt.sign(
        { id: String(user._id) },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || '1h' }
    );

    return { user, token, authorization: `Bearer ${token}` };
};

const getSchedule = (authorization) =>
    request(app).get('/api/schedule/me').set('Authorization', authorization);

const updateSchedule = (authorization, body) =>
    request(app)
        .patch('/api/schedule/me')
        .set('Authorization', authorization)
        .send(body);

const uploadImage = (authorization, buffer, options = {}) =>
    request(app)
        .put('/api/schedule/me/image')
        .set('Authorization', authorization)
        .attach('image', buffer, {
            filename: options.filename || 'schedule-image.png',
            contentType: options.contentType || 'image/png',
        });

const deleteImage = (authorization) =>
    request(app)
        .delete('/api/schedule/me/image')
        .set('Authorization', authorization);

const expectScheduleResponse = (response) => {
    expect(response.body.status).toBe('success');
    expect(response.body.data.schedule).toEqual(
        expect.objectContaining({
            id: expect.any(String),
            notes: expect.any(String),
            updatedAt: expect.any(String),
        })
    );
};

describe('Schedule API and service', () => {
    beforeAll(async () => {
        //  ntaked en index da mwgoda 3shan n test el duplicate schedule creation
        await Schedule.init();
    });

    beforeEach(() => {
        jest.clearAllMocks();
        storage.upload_schedule_image.mockImplementation(
            async (userId, { mimetype }) => `schedules/${userId}/uploaded.${mimetype.split('/')[1]}`
        );
        storage.get_signed_url.mockImplementation(
            async (key) => `https://storage.test/${key}`
        );
        storage.delete_object.mockResolvedValue(undefined);
    });

    // ---------------------------------------------------------------------
    // Authentication w el mlkiya 3la el schedule bta3 el user
    // ---------------------------------------------------------------------
    describe('authentication and ownership', () => {
        it.each([
            ['GET', () => request(app).get('/api/schedule/me')],
            ['PATCH', () => request(app).patch('/api/schedule/me').send({ notes: 'test' })],
            ['PUT image', () => request(app).put('/api/schedule/me/image')],
            ['DELETE image', () => request(app).delete('/api/schedule/me/image')],
        ])('rejects unauthenticated %s requests', async (_method, makeRequest) => {
            const response = await makeRequest();
            expect(response.status).toBe(401);
            expect(response.body.status).toBe('fail');
        });

        it('rejects an invalid bearer token', async () => {
            const response = await getSchedule('Bearer not-a-valid-token');
            expect(response.status).toBe(401);
        });

        it('rejects a token for a user who has been deactivated', async () => {
            const { user, authorization } = await createUser();
            await User.updateOne({ _id: user._id }, { isActive: false });

            const response = await getSchedule(authorization);
            expect(response.status).toBe(401);
            expect(response.body.message).toMatch(/inactive/i);
        });

        it('keeps each user schedule isolated from other users', async () => {
            const first = await createUser();
            const second = await createUser();

            const firstUpdate = await updateSchedule(first.authorization, {
                notes: 'First user private notes',
            });
            const secondUpdate = await updateSchedule(second.authorization, {
                notes: 'Second user private notes',
            });

            expect(firstUpdate.status).toBe(200);
            expect(secondUpdate.status).toBe(200);

            const firstRead = await getSchedule(first.authorization);
            const secondRead = await getSchedule(second.authorization);

            expect(firstRead.body.data.schedule.notes).toBe('First user private notes');
            expect(secondRead.body.data.schedule.notes).toBe('Second user private notes');
            expect(firstRead.body.data.schedule.id).not.toBe(
                secondRead.body.data.schedule.id
            );
        });
    });

    // ---------------------------------------------------------------------
    // GET /api/schedule/me
    // ---------------------------------------------------------------------
    describe('GET /api/schedule/me', () => {
        it('creates a default schedule on first access', async () => {
            const { user, authorization } = await createUser();

            const response = await getSchedule(authorization);

            expect(response.status).toBe(200);
            expectScheduleResponse(response);
            expect(response.body.data.schedule.notes).toBe('');
            expect(response.body.data.schedule.imageUrl).toBeNull();
            expect(await Schedule.countDocuments({ user: user._id })).toBe(1);
        });

        it('returns the same schedule on repeated access without creating duplicates', async () => {
            const { user, authorization } = await createUser();

            const first = await getSchedule(authorization);
            const second = await getSchedule(authorization);

            expect(first.status).toBe(200);
            expect(second.status).toBe(200);
            expect(first.body.data.schedule.id).toBe(second.body.data.schedule.id);
            expect(await Schedule.countDocuments({ user: user._id })).toBe(1);
        });

        it('handles simultaneous first access without creating duplicate schedules', async () => {
            const { user, authorization } = await createUser();

            const [first, second] = await Promise.all([
                getSchedule(authorization),
                getSchedule(authorization),
            ]);

            expect(first.status).toBe(200);
            expect(second.status).toBe(200);
            expect(first.body.data.schedule.id).toBe(second.body.data.schedule.id);
            expect(await Schedule.countDocuments({ user: user._id })).toBe(1);
        });

        it('returns a signed URL when the schedule already has an image key', async () => {
            const { user, authorization } = await createUser();
            await Schedule.create({
                user: user._id,
                notes: 'Existing notes',
                image: {
                    key: 'schedules/existing-user/current.png',
                    contentType: 'image/png',
                },
            });

            const response = await getSchedule(authorization);

            expect(response.status).toBe(200);
            expect(response.body.data.schedule.imageUrl).toBe(
                'https://storage.test/schedules/existing-user/current.png'
            );
            expect(storage.get_signed_url).toHaveBeenCalledWith(
                'schedules/existing-user/current.png'
            );
        });
    });

    // ---------------------------------------------------------------------
    // PATCH /api/schedule/me
    // ---------------------------------------------------------------------
    describe('PATCH /api/schedule/me', () => {
        it('creates and saves notes', async () => {
            const { authorization } = await createUser();

            const response = await updateSchedule(authorization, {
                notes: 'My weekly study plan',
            });

            expect(response.status).toBe(200);
            expectScheduleResponse(response);
            expect(response.body.data.schedule.notes).toBe('My weekly study plan');
        });

        it('trims leading and trailing whitespace from notes', async () => {
            const { authorization } = await createUser();

            const response = await updateSchedule(authorization, {
                notes: '   Study databases   ',
            });

            expect(response.status).toBe(200);
            expect(response.body.data.schedule.notes).toBe('Study databases');
        });

        it('allows clearing notes with an empty string', async () => {
            const { authorization } = await createUser();
            await updateSchedule(authorization, { notes: 'Old notes' });

            const response = await updateSchedule(authorization, { notes: '' });

            expect(response.status).toBe(200);
            expect(response.body.data.schedule.notes).toBe('');
        });

        it('rejects a request with no notes field', async () => {
            const { authorization } = await createUser();

            const response = await updateSchedule(authorization, {});

            expect(response.status).toBe(400);
            expect(response.body.message).toBe('Nothing to update');
        });

        it.each([null, 123, true, { $ne: '' }, ['notes']])(
            'rejects notes with a non-string value (%j)', async (notes) => {
                const { authorization } = await createUser();

                const response = await updateSchedule(authorization, { notes });

                expect(response.status).toBe(400);
                expect(response.body.message).toBe('notes must be a string');
            }
        );

        it('accepts exactly 2000 characters', async () => {
            const { authorization } = await createUser();
            const notes = 'a'.repeat(2000);

            const response = await updateSchedule(authorization, { notes });

            expect(response.status).toBe(200);
            expect(response.body.data.schedule.notes).toHaveLength(2000);
        });

        it('rejects notes longer than 2000 characters', async () => {
            const { authorization } = await createUser();

            const response = await updateSchedule(authorization, {
                notes: 'a'.repeat(2001),
            });

            expect(response.status).toBe(400);
            expect(response.body.message).toMatch(/2000 characters/i);
        });
    });

    // ---------------------------------------------------------------------
    // PUT /api/schedule/me/image
    // ---------------------------------------------------------------------
    describe('PUT /api/schedule/me/image', () => {
        it('rejects an upload when the image field is missing', async () => {
            const { authorization } = await createUser();

            const response = await request(app)
                .put('/api/schedule/me/image')
                .set('Authorization', authorization);

            expect(response.status).toBe(400);
            expect(response.body.message).toBe(
                'Please upload an image in the "image" field'
            );
        });

        it('rejects a file whose bytes are not a supported image, even if its MIME says image/png', async () => {
            const { authorization } = await createUser();

            const response = await uploadImage(
                authorization,
                Buffer.from('this is not a real image'),
                { filename: 'spoofed.png', contentType: 'image/png' }
            );

            expect(response.status).toBe(400);
            expect(response.body.message).toBe(
                'Only JPEG, PNG or WebP images are allowed'
            );
            expect(storage.upload_schedule_image).not.toHaveBeenCalled();
        });

        it.each([
            ['JPEG', JPEG_BUFFER, 'image/jpeg', 'image/jpeg'],
            ['PNG', PNG_BUFFER, 'image/png', 'image/png'],
            ['WebP', WEBP_BUFFER, 'image/webp', 'image/webp'],
        ])('accepts a valid %s image based on its magic bytes', async (_label, buffer, contentType, expectedType) => {
            const { user, authorization } = await createUser();

            const response = await uploadImage(authorization, buffer, {
                filename: 'upload.bin',
                //   service bt8bel file signature msh el contentType elly bygeebha mn el client
                contentType: 'application/octet-stream',
            });

            expect(response.status).toBe(200);
            expect(response.body.data.schedule.imageUrl).toContain('schedules/');
            expect(storage.upload_schedule_image).toHaveBeenCalledWith(
                user._id,
                expect.objectContaining({ buffer, mimetype: expectedType })
            );
            const saved = await Schedule.findOne({ user: user._id });
            expect(saved.image.contentType).toBe(expectedType);
        });

        it('replaces an existing image and deletes the old object after saving the new one', async () => {
            const { user, authorization } = await createUser();
            await Schedule.create({
                user: user._id,
                image: {
                    key: 'schedules/old-image.png',
                    contentType: 'image/png',
                },
            });
            storage.upload_schedule_image.mockResolvedValueOnce(
                'schedules/new-image.png'
            );

            const response = await uploadImage(authorization, PNG_BUFFER);

            expect(response.status).toBe(200);
            const saved = await Schedule.findOne({ user: user._id });
            expect(saved.image.key).toBe('schedules/new-image.png');
            expect(storage.delete_object).toHaveBeenCalledWith(
                'schedules/old-image.png'
            );
        });

        it('does not delete the old image when uploading the replacement fails', async () => {
            const { user, authorization } = await createUser();
            await Schedule.create({
                user: user._id,
                image: {
                    key: 'schedules/old-image.png',
                    contentType: 'image/png',
                },
            });
            storage.upload_schedule_image.mockRejectedValueOnce(
                new Error('Storage upload failed')
            );

            const response = await uploadImage(authorization, PNG_BUFFER);

            expect(response.status).toBe(500);
            const saved = await Schedule.findOne({ user: user._id });
            expect(saved.image.key).toBe('schedules/old-image.png');
            expect(storage.delete_object).not.toHaveBeenCalled();
        });

        it('deletes the newly uploaded object if saving its key to MongoDB fails', async () => {
            const { user, authorization } = await createUser();
            await Schedule.create({
                user: user._id,
                image: {
                    key: 'schedules/old-image.png',
                    contentType: 'image/png',
                },
            });
            storage.upload_schedule_image.mockResolvedValueOnce(
                'schedules/new-image.png'
            );
            const saveSpy = jest
                .spyOn(Schedule.prototype, 'save')
                .mockRejectedValueOnce(new Error('Mongo save failed'));

            try {
                const response = await uploadImage(authorization, PNG_BUFFER);

                expect(response.status).toBe(500);
                expect(storage.delete_object).toHaveBeenCalledWith(
                    'schedules/new-image.png'
                );
                const saved = await Schedule.findOne({ user: user._id });
                expect(saved.image.key).toBe('schedules/old-image.png');
            } finally {
                saveSpy.mockRestore();
            }
        });

        it('keeps the successful replacement even if deleting the old object fails', async () => {
            const { user, authorization } = await createUser();
            await Schedule.create({
                user: user._id,
                image: {
                    key: 'schedules/old-image.png',
                    contentType: 'image/png',
                },
            });
            storage.upload_schedule_image.mockResolvedValueOnce(
                'schedules/new-image.png'
            );
            storage.delete_object.mockRejectedValueOnce(
                new Error('Old object cleanup failed')
            );
            const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

            try {
                const response = await uploadImage(authorization, PNG_BUFFER);

                expect(response.status).toBe(200);
                const saved = await Schedule.findOne({ user: user._id });
                expect(saved.image.key).toBe('schedules/new-image.png');
                expect(errorSpy).toHaveBeenCalled();
            } finally {
                errorSpy.mockRestore();
            }
        });
    });

    // ---------------------------------------------------------------------
    // DELETE /api/schedule/me/image
    // ---------------------------------------------------------------------
    describe('DELETE /api/schedule/me/image', () => {
        it('is idempotent when the schedule has no image', async () => {
            const { authorization } = await createUser();

            const response = await deleteImage(authorization);

            expect(response.status).toBe(200);
            expect(response.body.data.schedule.imageUrl).toBeNull();
            expect(storage.delete_object).not.toHaveBeenCalled();
        });

        it('removes the image key from the schedule and deletes the stored object', async () => {
            const { user, authorization } = await createUser();
            await Schedule.create({
                user: user._id,
                image: {
                    key: 'schedules/to-delete.png',
                    contentType: 'image/png',
                },
            });

            const response = await deleteImage(authorization);

            expect(response.status).toBe(200);
            expect(response.body.data.schedule.imageUrl).toBeNull();
            const saved = await Schedule.findOne({ user: user._id });
            expect(saved.image).toBeNull();
            expect(storage.delete_object).toHaveBeenCalledWith(
                'schedules/to-delete.png'
            );
        });

        it('still succeeds if deleting the storage object fails after the database update', async () => {
            const { user, authorization } = await createUser();
            await Schedule.create({
                user: user._id,
                image: {
                    key: 'schedules/orphan-cleanup.png',
                    contentType: 'image/png',
                },
            });
            storage.delete_object.mockRejectedValueOnce(
                new Error('Storage delete failed')
            );
            const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

            try {
                const response = await deleteImage(authorization);

                expect(response.status).toBe(200);
                const saved = await Schedule.findOne({ user: user._id });
                expect(saved.image).toBeNull();
                expect(errorSpy).toHaveBeenCalled();
            } finally {
                errorSpy.mockRestore();
            }
        });
    });

    // ---------------------------------------------------------------------
    //   ntaked eh el error el bytl3 mn mullter  lm nd5l file-size kber  
    // This should return 413 (or another intentional 4xx), never 500.
    // ---------------------------------------------------------------------
    describe('upload security boundary', () => {
        it('returns 413 when the uploaded image exceeds the 5 MB limit', async () => {
            const { authorization } = await createUser();
            const tooLarge = Buffer.alloc(5 * 1024 * 1024 + 1, 0x41);
            const response = await uploadImage(authorization, tooLarge);

            expect(response.status).toBe(413);
        });
    });
});
