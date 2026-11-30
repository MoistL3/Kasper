const { Schedule } = require('../models/Schedule.js');
const storage = require('./storage-service.js');
const { detect_image_type } = require('../utils/image-type.js');
const { BadRequestError } = require('../utils/errors.js');

// Lazy create on first access (atomic upsert), same strategy as profiles
const get_or_create_schedule = async (user_id) => {
    try {
        return await Schedule.findOneAndUpdate(
            { user: user_id },
            { $setOnInsert: { notes: '' } },
            { upsert: true, new: true, setDefaultsOnInsert: true }
        );
    } catch (error) {
        // Two simultaneous first requests: the second hits the unique index, so read the winner
        if (error.code === 11000) return Schedule.findOne({ user: user_id });
        throw error;
    }
};

const to_public_schedule = async (schedule) => ({
    id: schedule._id,
    notes: schedule.notes,
    imageUrl: schedule.image?.key ? await storage.get_signed_url(schedule.image.key) : null,
    updatedAt: schedule.updatedAt,
});

const get_my_schedule = async (user_id) => {
    const schedule = await get_or_create_schedule(user_id);
    return to_public_schedule(schedule);
};

const update_notes = async (user_id, { notes } = {}) => {
    if (notes === undefined) {
        throw new BadRequestError('Nothing to update');
    }
    if (typeof notes !== 'string') {
        throw new BadRequestError('notes must be a string');
    }
    const schedule = await get_or_create_schedule(user_id);
    schedule.notes = notes;
    await schedule.save(); // maxlength validator runs here
    return to_public_schedule(schedule);
};

const set_image = async (user_id, file) => {
    if (!file) {
        throw new BadRequestError('Please upload an image in the "image" field');
    }
    const mimetype = detect_image_type(file.buffer); // magic-byte check, never trust the client type
    if (!mimetype) {
        throw new BadRequestError('Only JPEG, PNG or WebP images are allowed');
    }

    const schedule = await get_or_create_schedule(user_id);
    const old_key = schedule.image?.key;

    // 1) upload new  2) update Mongo  3) delete old (no orphans, old image survives failures)
    const new_key = await storage.upload_schedule_image(user_id, { buffer: file.buffer, mimetype });
    schedule.image = { key: new_key, contentType: mimetype, updatedAt: new Date() };
    try {
        await schedule.save();
    } catch (error) {
        await storage.delete_object(new_key).catch(() => {});
        throw error;
    }

    if (old_key) {
        await storage.delete_object(old_key).catch((e) => console.error('Old schedule image cleanup failed:', e));
    }
    return to_public_schedule(schedule);
};

const remove_image = async (user_id) => {
    const schedule = await get_or_create_schedule(user_id);
    const old_key = schedule.image?.key;
    if (!old_key) return to_public_schedule(schedule); // idempotent

    schedule.image = null;
    await schedule.save();
    await storage.delete_object(old_key).catch((e) => console.error('Schedule image cleanup failed:', e));
    return to_public_schedule(schedule);
};

module.exports = { get_my_schedule, update_notes, set_image, remove_image };