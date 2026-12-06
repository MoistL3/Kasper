const crypto = require('crypto');

const write_log = (level, event, fields = {}) => {
    const entry = {
        level,
        event,
        timestamp: new Date().toISOString(),
        service: 'kasper-backend',
        ...fields,
    };
    process.stdout.write(`${JSON.stringify(entry)}\n`);
};

const request_logger = (req, res, next) => {
    const request_id = req.headers['x-request-id'];
    req.requestId =
        typeof request_id === 'string' && request_id.length <= 128
            ? request_id
            : crypto.randomUUID();
    res.setHeader('X-Request-ID', req.requestId);

    const started_at = process.hrtime.bigint();
    res.on('finish', () => {
        const duration_ms = Number(process.hrtime.bigint() - started_at) / 1_000_000;
        write_log(res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info', 'http_request', {
            requestId: req.requestId,
            method: req.method,
            path: req.originalUrl.split('?')[0].slice(0, 500),
            statusCode: res.statusCode,
            durationMs: Math.round(duration_ms * 100) / 100,
            ip: req.ip,
            userAgent: typeof req.headers['user-agent'] === 'string'
                ? req.headers['user-agent'].slice(0, 300)
                : undefined,
        });
    });
    next();
};

module.exports = { request_logger, write_log };
