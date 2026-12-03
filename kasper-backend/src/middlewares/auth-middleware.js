const { User } = require('../models/User.js');
const { verify_token } = require('../services/auth-service.js');
const { UnauthorizedError, ForbiddenError } = require('../utils/errors.js');
const { is_admin_email } = require('../config/admin.js');

// Requires "Authorization: Bearer <token>".
// Express 5 forwards rejected promises from async middleware to the error handler.
const protect = async (req, res, next) => {
    const header = req.headers.authorization;
    if (typeof header !== 'string' || !header.startsWith('Bearer ')) {
        throw new UnauthorizedError('Authentication required');
    }

    const token = header.slice('Bearer '.length).trim();
    if (!token) {
        throw new UnauthorizedError('Authentication required');
    }

    const decoded = verify_token(token); // throws on invalid / expired tokens

    const user = await User.findById(decoded.id);
    if (!user || !user.isActive) {
        throw new UnauthorizedError('User no longer exists or is inactive');
    }

    req.user = user;
    return next();
};

// Use after `protect`. An admin role alone is not sufficient: the account must
// also be verified and its email must still be present in ADMIN_EMAILS.
const require_admin = (req, res, next) => {
    if (!req.user) {
        throw new UnauthorizedError('Authentication required');
    }

    const allowed =
        req.user.role === 'admin' &&
        req.user.isEmailVerified === true &&
        is_admin_email(req.user.email);

    if (!allowed) {
        throw new ForbiddenError('Admin access required');
    }

    return next();
};

// Generic role guard for routes that need a role but not the admin allow-list.
const restrictTo = (...roles) => (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
        throw new ForbiddenError('You do not have permission to perform this action');
    }
    return next();
};

module.exports = { protect, require_admin, restrictTo };