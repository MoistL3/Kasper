const { randomUUID } = require('crypto');
const jwt = require('jsonwebtoken');
const { User } = require('../src/models/User');

/**
 * Creates a verified test user and a bearer token for protected API tests.
 * Pass an overrides object to customize any User fields for a test case.
 *
 * Returns { user, token, authorization }.
 */
const createUser = async (overrides = {}) => {
    const user = await User.create({
        name: 'Test User',
        email: `test-${randomUUID()}@kasper.dev`,
        password: 'Passw0rd!123',
        college: 'Computers & AI',
        department: 'Computer Science',
        isEmailVerified: true,
        ...overrides,
    });

    const token = jwt.sign(
        { id: String(user._id) },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || '1h' }
    );

    return {
        user,
        token,
        authorization: `Bearer ${token}`,
    };
};

module.exports = { createUser };