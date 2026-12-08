const mongoose = require('mongoose');
const crypto = require('crypto');
const { Folder } = require('../models/Folder.js');
const { FolderFile } = require('../models/FolderFile.js');
const { PendingFolderFile } = require('../models/PendingFolderFile.js');
const { User, DEFAULT_STORAGE_LIMIT } = require('../models/User.js');
const storage = require('./storage-service.js');
const { get_study_file_type } = require('../utils/file-type.js');
const { BadRequestError, NotFoundError, ConflictError } = require('../utils/errors.js');

const MAX_NAME_LENGTH = 60;
const MAX_FOLDERS_PER_USER = 50;
const MAX_FILES_PER_FOLDER = 100;
const MAX_FILE_SIZE = 100 * 1024 * 1024;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;

const to_int = (value, fallback, min, max) => {
    const n = Number.parseInt(value, 10);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

const assert_valid_id = (id, what) => {
    if (!mongoose.isValidObjectId(id)) {
        throw new NotFoundError(`${what} not found`);
    }
};

const validate_name = (name) => {
    if (typeof name !== 'string' || name.trim() === '') {
        throw new BadRequestError('Please provide a folder name');
    }
    const trimmed = name.trim();
    if (trimmed.length > MAX_NAME_LENGTH) {
        throw new BadRequestError(`Folder name cannot exceed ${MAX_NAME_LENGTH} characters`);
    }
    return trimmed;
};

// The global error handler maps every 11000 to "Email is already registered", so handle it here
const rethrow_duplicate = (error) => {
    if (error.code === 11000) {
        throw new ConflictError('A folder with this name already exists');
    }
    throw error;
};

const clean_filename = (raw) => {
    const name = String(raw ?? '').replace(/[\\/\u0000-\u001f]/g, '_').trim();
    return name.slice(-150) || 'file';
};

const to_public_folder = (folder, file_count = 0) => ({
    id: folder._id,
    name: folder.name,
    fileCount: file_count,
    createdAt: folder.createdAt,
    updatedAt: folder.updatedAt,
});

const to_public_storage = (user) => ({
    usedStorage: user.usedStorage ?? 0,
    storageLimit: user.storageLimit ?? DEFAULT_STORAGE_LIMIT,
});

const to_public_file = async (file) => ({
    id: file._id,
    name: file.name,
    size: file.size,
    contentType: file.contentType,
    url: await storage.get_file_url(file.key, file.name, file.contentType),
    createdAt: file.createdAt,
});

// Filtering by user too: you can never reach someone else's folder
const find_folder = async (user_id, folder_id) => {
    assert_valid_id(folder_id, 'Folder');
    const folder = await Folder.findOne({ _id: folder_id, user: user_id });
    if (!folder) throw new NotFoundError('Folder not found');
    return folder;
};

const ensure_storage_initialized = async (user_id) => {
    const stored_user = await User.collection.findOne(
        { _id: user_id },
        { projection: { usedStorage: 1 } }
    );
    if (!stored_user || stored_user.usedStorage !== undefined) return;

    const totals = await FolderFile.aggregate([
        { $match: { user: user_id } },
        { $group: { _id: null, bytes: { $sum: '$size' } } },
    ]);
    await User.updateOne(
        { _id: user_id, usedStorage: { $exists: false } },
        { $set: { usedStorage: totals[0]?.bytes ?? 0 } }
    );
};

const get_user_storage = async (user_id) => {
    await ensure_storage_initialized(user_id);
    const user = await User.findById(user_id).select('usedStorage storageLimit');
    if (!user) throw new NotFoundError('User not found');
    return { user, storage: to_public_storage(user) };
};

const parse_upload_metadata = (metadata = {}) => {
    if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
        throw new BadRequestError('Upload metadata must be an object');
    }
    const { fileName, fileType, fileSize, folderId } = metadata;
    if (typeof fileName !== 'string' || !fileName.trim()) {
        throw new BadRequestError('Please provide a file name');
    }
    if (typeof fileType !== 'string') {
        throw new BadRequestError('Please provide a file type');
    }
    if (!Number.isSafeInteger(fileSize) || fileSize <= 0) {
        throw new BadRequestError('File size must be a positive whole number');
    }
    if (fileSize > MAX_FILE_SIZE) {
        throw new BadRequestError('File cannot exceed 100MB');
    }

    const name = clean_filename(fileName);
    const detected = get_study_file_type(name, fileType);
    if (!detected) {
        throw new BadRequestError(
            'Unsupported file type. Allowed: PDF, Word, PowerPoint, Excel, images and text files'
        );
    }

    const extension = name.slice(name.lastIndexOf('.'));
    return { name, content_type: detected.mimetype, extension, size: fileSize, folder_id: folderId };
};

