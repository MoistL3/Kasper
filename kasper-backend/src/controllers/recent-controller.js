const recent_service = require('../services/recent-service.js');
const { BadRequestError } = require('../utils/errors.js');

const get_my_recent_activities = async (req, res, next) => {
    try {
        const activities = await recent_service.get_recent_activities(
            req.user._id
        );

        res.status(200).json({
            status: 'success',
            data: {
                activities,
            },
        });
    } catch (error) {
        next(error);
    }
};

const record_my_activity = async (req, res, next) => {
    try {
        const { type, path, folderId, fileId } = req.body;

        let activity;

        switch (type) {
            case 'page':
                activity = await recent_service.record_page_activity(
                    req.user._id,
                    path
                );
                break;

            case 'folder':
                activity = await recent_service.record_folder_activity(
                    req.user._id,
                    folderId
                );
                break;

            case 'file':
                activity = await recent_service.record_file_activity(
                    req.user._id,
                    folderId,
                    fileId
                );
                break;

            default:
                throw new BadRequestError('Unsupported activity type');
        }

        res.status(200).json({
            status: 'success',
            data: {
                activity,
            },
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    get_my_recent_activities,
    record_my_activity,
};