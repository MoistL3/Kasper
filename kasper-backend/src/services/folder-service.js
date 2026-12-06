const mongoose = require('mongoose');
const { Folder } = require('../models/Folder.js');
const { FolderFile } = require('../models/FolderFile.js');
const storage = require('./storage-service.js');
const { detect_study_file } = require('../utils/file-type.js');
const { BadRequestError, NotFoundError, ConflictError } = require('../utils/errors.js');

const MAX_NAME_LENGTH = 60;
const MAX_FOLDERS_PER_USER = 50;
const MAX_FILES_PER_FOLDER = 100;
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

// multer (busboy) decodes file names as latin1, so Arabic names arrive garbled
const clean_filename = (raw) => {
    let name = String(raw ?? '');
    const already_unicode = [...name].some((ch) => ch.codePointAt(0) > 0xff);
    if (!already_unicode) {
        const decoded = Buffer.from(name, 'latin1').toString('utf8');
        if (!decoded.includes('\uFFFD')) name = decoded;
    }
    name = name.replace(/[\\/\u0000-\u001f]/g, '_').trim();
    return name.slice(-150) || 'file';
};

const to_public_folder = (folder, file_count = 0) => ({
    id: folder._id,
    name: folder.name,
    fileCount: file_count,
    createdAt: folder.createdAt,
    updatedAt: folder.updatedAt,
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
    const files = await FolderFile.find({ folder: folder._id }).select('key');

    // DB first, then storage (best effort): a failed cleanup leaves an orphan, never a dead record
    await FolderFile.deleteMany({ folder: folder._id });
    await Folder.deleteOne({ _id: folder._id });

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
    const [files, total] = await Promise.all([
        FolderFile.find(filter)
            .sort({ createdAt: -1, _id: -1 })
            .skip((current_page - 1) * page_size)
            .limit(page_size),
        FolderFile.countDocuments(filter),
    ]);
    return {
        folder: to_public_folder(folder, total),
        files: await Promise.all(files.map(to_public_file)),
        total,
        page: current_page,
        pages: Math.max(1, Math.ceil(total / page_size)),
    };
};

const upload_file = async (user_id, folder_id, file) => {
    if (!file) {
        throw new BadRequestError('Please upload a file in the "file" field');
    }

    const folder = await find_folder(user_id, folder_id);
    const name = clean_filename(file.originalname);

    const detected = detect_study_file(file.buffer, name);
    if (!detected) {
        throw new BadRequestError(
            'Unsupported file type. Allowed: PDF, Word, PowerPoint, Excel, images and text files'
        );
    }

    if ((await FolderFile.countDocuments({ folder: folder._id })) >= MAX_FILES_PER_FOLDER) {
        throw new BadRequestError(`A folder can hold at most ${MAX_FILES_PER_FOLDER} files`);
    }

    // 1) upload to storage  2) save the record  (if 2 fails, remove the object: no orphans)
    const key = await storage.upload_folder_file(user_id, folder._id, {
        buffer: file.buffer,
        mimetype: detected.mimetype,
        ext: detected.ext,
    });

    let record;
    try {
        record = await FolderFile.create({
            user: user_id,
            folder: folder._id,
            name,
            key,
            contentType: detected.mimetype,
            size: file.buffer.length,
        });
    } catch (error) {
        await storage.delete_object(key).catch(() => {});
        throw error;
    }

    return to_public_file(record);
};

const delete_file = async (user_id, folder_id, file_id) => {
    assert_valid_id(folder_id, 'Folder');
    assert_valid_id(file_id, 'File');

    const record = await FolderFile.findOneAndDelete({
        _id: file_id,
        folder: folder_id,
        user: user_id,
    });
    if (!record) throw new NotFoundError('File not found');

    await storage.delete_object(record.key).catch((e) => console.error('File cleanup failed:', e));
};

module.exports = {
    list_folders,
    create_folder,
    rename_folder,
    delete_folder,
    list_files,
    upload_file,
    delete_file,
};