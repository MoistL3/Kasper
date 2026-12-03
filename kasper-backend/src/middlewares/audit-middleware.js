const { AdminAuditLog } = require('../models/AdminAuditLog.js');

// Logs ONLY successful requests, after the response is sent (never slows or breaks the request)
const audit = (action) => (req, res, next) => {
    res.on('finish', () => {
        if (res.statusCode >= 400) return;
        AdminAuditLog.create({
            admin: req.user._id,
            adminEmail: req.user.email,
            action,
            targetUser: req.params.id ?? null,
            meta: { ...req.params },
        }).catch((error) => console.error('Audit log failed:', error));
    });
    next();
};

module.exports = { audit };