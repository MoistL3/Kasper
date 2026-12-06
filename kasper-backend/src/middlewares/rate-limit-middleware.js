const { TooManyRequestsError } = require('../utils/errors.js');

// In-memory sliding window keyed by user id (use after `protect`).
// Resets on restart and is per-process: fine for one server. With several instances, move it to Redis.
const create_rate_limiter = ({ windowMs, max, message, keyGenerator }) => {
    const hits = new Map(); // key -> timestamps of recent requests

    // Drop idle users so the Map does not grow forever
    const sweep = setInterval(() => {
        const now = Date.now();
        for (const [key, times] of hits) {
            const recent = times.filter((t) => now - t < windowMs);
            if (recent.length === 0) hits.delete(key);
            else hits.set(key, recent);
        }
    }, Math.min(windowMs, 10 * 60 * 1000));
    sweep.unref(); // must not keep the process (or Jest) alive

    return (req, res, next) => {
        const key = keyGenerator
            ? String(keyGenerator(req))
            : String(req.user?._id ?? req.ip);
        const now = Date.now();
        const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);

        if (recent.length >= max) {
            const retry_after = Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000));
            res.set('Retry-After', String(retry_after));
            throw new TooManyRequestsError(`${message} Try again in ${retry_after} seconds.`);
        }

        recent.push(now);
        hits.set(key, recent);
        next();
    };
};

module.exports = { create_rate_limiter };