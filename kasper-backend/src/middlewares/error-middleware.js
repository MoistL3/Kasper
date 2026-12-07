const { AppError } = require('../utils/errors.js');
const { write_log } = require('./request-logger.js');


// eslint-disable-next-line no-unused-vars
const error_handler = (err, req, res, next) => {
    let statusCode = 500;
    let message = 'Internal server error';
    let code;

    if (err instanceof AppError) {
        statusCode = err.statusCode;
        message = err.message;
        code = err.code;
    } else if (err.name === 'MulterError') {
        // Upload problems (file too big, wrong field name...) are the client's fault, never a 500
        if (err.code === 'LIMIT_FILE_SIZE') {
            statusCode = 413;
            message = 'File is too large';
        } else {
            statusCode = 400;
            message = err.code === 'LIMIT_UNEXPECTED_FILE' ? 'Unexpected upload field' : err.message;
        }
    } else if (err.name === 'ValidationError') {
        // Mongoose schema validation
        statusCode = 400;
        message = Object.values(err.errors).map((e) => e.message).join(', ');
    } else if (err.code === 11000) {
        // Duplicate keys are not always email conflicts (for example, Math messages).
        statusCode = 409;
        message = 'This resource already exists';
        // Which index rejected the write? Without this the cause of a 409 is invisible
        write_log('warn', 'duplicate_key', {
            requestId: req.requestId,
            method: req.method,
            path: req.originalUrl?.split('?')[0].slice(0, 500),
            indexName: typeof err.message === 'string' ? err.message.match(/index: (\S+)/)?.[1] : undefined,
            keyPattern: err.keyPattern,
        });
    } else if (err.name === 'CastError') {
        statusCode = 400;
        message = `Invalid ${err.path}`;
    } else if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
        statusCode = 401;
        message = 'Invalid or expired token';
    } else if (err.type === 'entity.parse.failed') {
        // Malformed JSON body
        statusCode = 400;
        message = 'Malformed JSON body';
    } else if (err.type === 'entity.too.large') {
        // JSON body over the parser limit (e.g. an oversized image)
        statusCode = 413;
        message = 'Request body is too large';
    }

    if (statusCode === 500) {
        write_log('error', 'request_error', {
            requestId: req.requestId,
            method: req.method,
            path: req.originalUrl?.split('?')[0].slice(0, 500),
            statusCode,
            errorName: err.name,
            errorMessage: err.message,
        });
    }

    res.status(statusCode).json({
        status: statusCode < 500 ? 'fail' : 'error',
        message,
        ...(code && { code }),
    });
};

module.exports = error_handler;