const assert_valid_upload_key = (key, extension) => {
    if (typeof key !== 'string' || !key.startsWith('files/')) {
        throw new BadRequestError('Invalid upload key');
    }
    const suffix = key.slice('files/'.length);
    if (
        suffix.length !== 36 + extension.length ||
        suffix.slice(36) !== extension ||
        !UUID_PATTERN.test(suffix.slice(0, 36))
    ) {
        throw new BadRequestError('Invalid upload key');
    }
};

const is_legacy_upload_key = (key, user_id, folder_id, name) => {
    const prefix = `folders/${user_id}/${folder_id}/`;
    if (typeof key !== 'string' || !key.startsWith(prefix)) return false;
    const suffix = key.slice(prefix.length);
    return (
        suffix.length > 37 &&
        suffix[36] === '-' &&
        UUID_PATTERN.test(suffix.slice(0, 36)) &&
        suffix.slice(37) === name
    );
};

// ---------- Folders ----------

const list_folders = async (user_id, { page, limit } = {}) => {
    const current_page = to_int(page, 1, 1, 1_000_000);
    const page_size = to_int(limit, DEFAULT_PAGE_SIZE, 1, MAX_PAGE_SIZE);
    const filter = { user: user_id };
    const [folders, counts, total] = await Promise.all([
        Folder.find(filter)
            .sort({ name: 1, _id: 1 })
            .collation({ locale: 'en', strength: 2 })
            .skip((current_page - 1) * page_size)
            .limit(page_size),
        FolderFile.aggregate([
            { $match: filter },
            { $group: { _id: '$folder', count: { $sum: 1 } } },
        ]),
        Folder.countDocuments(filter),
    ]);
    const count_by_folder = new Map(counts.map((c) => [String(c._id), c.count]));
    return {
        folders: folders.map((f) => to_public_folder(f, count_by_folder.get(String(f._id)) ?? 0)),
        total,
        page: current_page,
        pages: Math.max(1, Math.ceil(total / page_size)),
    };
};

const create_folder = async (user_id, { name } = {}) => {
    const valid_name = validate_name(name);

    if ((await Folder.countDocuments({ user: user_id })) >= MAX_FOLDERS_PER_USER) {
        throw new BadRequestError(`You can have at most ${MAX_FOLDERS_PER_USER} folders`);
    }

    try {
        const folder = await Folder.create({ user: user_id, name: valid_name });
        return to_public_folder(folder, 0);
    } catch (error) {
        return rethrow_duplicate(error);
    }
};

const rename_folder = async (user_id, folder_id, { name } = {}) => {
    assert_valid_id(folder_id, 'Folder');
    const valid_name = validate_name(name);

    let folder;
    try {
        folder = await Folder.findOneAndUpdate(
            { _id: folder_id, user: user_id },
            { name: valid_name },
            { new: true }
        );
    } catch (error) {
        rethrow_duplicate(error);
    }
    if (!folder) throw new NotFoundError('Folder not found');

    const file_count = await FolderFile.countDocuments({ folder: folder._id });
    return to_public_folder(folder, file_count);
};

const delete_folder = async (user_id, folder_id) => {
    const folder = await find_folder(user_id, folder_id);
    await ensure_storage_initialized(user_id);
    const files = await FolderFile.find({ folder: folder._id }).select('key size');

    // DB first, then storage (best effort): a failed cleanup leaves an orphan, never a dead record
    await FolderFile.deleteMany({ folder: folder._id });
    await Folder.deleteOne({ _id: folder._id });
    await PendingFolderFile.deleteMany({ user: user_id, folder: folder._id });
    const released_bytes = files.reduce((total, file) => total + (file.size ?? 0), 0);
    if (released_bytes > 0) {
        await ensure_storage_initialized(user_id);
        await User.updateOne({ _id: user_id }, { $inc: { usedStorage: -released_bytes } });
    }

    const results = await Promise.allSettled(files.map((f) => storage.delete_object(f.key)));
    results.forEach((r) => {
        if (r.status === 'rejected') console.error('Folder file cleanup failed:', r.reason);
    });
};

// ---------- Files ----------

const list_files = async (user_id, folder_id, { page, limit } = {}) => {
    const folder = await find_folder(user_id, folder_id);
    const current_page = to_int(page, 1, 1, 1_000_000);
    const page_size = to_int(limit, DEFAULT_PAGE_SIZE, 1, MAX_PAGE_SIZE);
    const filter = { folder: folder._id, user: user_id };
    const [files, total, user] = await Promise.all([
        FolderFile.find(filter)
            .sort({ createdAt: -1, _id: -1 })
            .skip((current_page - 1) * page_size)
            .limit(page_size),
        FolderFile.countDocuments(filter),
        get_user_storage(user_id).then((result) => result.user),
    ]);
    return {
        folder: to_public_folder(folder, total),
        files: await Promise.all(files.map(to_public_file)),
        storage: to_public_storage(user),
        total,
        page: current_page,
        pages: Math.max(1, Math.ceil(total / page_size)),
    };
};

