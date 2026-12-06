
const mongoose = require('mongoose');
const { User } = require('../models/User.js');
const { Profile } = require('../models/Profile.js');
const { Folder } = require('../models/Folder.js');
const { FolderFile } = require('../models/FolderFile.js');
const { Task } = require('../models/Task.js');
const { Schedule } = require('../models/Schedule.js');
const { Review } = require('../models/Review.js');
const { AdminAuditLog } = require('../models/AdminAuditLog.js');
const folder_service = require('./folder-service.js');
const task_service = require('./task-service.js');
const review_service = require('./review-service.js');
const storage = require('./storage-service.js');
const { get_admin_emails, is_admin_email } = require('../config/admin.js');
const { BadRequestError, ForbiddenError, NotFoundError } = require('../utils/errors.js');

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;
const DAY_MS = 24 * 60 * 60 * 1000;

const to_int = (value, fallback, min, max) => {
    const n = Number.parseInt(value, 10);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

// The search text is user input: escape it so "(.*)+" cannot become a ReDoS / match-everything regex
const escape_regex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const to_admin_user = (user) => ({
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    college: user.college,
    department: user.department,
    isActive: user.isActive,
    isEmailVerified: user.isEmailVerified,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
});

const find_user = async (user_id) => {
    if (!mongoose.isValidObjectId(user_id)) throw new NotFoundError('User not found');
    const user = await User.findById(user_id);
    if (!user) throw new NotFoundError('User not found');
    return user;
};

// Runs at startup: the allow-list in .env is the source of truth
const sync_admin_roles = async () => {
    const emails = get_admin_emails();
    await Promise.all([
        User.updateMany(
            { email: { $in: emails }, isEmailVerified: true, role: { $ne: 'admin' } },
            { role: 'admin' }
        ),
        User.updateMany({ email: { $nin: emails }, role: 'admin' }, { role: 'student' }),
    ]);
    console.log(`Admin roles synced (${emails.length} allowed email${emails.length === 1 ? '' : 's'})`);
};

const get_stats = async () => {
    const since = new Date(Date.now() - 7 * DAY_MS);
    const [users, verified, active, folders, files, tasks, reviews, size_rows] = await Promise.all([
        User.countDocuments(),
        User.countDocuments({ isEmailVerified: true }),
        User.countDocuments({ lastLoginAt: { $gte: since } }),
        Folder.countDocuments(),
        FolderFile.countDocuments(),
        Task.countDocuments(),
        Review.countDocuments(),
        FolderFile.aggregate([{ $group: { _id: null, bytes: { $sum: '$size' } } }]),
    ]);
    return {
        users,
        verifiedUsers: verified,
        activeLast7Days: active,
        folders,
        files,
        tasks,
        reviews,
        storageBytes: size_rows[0]?.bytes ?? 0,
    };
};

const list_users = async ({ search, page, limit } = {}) => {
    const current_page = to_int(page, 1, 1, 1_000_000);
    const page_size = to_int(limit, DEFAULT_PAGE_SIZE, 1, MAX_PAGE_SIZE);

    const filter = {};
    const text = typeof search === 'string' ? search.trim().slice(0, 100) : '';
    if (text) {
        const pattern = new RegExp(escape_regex(text), 'i');
        filter.$or = [{ name: pattern }, { email: pattern }];
    }

    const [users, total] = await Promise.all([
        User.find(filter)
            .sort({ createdAt: -1, _id: -1 })
            .skip((current_page - 1) * page_size)
            .limit(page_size),
        User.countDocuments(filter),
    ]);

    return {
        users: users.map(to_admin_user),
        total,
        page: current_page,
        pages: Math.max(1, Math.ceil(total / page_size)),
    };
};

const get_user_detail = async (user_id) => {
    const user = await find_user(user_id);
    const owner = { user: user._id };
    const [profile, folders, files, tasks, open_tasks, reviews] = await Promise.all([
        Profile.findOne(owner), // read only: never create a profile just because an admin looked
        Folder.countDocuments(owner),
        FolderFile.countDocuments(owner),
        Task.countDocuments(owner),
        Task.countDocuments({ ...owner, completed: false }),
        Review.countDocuments(owner),
    ]);

    return {
        user: to_admin_user(user),
        profile: {
            bio: profile?.bio ?? '',
            avatarUrl: profile?.avatar?.key ? await storage.get_signed_url(profile.avatar.key) : null,
        },
        counts: { folders, files, tasks, openTasks: open_tasks, reviews },
    };
};

const list_user_folders = async (user_id) => {
    const result = await folder_service.list_folders((await find_user(user_id))._id);
    return result.folders;
};

const list_user_files = async (user_id, folder_id) =>
    folder_service.list_files((await find_user(user_id))._id, folder_id);

const list_user_tasks = async (user_id) => {
    const result = await task_service.list_tasks((await find_user(user_id))._id);
    return result.tasks;
};

const list_user_reviews = async (user_id) =>
    review_service.list_my_reviews((await find_user(user_id))._id);

const get_user_schedule = async (user_id) => {
    const user = await find_user(user_id);
    const schedule = await Schedule.findOne({ user: user._id }); // read only, no lazy create
    return {
        notes: schedule?.notes ?? '',
        imageUrl: schedule?.image?.key ? await storage.get_signed_url(schedule.image.key) : null,
    };
};

const set_user_active = async (admin, user_id, is_active) => {
    if (typeof is_active !== 'boolean') {
        throw new BadRequestError('isActive must be a boolean');
    }
    const user = await find_user(user_id);
    if (String(user._id) === String(admin._id)) {
        throw new BadRequestError('You cannot change your own status');
    }
    if (is_admin_email(user.email)) {
        throw new ForbiddenError('Admin accounts cannot be deactivated here');
    }
    user.isActive = is_active; // protect() rejects inactive users on their very next request
    await user.save({ validateBeforeSave: false });
    return to_admin_user(user);
};

const list_audit_log = async () => {
    const rows = await AdminAuditLog.find()
        .sort({ createdAt: -1 })
        .limit(100)
        .populate('targetUser', 'name email')
        .lean();
    return rows.map((row) => ({
        id: row._id,
        adminEmail: row.adminEmail,
        action: row.action,
        meta: row.meta,
        createdAt: row.createdAt,
        targetUser: row.targetUser
            ? { id: row.targetUser._id, name: row.targetUser.name, email: row.targetUser.email }
            : null,
    }));
};

module.exports = {
    sync_admin_roles,
    get_stats,
    list_users,
    get_user_detail,
    list_user_folders,
    list_user_files,
    list_user_tasks,
    list_user_reviews,
    get_user_schedule,
    set_user_active,
    list_audit_log,
};