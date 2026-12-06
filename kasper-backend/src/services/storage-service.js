const crypto = require('crypto');
const {
    PutObjectCommand,
    DeleteObjectCommand,
    GetObjectCommand,
} = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const { s3, getBucket } = require('../config/s3.js');

const EXTENSIONS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

// Returns the object key, e.g. <folder>/<userId>/<uuid>.png
const upload_image = async (folder, user_id, { buffer, mimetype }) => {
    const key = `${folder}/${user_id}/${crypto.randomUUID()}.${EXTENSIONS[mimetype]}`;
    await s3.send(
        new PutObjectCommand({
            Bucket: getBucket(),
            Key: key,
            Body: buffer,
            ContentType: mimetype,
        })
    );
    return key;
};

const upload_avatar = (user_id, file) => upload_image('avatars', user_id, file);
const upload_schedule_image = (user_id, file) => upload_image('schedules', user_id, file);
const upload_math_image = (user_id, conversation_id, file) =>
    upload_image(`math/${conversation_id}`, user_id, file);

// Study files: key = folders/<userId>/<folderId>/<uuid>.<ext>
const upload_folder_file = async (user_id, folder_id, { buffer, mimetype, ext }) => {
    const key = `folders/${user_id}/${folder_id}/${crypto.randomUUID()}.${ext}`;
    await s3.send(
        new PutObjectCommand({
            Bucket: getBucket(),
            Key: key,
            Body: buffer,
            ContentType: mimetype,
        })
    );
    return key;
};

const delete_object = async (key) => {
    await s3.send(new DeleteObjectCommand({ Bucket: getBucket(), Key: key }));
};

const get_signed_url = (key, ttl_seconds = 3600) =>
    getSignedUrl(s3, new GetObjectCommand({ Bucket: getBucket(), Key: key }), {
        expiresIn: ttl_seconds,
    });

// RFC 5987: encodeURIComponent leaves ' ( ) * unescaped, which are not allowed in filename*
const encode_filename = (name) =>
    encodeURIComponent(name).replace(
        /['()*]/g,
        (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
    );

// Signed URL that opens the file in the browser (PDF / images) or downloads it with its real name
const get_file_url = (key, filename, mimetype, ttl_seconds = 3600) =>
    getSignedUrl(
        s3,
        new GetObjectCommand({
            Bucket: getBucket(),
            Key: key,
            ResponseContentType: mimetype,
            ResponseContentDisposition: `inline; filename*=UTF-8''${encode_filename(filename)}`,
        }),
        { expiresIn: ttl_seconds }
    );

module.exports = {
    upload_avatar,
    upload_schedule_image,
    upload_math_image,
    upload_folder_file,
    delete_object,
    get_signed_url,
    get_file_url,
};