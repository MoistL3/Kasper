const jwt = require('jsonwebtoken');
const { User } = require('../src/models/User');

// A verified user plus a ready-to-use "Authorization" header value
const createUser = async (overrides = {}) => {
    const user = await User.create({
        name: 'Test User',
        email: `user-${Math.random().toString(16).slice(2)}@kasper.dev`,
        password: 'Passw0rd!123',
        college: 'Computers & AI',
        department: 'Computer Science',
        isEmailVerified: true,
        ...overrides,
    });

    const token = jwt.sign({ id: String(user._id) }, process.env.JWT_SECRET, { expiresIn: '1h' });

    return { user, token, authorization: `Bearer ${token}` };
};

module.exports = { createUser };