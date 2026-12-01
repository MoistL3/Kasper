const mongoose = require('mongoose');

const { RecentActivity } = require('../models/RecentActivity.js');
const { Folder } = require('../models/Folder.js');
const { FolderFile } = require('../models/FolderFile.js');

const { BadRequestError, NotFoundError } = require('../utils/errors.js');

const MAX_RECENT_ITEMS = 6;

// Allowed application pages.
// The backend controls their display names and paths.
const PAGE_ACTIVITIES = {
    '/profile': {
        title: 'My Profile',
        subtitle: 'Account settings',
        icon: 'user',
    },
    '/folders': {
        title: 'My Folders',
        subtitle: 'Your study materials',
        icon: 'folder',
    },
    '/tasks': {
        title: 'Tasks',
        subtitle: 'Your academic tasks',
        icon: 'tasks',
    },
    '/schedule': {
        title: 'Study Schedule',
        subtitle: 'Your study planner',
        icon: 'calendar',
    },
    '/gpa': {
        title: 'GPA Calculator',
        subtitle: 'Academic tools',
        icon: 'calculator',
    },
    '/math': {
        title: 'Math AI',
        subtitle: 'Mathematics assistant',
        icon: 'sparkles',
    },
};

const assert_valid_id = (id, label) => {
    if (!mongoose.isValidObjectId(id)) {
        throw new BadRequestError(`Invalid ${label}`);
    }
};

// Save or update an activity.
const save_activity = async (user_id, activity) => {
    const saved = await RecentActivity.findOneAndUpdate(
        {
            user: user_id,
            key: activity.key,
        },
        {
            $set: {
                ...activity,
                user: user_id,
                lastOpenedAt: new Date(),
            },
        },
        {
            new: true,
            upsert: true,
            runValidators: true,
        }
    );

    // Keep only the six most recently opened items per user.
    const old_items = await RecentActivity.find({ user: user_id })
        .sort({ lastOpenedAt: -1, _id: -1 })
        .skip(MAX_RECENT_ITEMS)
        .select('_id')
        .lean();

    if (old_items.length > 0) {
        await RecentActivity.deleteMany({
            user: user_id,
            _id: { $in: old_items.map((item) => item._id) },
        });
    }

    return saved;
};

// Record a normal application page.
const record_page_activity = async (user_id, path) => {
    const page = PAGE_ACTIVITIES[path];

    if (!page) {
        throw new BadRequestError('Unsupported page activity');
    }

    return save_activity(user_id, {
        key: `page:${path}`,
        type: 'page',
        ...page,
        path,
        folderId: null,
        fileId: null,
    });
};

// Record a folder after verifying ownership.
const record_folder_activity = async (user_id, folder_id) => {
    assert_valid_id(folder_id, 'folder ID');

    const folder = await Folder.findOne({
        _id: folder_id,
        user: user_id,
    });

    if (!folder) {
        throw new NotFoundError('Folder not found');
    }

    return save_activity(user_id, {
        key: `folder:${folder._id}`,
        type: 'folder',
        title: folder.name,
        subtitle: 'Your study materials',
        icon: 'folder',
        path: `/folders/${folder._id}`,
        folderId: folder._id,
        fileId: null,
    });
};

// Record a file after verifying both file and folder ownership.
const record_file_activity = async (user_id, folder_id, file_id) => {
    assert_valid_id(folder_id, 'folder ID');
    assert_valid_id(file_id, 'file ID');

    const folder = await Folder.findOne({
        _id: folder_id,
        user: user_id,
    });

    if (!folder) {
        throw new NotFoundError('Folder not found');
    }

    const file = await FolderFile.findOne({
        _id: file_id,
        folder: folder._id,
        user: user_id,
    });

    if (!file) {
        throw new NotFoundError('File not found');
    }

    return save_activity(user_id, {
        key: `file:${file._id}`,
        type: 'file',
        title: file.name,
        subtitle: folder.name,
        icon: 'file',
        path: `/folders/${folder._id}?fileId=${file._id}`,
        folderId: folder._id,
        fileId: file._id,
    });
};

// Get the latest six activities for a user.
const get_recent_activities = async (user_id) => {
    return RecentActivity.find({ user: user_id })
        .sort({ lastOpenedAt: -1, _id: -1 })
        .limit(MAX_RECENT_ITEMS)
        .select('type title subtitle icon path folderId fileId lastOpenedAt')
        .lean();
};

module.exports = {
    record_page_activity,
    record_folder_activity,
    record_file_activity,
    get_recent_activities,
};