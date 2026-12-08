const request = require('supertest');
const mongoose = require('mongoose');
const { randomUUID } = require('crypto');

jest.mock('../src/services/storage-service.js');

const app = require('../src/app');
const storage = require('../src/services/storage-service');
const { Folder } = require('../src/models/Folder');
const { FolderFile } = require('../src/models/FolderFile');
const { User } = require('../src/models/User');
const { createUser } = require('./helper');

const PDF = Buffer.from('%PDF-1.4\n%fake pdf used by the tests\n');
const PDF_META = (folderId) => ({
    fileName: 'lecture.pdf',
    fileType: 'application/pdf',
    fileSize: PDF.length,
    folderId: String(folderId),
});
const randomId = () => String(new mongoose.Types.ObjectId());

const makeFolder = (user, name = 'Math') => Folder.create({ user: user._id, name });

const makeFile = async (user, folder, overrides = {}) => {
    const file = await FolderFile.create({
        user: user._id,
        folder: folder._id,
        name: 'notes.pdf',
        key: `folders/${user._id}/${folder._id}/${randomUUID()}-${overrides.name ?? 'notes.pdf'}`,
        contentType: 'application/pdf',
        size: 123,
        ...overrides,
    });
    await User.updateOne({ _id: user._id }, { $inc: { usedStorage: file.size } });
    return file;
};

const auth = (req, authorization) => req.set('Authorization', authorization);

const listFolders = (authorization) => auth(request(app).get('/api/folders'), authorization);
const createFolder = (authorization, body) =>
    auth(request(app).post('/api/folders'), authorization).send(body);
const renameFolder = (authorization, id, body) =>
    auth(request(app).patch(`/api/folders/${id}`), authorization).send(body);
const deleteFolder = (authorization, id) =>
    auth(request(app).delete(`/api/folders/${id}`), authorization);
const listFiles = (authorization, id) =>
    auth(request(app).get(`/api/folders/${id}/files`), authorization);
const presignFile = (authorization, body) =>
    auth(request(app).post('/api/folders/files/presign'), authorization).send(body);
const confirmFile = (authorization, body) =>
    auth(request(app).post('/api/folders/files/confirm'), authorization).send(body);
const deleteFile = (authorization, folderId, fileId) =>
    auth(request(app).delete(`/api/folders/${folderId}/files/${fileId}`), authorization);

