const get_admin_emails = () =>
    (process.env.ADMIN_EMAILS || '')
        .split(',')
        .map((email) => email.trim().toLowerCase())
        .filter(Boolean);

// Read on every call (like llm.js) because dotenv is loaded after some modules are required
const is_admin_email = (email) =>
    typeof email === 'string' && get_admin_emails().includes(email.trim().toLowerCase());

// Keeps user.role in line with the allow-list. Only a VERIFIED email can become admin.
const apply_admin_role = (user) => {
    if (user.isEmailVerified && is_admin_email(user.email)) user.role = 'admin';
    else if (user.role === 'admin') user.role = 'student';
};

module.exports = { get_admin_emails, is_admin_email, apply_admin_role };