const presign_file = async (user_id, metadata) => {
    const upload = parse_upload_metadata(metadata);
    const folder = await find_folder(user_id, upload.folder_id);
    const { storage: user_storage } = await get_user_storage(user_id);

    if (user_storage.usedStorage + upload.size > user_storage.storageLimit) {
        throw new BadRequestError('Storage quota exceeded');
    }
    if ((await FolderFile.countDocuments({ folder: folder._id })) >= MAX_FILES_PER_FOLDER) {
        throw new BadRequestError(`A folder can hold at most ${MAX_FILES_PER_FOLDER} files`);
    }

    const key = `files/${crypto.randomUUID()}${upload.extension}`;
    const upload_url = await storage.get_folder_file_upload_url(
        key,
        upload.content_type,
        upload.size,
        300
    );
    const file_url = await storage.get_file_url(key, upload.name, upload.content_type);
    await PendingFolderFile.create({
        user: user_id,
        folder: folder._id,
        name: upload.name,
        key,
        contentType: upload.content_type,
        size: upload.size,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });

    return {
        uploadUrl: upload_url,
        s3Key: key,
        fileUrl: file_url,
        contentType: upload.content_type,
    };
};

const confirm_file = async (user_id, metadata = {}) => {
    const upload = parse_upload_metadata(metadata);
    const folder = await find_folder(user_id, upload.folder_id);
    const key = metadata.s3Key;
    const legacy_key = is_legacy_upload_key(key, user_id, folder._id, upload.name);
    if (!legacy_key) assert_valid_upload_key(key, upload.extension);

    const existing = await FolderFile.findOne({ user: user_id, folder: folder._id, key });
    if (existing) {
        if (existing.size !== upload.size || existing.name !== upload.name) {
            throw new BadRequestError('Upload metadata does not match the stored file');
        }
        const { storage: user_storage } = await get_user_storage(user_id);
        return { file: await to_public_file(existing), storage: user_storage };
    }

    const pending = legacy_key
        ? null
        : await PendingFolderFile.findOne({
              user: user_id,
              folder: folder._id,
              name: upload.name,
              key,
              contentType: upload.content_type,
              size: upload.size,
              expiresAt: { $gt: new Date() },
          });
    if (!legacy_key && !pending) {
        throw new BadRequestError('Upload was not authorized or has expired');
    }

    let head;
    try {
        head = await storage.head_object(key);
    } catch (error) {
        if (['NotFound', 'NoSuchKey', '404'].includes(error.name) || error.$metadata?.httpStatusCode === 404) {
            throw new BadRequestError('Uploaded file was not found in storage');
        }
        throw error;
    }
    if (head.ContentLength !== upload.size) {
        throw new BadRequestError('Uploaded file size does not match the declared size');
    }

    if ((await FolderFile.countDocuments({ folder: folder._id })) >= MAX_FILES_PER_FOLDER) {
        throw new BadRequestError(`A folder can hold at most ${MAX_FILES_PER_FOLDER} files`);
    }

    await ensure_storage_initialized(user_id);
    const user = await User.findOneAndUpdate(
        {
            _id: user_id,
            $expr: {
                $lte: [
                    { $add: [{ $ifNull: ['$usedStorage', 0] }, upload.size] },
                    { $ifNull: ['$storageLimit', DEFAULT_STORAGE_LIMIT] },
                ],
            },
        },
        { $inc: { usedStorage: upload.size } },
        { new: true }
    );
    if (!user) throw new BadRequestError('Storage quota exceeded');

    let record;
    try {
        record = await FolderFile.create({
            user: user_id,
            folder: folder._id,
            name: upload.name,
            key,
            contentType: upload.content_type,
            size: upload.size,
        });
    } catch (error) {
        await User.updateOne({ _id: user_id }, { $inc: { usedStorage: -upload.size } });
        await storage.delete_object(key).catch((cleanup_error) =>
            console.error('Unconfirmed upload cleanup failed:', cleanup_error)
        );
        throw error;
    }
    if (pending) await PendingFolderFile.deleteOne({ _id: pending._id });
    return {
        file: await to_public_file(record),
        storage: to_public_storage(user),
    };
};

const delete_file = async (user_id, folder_id, file_id) => {
    assert_valid_id(folder_id, 'Folder');
    assert_valid_id(file_id, 'File');

    await ensure_storage_initialized(user_id);
    const record = await FolderFile.findOneAndDelete({
        _id: file_id,
        folder: folder_id,
        user: user_id,
    });
    if (!record) throw new NotFoundError('File not found');

    await User.updateOne({ _id: user_id }, { $inc: { usedStorage: -record.size } });
    await storage.delete_object(record.key).catch((e) => console.error('File cleanup failed:', e));
};

module.exports = {
    list_folders,
    create_folder,
    rename_folder,
    delete_folder,
    list_files,
    presign_file,
    confirm_file,
    delete_file,
};