describe('Folders API', () => {
    beforeAll(async () => {
        // The unique, case-insensitive index must exist before the duplicate-name tests
        await Promise.all([Folder.init(), FolderFile.init()]);
    });

    beforeEach(() => {
        jest.clearAllMocks();
        storage.get_folder_file_upload_url.mockImplementation(
            async (key) => `https://upload.test/${key}`
        );
        storage.head_object.mockResolvedValue({
            ContentLength: PDF.length,
            ContentType: 'application/pdf',
        });
        storage.get_file_url.mockImplementation(async (key) => `https://storage.test/${key}`);
        storage.delete_object.mockResolvedValue(undefined);
    });

    // ---------------------------------------------------------------------
    describe('authentication', () => {
        it.each([
            ['GET /api/folders', () => request(app).get('/api/folders')],
            ['POST /api/folders', () => request(app).post('/api/folders').send({ name: 'x' })],
            ['PATCH /api/folders/:id', () => request(app).patch(`/api/folders/${randomId()}`).send({ name: 'x' })],
            ['DELETE /api/folders/:id', () => request(app).delete(`/api/folders/${randomId()}`)],
            ['GET /api/folders/:id/files', () => request(app).get(`/api/folders/${randomId()}/files`)],
            [
                'POST /api/folders/files/presign',
                () => request(app).post('/api/folders/files/presign').send({}),
            ],
            [
                'POST /api/folders/files/confirm',
                () => request(app).post('/api/folders/files/confirm').send({}),
            ],
            [
                'DELETE /api/folders/:id/files/:fileId',
                () => request(app).delete(`/api/folders/${randomId()}/files/${randomId()}`),
            ],
        ])('rejects unauthenticated %s', async (_name, makeRequest) => {
            const res = await makeRequest();
            expect(res.status).toBe(401);
        });
    });

    // ---------------------------------------------------------------------
    describe('POST /api/folders', () => {
        it('creates a folder with a trimmed name and 0 files', async () => {
            const { user, authorization } = await createUser();

            const res = await createFolder(authorization, { name: '  Operating Systems  ' });

            expect(res.status).toBe(201);
            expect(res.body.data.folder).toEqual({
                id: expect.any(String),
                name: 'Operating Systems',
                fileCount: 0,
                createdAt: expect.any(String),
                updatedAt: expect.any(String),
            });
            expect(await Folder.countDocuments({ user: user._id })).toBe(1);
        });

        it.each([
            ['missing', undefined],
            ['null', null],
            ['empty', ''],
            ['whitespace only', '   '],
            ['a number', 5],
            ['an operator object', { $ne: null }],
        ])('rejects a name that is %s', async (_label, name) => {
            const { authorization } = await createUser();
            const res = await createFolder(authorization, { name });

            expect(res.status).toBe(400);
            expect(res.body.message).toBe('Please provide a folder name');
        });

        it('accepts 60 characters and rejects 61', async () => {
            const { authorization } = await createUser();

            expect((await createFolder(authorization, { name: 'a'.repeat(60) })).status).toBe(201);

            const tooLong = await createFolder(authorization, { name: 'b'.repeat(61) });
            expect(tooLong.status).toBe(400);
            expect(tooLong.body.message).toBe('Folder name cannot exceed 60 characters');
        });

        it('rejects a duplicate name, ignoring case and surrounding spaces (409)', async () => {
            const { authorization } = await createUser();
            await createFolder(authorization, { name: 'Math' });

            const sameCase = await createFolder(authorization, { name: 'math' });
            const padded = await createFolder(authorization, { name: '  MATH  ' });

            [sameCase, padded].forEach((res) => {
                expect(res.status).toBe(409);
                // The global handler maps every 11000 to "Email is already registered": this must not leak
                expect(res.body.message).toBe('A folder with this name already exists');
            });
        });

        it('lets two different users use the same folder name', async () => {
            const first = await createUser();
            const second = await createUser();

            expect((await createFolder(first.authorization, { name: 'Math' })).status).toBe(201);
            expect((await createFolder(second.authorization, { name: 'Math' })).status).toBe(201);
        });

        it('stops at 50 folders per user', async () => {
            const { user, authorization } = await createUser();
            await Folder.insertMany(
                Array.from({ length: 50 }, (_, i) => ({ user: user._id, name: `Folder ${i}` }))
            );

            const res = await createFolder(authorization, { name: 'One too many' });

            expect(res.status).toBe(400);
            expect(res.body.message).toBe('You can have at most 50 folders');
        });
    });

    // ---------------------------------------------------------------------
    describe('GET /api/folders', () => {
        it('lists only my folders, sorted by name ignoring case, with file counts', async () => {
            const me = await createUser();
            const other = await createUser();

            const banana = await makeFolder(me.user, 'banana');
            const apple = await makeFolder(me.user, 'Apple');
            await makeFolder(me.user, 'cherry');
            await makeFolder(other.user, 'not mine');

            await makeFile(me.user, apple);
            await makeFile(me.user, apple);
            await makeFile(me.user, banana);

            const res = await listFolders(me.authorization);

            expect(res.status).toBe(200);
            const { folders } = res.body.data;
            expect(folders.map((f) => f.name)).toEqual(['Apple', 'banana', 'cherry']);
            expect(Object.fromEntries(folders.map((f) => [f.name, f.fileCount]))).toEqual({
                Apple: 2,
                banana: 1,
                cherry: 0,
            });
        });
    });

    // ---------------------------------------------------------------------
    describe('PATCH /api/folders/:id (rename)', () => {
        it('renames a folder and keeps its file count', async () => {
            const { user, authorization } = await createUser();
            const folder = await makeFolder(user, 'Math');
            await makeFile(user, folder);

            const res = await renameFolder(authorization, folder._id, { name: '  Physics  ' });

            expect(res.status).toBe(200);
            expect(res.body.data.folder.name).toBe('Physics');
            expect(res.body.data.folder.fileCount).toBe(1);
        });

        it('allows changing only the letter case of the same folder', async () => {
            const { user, authorization } = await createUser();
            const folder = await makeFolder(user, 'math');

            const res = await renameFolder(authorization, folder._id, { name: 'MATH' });

            expect(res.status).toBe(200);
            expect(res.body.data.folder.name).toBe('MATH');
        });

        it('rejects a name already used by another of my folders (409)', async () => {
            const { user, authorization } = await createUser();
            await makeFolder(user, 'Math');
            const physics = await makeFolder(user, 'Physics');

            const res = await renameFolder(authorization, physics._id, { name: 'math' });

            expect(res.status).toBe(409);
            expect(res.body.message).toBe('A folder with this name already exists');
            expect((await Folder.findById(physics._id)).name).toBe('Physics');
        });

        it('rejects an empty name', async () => {
            const { user, authorization } = await createUser();
            const folder = await makeFolder(user);

            const res = await renameFolder(authorization, folder._id, { name: '   ' });
            expect(res.status).toBe(400);
        });

        it("returns 404 for someone else's folder", async () => {
            const me = await createUser();
            const other = await createUser();
            const folder = await makeFolder(other.user, 'Private');

            const res = await renameFolder(me.authorization, folder._id, { name: 'Mine now' });

            expect(res.status).toBe(404);
            expect((await Folder.findById(folder._id)).name).toBe('Private');
        });

        it('returns 404 for a malformed id', async () => {
            const { authorization } = await createUser();
            const res = await renameFolder(authorization, 'not-an-id', { name: 'x' });

            expect(res.status).toBe(404);
        });
    });

    // ---------------------------------------------------------------------
    describe('DELETE /api/folders/:id', () => {
        it('deletes the folder, its file records and its stored objects', async () => {
            const { user, authorization } = await createUser();
            const folder = await makeFolder(user);
            const keepFolder = await makeFolder(user, 'Keep');
            const first = await makeFile(user, folder);
            const second = await makeFile(user, folder);
            const untouched = await makeFile(user, keepFolder);

            const res = await deleteFolder(authorization, folder._id);

            expect(res.status).toBe(204);
            expect(await Folder.countDocuments({ _id: folder._id })).toBe(0);
            expect(await FolderFile.countDocuments({ folder: folder._id })).toBe(0);
            expect(await FolderFile.countDocuments({ _id: untouched._id })).toBe(1);

            const deletedKeys = storage.delete_object.mock.calls.map((call) => call[0]).sort();
            expect(deletedKeys).toEqual([first.key, second.key].sort());
        });

        it('still succeeds when the storage cleanup fails (the DB is already clean)', async () => {
            const { user, authorization } = await createUser();
            const folder = await makeFolder(user);
            await makeFile(user, folder);
            await makeFile(user, folder);
            storage.delete_object.mockRejectedValue(new Error('storage is down'));
            const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

            try {
                const res = await deleteFolder(authorization, folder._id);

                expect(res.status).toBe(204);
                expect(await FolderFile.countDocuments({ folder: folder._id })).toBe(0);
                expect(errorSpy).toHaveBeenCalled();
            } finally {
                errorSpy.mockRestore();
            }
        });

        it("returns 404 for someone else's folder and keeps everything", async () => {
            const me = await createUser();
            const other = await createUser();
            const folder = await makeFolder(other.user);
            await makeFile(other.user, folder);

            const res = await deleteFolder(me.authorization, folder._id);

            expect(res.status).toBe(404);
            expect(await Folder.countDocuments({ _id: folder._id })).toBe(1);
            expect(await FolderFile.countDocuments({ folder: folder._id })).toBe(1);
            expect(storage.delete_object).not.toHaveBeenCalled();
        });
    });

    // ---------------------------------------------------------------------
    describe('GET /api/folders/:id/files', () => {
        it('returns the folder and its files (newest first) with signed URLs and no storage keys', async () => {
            const { user, authorization } = await createUser();
            const folder = await makeFolder(user, 'Math');
            const now = Date.now();
            const older = await makeFile(user, folder, { name: 'older.pdf', createdAt: new Date(now - 5000) });
            const newer = await makeFile(user, folder, { name: 'newer.pdf', createdAt: new Date(now - 1000) });

            const res = await listFiles(authorization, folder._id);

            expect(res.status).toBe(200);
            expect(res.body.data.folder).toMatchObject({ name: 'Math', fileCount: 2 });
            expect(res.body.data.files.map((f) => f.name)).toEqual(['newer.pdf', 'older.pdf']);

            const [first] = res.body.data.files;
            expect(first.url).toBe(`https://storage.test/${newer.key}`);
            expect(first).not.toHaveProperty('key');
            expect(storage.get_file_url).toHaveBeenCalledWith(older.key, 'older.pdf', 'application/pdf');
        });

        it("returns 404 for someone else's folder", async () => {
            const me = await createUser();
            const other = await createUser();
            const folder = await makeFolder(other.user);

            const res = await listFiles(me.authorization, folder._id);
            expect(res.status).toBe(404);
        });

        it('returns 404 for a malformed id', async () => {
            const { authorization } = await createUser();
            const res = await listFiles(authorization, 'nope');
            expect(res.status).toBe(404);
        });
    });

    // ---------------------------------------------------------------------
    describe('Presigned file uploads', () => {
        it('presigns a validated upload with the correct S3 metadata', async () => {
            const { user, authorization } = await createUser();
            const folder = await makeFolder(user);

            const res = await presignFile(authorization, PDF_META(folder._id));

            expect(res.status).toBe(200);
            expect(res.body.data).toMatchObject({
                uploadUrl: expect.stringContaining('https://upload.test/files/'),
                s3Key: expect.stringMatching(/^files\/[0-9a-f-]{36}\.pdf$/),
                fileUrl: expect.stringContaining('https://storage.test/files/'),
                contentType: 'application/pdf',
            });
            expect(res.body.data.s3Key).not.toContain(String(user._id));
            expect(res.body.data.s3Key).not.toContain(String(folder._id));
            expect(storage.get_folder_file_upload_url).toHaveBeenCalledWith(
                res.body.data.s3Key,
                'application/pdf',
                PDF.length,
                300
            );
            expect(storage.get_file_url).toHaveBeenCalledWith(
                res.body.data.s3Key,
                'lecture.pdf',
                'application/pdf'
            );
        });

        it('rejects unsupported extensions and mismatched MIME types', async () => {
            const { user, authorization } = await createUser();
            const folder = await makeFolder(user);

            const res = await presignFile(authorization, {
                ...PDF_META(folder._id),
                fileName: 'script.js',
            });
            const mismatch = await presignFile(authorization, {
                ...PDF_META(folder._id),
                fileType: 'image/png',
            });

            expect(res.status).toBe(400);
            expect(mismatch.status).toBe(400);
            expect(storage.get_folder_file_upload_url).not.toHaveBeenCalled();
        });

        it('allows supported types when the browser does not provide a MIME type', async () => {
            const { user, authorization } = await createUser();
            const folder = await makeFolder(user);
            const res = await presignFile(authorization, {
                ...PDF_META(folder._id),
                fileType: '',
            });
            expect(res.status).toBe(200);
            expect(res.body.data.contentType).toBe('application/pdf');
        });

        it('preserves Unicode file names from browser metadata', async () => {
            const { user, authorization } = await createUser();
            const folder = await makeFolder(user);
            const res = await presignFile(authorization, {
                ...PDF_META(folder._id),
                fileName: 'Ã©.pdf',
            });
            expect(res.status).toBe(200);
            expect(res.body.data.s3Key).toMatch(/^files\/[0-9a-f-]{36}\.pdf$/);
        });

        it('preserves the original extension casing in the opaque S3 key', async () => {
            const { user, authorization } = await createUser();
            const folder = await makeFolder(user);
            const res = await presignFile(authorization, {
                ...PDF_META(folder._id),
                fileName: 'lecture.PDF',
            });
            expect(res.status).toBe(200);
            expect(res.body.data.s3Key).toMatch(/^files\/[0-9a-f-]{36}\.PDF$/);
        });

        it('rejects missing metadata and files over the 100MB maximum', async () => {
            const { user, authorization } = await createUser();
            const folder = await makeFolder(user);
            const missing = await presignFile(authorization, { folderId: String(folder._id) });
            const too_large = await presignFile(authorization, {
                ...PDF_META(folder._id),
                fileSize: 100 * 1024 * 1024 + 1,
            });
            expect(missing.status).toBe(400);
            expect(too_large.status).toBe(400);
        });

        it('rejects a presign request over the user storage quota', async () => {
            const { user, authorization } = await createUser({
                usedStorage: 95,
                storageLimit: 100,
            });
            const folder = await makeFolder(user);
            const res = await presignFile(authorization, {
                ...PDF_META(folder._id),
                fileSize: 6,
            });
            expect(res.status).toBe(400);
            expect(res.body.message).toBe('Storage quota exceeded');
            expect(storage.get_folder_file_upload_url).not.toHaveBeenCalled();
        });

        it('stops at 100 files per folder', async () => {
            const { user, authorization } = await createUser();
            const folder = await makeFolder(user);
            await FolderFile.insertMany(
                Array.from({ length: 100 }, (_, i) => ({
                    user: user._id,
                    folder: folder._id,
                    name: `f${i}.pdf`,
                    key: `k${i}`,
                    contentType: 'application/pdf',
                    size: 1,
                }))
            );

            const res = await presignFile(authorization, PDF_META(folder._id));

            expect(res.status).toBe(400);
            expect(res.body.message).toBe('A folder can hold at most 100 files');
        });

        it("returns 404 when presigning into someone else's folder", async () => {
            const me = await createUser();
            const other = await createUser();
            const folder = await makeFolder(other.user);

            const res = await presignFile(me.authorization, PDF_META(folder._id));

            expect(res.status).toBe(404);
        });

        it('confirms an uploaded object, records metadata and increments storage usage', async () => {
            const { user, authorization } = await createUser();
            const folder = await makeFolder(user);
            const presign = await presignFile(authorization, PDF_META(folder._id));
            const res = await confirmFile(authorization, {
                ...PDF_META(folder._id),
                s3Key: presign.body.data.s3Key,
            });

            expect(res.status).toBe(201);
            expect(res.body.data.file).toMatchObject({
                name: 'lecture.pdf',
                size: PDF.length,
                contentType: 'application/pdf',
                url: expect.stringContaining('https://storage.test/'),
            });
            expect(res.body.data.storage).toEqual({
                usedStorage: PDF.length,
                storageLimit: 100 * 1024 * 1024,
            });
            expect(storage.head_object).toHaveBeenCalledWith(presign.body.data.s3Key);
            expect(await FolderFile.countDocuments({ folder: folder._id })).toBe(1);
        });

        it('does not save or charge for an object with a different actual size', async () => {
            const { user, authorization } = await createUser();
            const folder = await makeFolder(user);
            const presign = await presignFile(authorization, PDF_META(folder._id));
            storage.head_object.mockResolvedValueOnce({ ContentLength: PDF.length + 1 });
            const res = await confirmFile(authorization, {
                ...PDF_META(folder._id),
                s3Key: presign.body.data.s3Key,
            });
            const saved_user = await User.findById(user._id);
            expect(res.status).toBe(400);
            expect(await FolderFile.countDocuments({ folder: folder._id })).toBe(0);
            expect(saved_user.usedStorage).toBe(0);
        });

        it('rejects keys outside the authenticated user and folder namespace', async () => {
            const { user, authorization } = await createUser();
            const folder = await makeFolder(user);
            const res = await confirmFile(authorization, {
                ...PDF_META(folder._id),
                s3Key: 'folders/another-user/folder/upload.pdf',
            });
            expect(res.status).toBe(400);
            expect(storage.head_object).not.toHaveBeenCalled();
        });

        it('rejects an opaque key not issued to the authenticated user', async () => {
            const { user, authorization } = await createUser();
            const folder = await makeFolder(user);
            const res = await confirmFile(authorization, {
                ...PDF_META(folder._id),
                s3Key: `files/${randomUUID()}.pdf`,
            });
            expect(res.status).toBe(400);
            expect(res.body.message).toMatch(/not authorized or has expired/i);
            expect(storage.head_object).not.toHaveBeenCalled();
        });

        it('enforces quota atomically when confirming an uploaded object', async () => {
            const { user, authorization } = await createUser({
                storageLimit: PDF.length * 2,
            });
            const folder = await makeFolder(user);
            const presign = await presignFile(authorization, PDF_META(folder._id));
            expect(presign.status).toBe(200);
            await User.updateOne(
                { _id: user._id },
                { $set: { usedStorage: PDF.length + 1 } }
            );
            const res = await confirmFile(authorization, {
                ...PDF_META(folder._id),
                s3Key: presign.body.data.s3Key,
            });
            expect(res.status).toBe(400);
            expect(res.body.message).toBe('Storage quota exceeded');
            expect(await FolderFile.countDocuments({ folder: folder._id })).toBe(0);
        });
    });

    // ---------------------------------------------------------------------
    describe('DELETE /api/folders/:id/files/:fileId', () => {
        it('deletes the record and the stored object', async () => {
            const { user, authorization } = await createUser();
            const folder = await makeFolder(user);
            const file = await makeFile(user, folder);

            const res = await deleteFile(authorization, folder._id, file._id);

            expect(res.status).toBe(204);
            expect(await FolderFile.countDocuments({ _id: file._id })).toBe(0);
            expect(storage.delete_object).toHaveBeenCalledWith(file.key);
        });

        it('still succeeds when the stored object cannot be removed', async () => {
            const { user, authorization } = await createUser();
            const folder = await makeFolder(user);
            const file = await makeFile(user, folder);
            storage.delete_object.mockRejectedValueOnce(new Error('storage is down'));
            const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

            try {
                const res = await deleteFile(authorization, folder._id, file._id);

                expect(res.status).toBe(204);
                expect(await FolderFile.countDocuments({ _id: file._id })).toBe(0);
            } finally {
                errorSpy.mockRestore();
            }
        });

        it("returns 404 for someone else's file", async () => {
            const me = await createUser();
            const other = await createUser();
            const folder = await makeFolder(other.user);
            const file = await makeFile(other.user, folder);

            const res = await deleteFile(me.authorization, folder._id, file._id);

            expect(res.status).toBe(404);
            expect(await FolderFile.countDocuments({ _id: file._id })).toBe(1);
        });

        it('returns 404 when the file belongs to a different folder of mine', async () => {
            const { user, authorization } = await createUser();
            const folderA = await makeFolder(user, 'A');
            const folderB = await makeFolder(user, 'B');
            const file = await makeFile(user, folderA);

            const res = await deleteFile(authorization, folderB._id, file._id);

            expect(res.status).toBe(404);
            expect(await FolderFile.countDocuments({ _id: file._id })).toBe(1);
        });

        it('returns 404 for malformed ids', async () => {
            const { user, authorization } = await createUser();
            const folder = await makeFolder(user);

            expect((await deleteFile(authorization, 'nope', randomId())).status).toBe(404);
            expect((await deleteFile(authorization, folder._id, 'nope')).status).toBe(404);
        });
    });
});