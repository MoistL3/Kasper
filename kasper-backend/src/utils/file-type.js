const { detect_image_type } = require('./image-type.js');

const IMAGE_EXTENSIONS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

// docx / pptx / xlsx are ZIP containers, so the extension decides which one it is
const ZIP_TYPES = {
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

// Legacy Office formats (OLE2 container)
const OLE_TYPES = {
    doc: 'application/msword',
    ppt: 'application/vnd.ms-powerpoint',
    xls: 'application/vnd.ms-excel',
};
const OLE_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];

const TEXT_EXTENSIONS = ['txt', 'md'];

const get_extension = (filename) => {
    const dot = filename.lastIndexOf('.');
    return dot === -1 ? '' : filename.slice(dot + 1).toLowerCase();
};

// Returns { mimetype, ext } or null. Never trusts the MIME type sent by the client.
const detect_study_file = (buffer, filename = '') => {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) return null;
    const ext = get_extension(filename);

    if (buffer.toString('ascii', 0, 5) === '%PDF-') {
        return { mimetype: 'application/pdf', ext: 'pdf' };
    }

    const image = detect_image_type(buffer);
    if (image) return { mimetype: image, ext: IMAGE_EXTENSIONS[image] };

    const is_zip =
        buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
    if (is_zip) {
        // Object.hasOwn: ext = "constructor" must not match something on the prototype
        return Object.hasOwn(ZIP_TYPES, ext) ? { mimetype: ZIP_TYPES[ext], ext } : null;
    }

    if (OLE_SIGNATURE.every((byte, i) => buffer[i] === byte)) {
        return Object.hasOwn(OLE_TYPES, ext) ? { mimetype: OLE_TYPES[ext], ext } : null;
    }

    // Plain text has no signature: trust the extension, but reject binary (NUL bytes)
    if (TEXT_EXTENSIONS.includes(ext) && !buffer.subarray(0, 8000).includes(0)) {
        return { mimetype: 'text/plain; charset=utf-8', ext };
    }

    return null;
};

module.exports = { detect_study_file };