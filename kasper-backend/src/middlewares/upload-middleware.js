const multer = require('multer');

const MAX_AVATAR_SIZE = 2 * 1024 * 1024; // 2MB
const MAX_SCHEDULE_IMAGE_SIZE = 5 * 1024 * 1024; // 5MB: schedule screenshots need to stay readable

// memoryStorage: the file stays in RAM until it is sent to S3, so the limit protects memory.
const make_upload = (max_size) =>
    multer({
        storage: multer.memoryStorage(),
        limits: { fileSize: max_size, files: 1 },
    });

module.exports = {
    avatar_upload: make_upload(MAX_AVATAR_SIZE).single('avatar'),
    schedule_upload: make_upload(MAX_SCHEDULE_IMAGE_SIZE).single('image'),
    MAX_AVATAR_SIZE,
    MAX_SCHEDULE_IMAGE_SIZE,
};