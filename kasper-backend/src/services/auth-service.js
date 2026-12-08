const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { User } = require('../models/User.js');
const { Profile } = require('../models/Profile.js');
const { Schedule } = require('../models/Schedule.js');
const { Task } = require('../models/Task.js');
const { Review } = require('../models/Review.js');
const { Folder } = require('../models/Folder.js');
const { FolderFile } = require('../models/FolderFile.js');
const { PendingFolderFile } = require('../models/PendingFolderFile.js');
const { RecentActivity } = require('../models/RecentActivity.js');
const { MathConversation } = require('../models/MathConversation.js');
const { MathMessage } = require('../models/MathMessage.js');
const { is_valid_pair } = require('../config/academic-data.js');
const { send_verification_email, send_password_changed_email } = require('./mail-service.js');
const storage = require('./storage-service.js');
const { apply_admin_role, is_admin_email } = require('../config/admin.js');
const {
    BadRequestError,
    UnauthorizedError,
    ForbiddenError,
    ConflictError,
    TooManyRequestsError,
} = require('../utils/errors.js');

const CODE_TTL_MINUTES = 10;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_VERIFY_ATTEMPTS = 5;
// رسالة واحدة لكل أسباب الفشل (غلط / منتهي / محاولات خلصت / مفيش حساب) عشان مفيش تسريب معلومات
const INVALID_CODE_MESSAGE = 'Invalid or expired verification code';

const getJwtSecret = () => {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
        throw new Error('JWT_SECRET is missing in .env');
    }
    return secret;
};

const generate_token = (user_id) => {
    return jwt.sign({ id: user_id }, getJwtSecret(), {
        expiresIn: process.env.JWT_EXPIRES_IN || '1d',
    });
};

const verify_token = (token) => {
    const decoded = jwt.verify(token, getJwtSecret());
    if (typeof decoded === 'string' || !decoded.id) {
        throw new UnauthorizedError('Invalid token payload');
    }
    return decoded;
};

const to_public_user = (user) => ({
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    college: user.college,
    department: user.department,
});

// ---------- Email verification helpers ----------

// crypto.randomInt آمن تشفيريًا (Math.random مينفعش للأكواد)
const generate_code = () => String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');

// HMAC مربوط بالإيميل: حتى لو الداتابيز اتسربت، الكود مش بيتقرأ منها مباشرة
const hash_code = (email, code) =>
    crypto.createHmac('sha256', getJwtSecret()).update(`${email}:${code}`).digest('hex');

const safe_equal = (a, b) => {
    const buf_a = Buffer.from(a);
    const buf_b = Buffer.from(b);
    return buf_a.length === buf_b.length && crypto.timingSafeEqual(buf_a, buf_b);
};

// ملاحظة: الـ user لازم يكون جاي من query عملت فيها .select('+verificationSentAt')
const cooldown_left_ms = (user) => {
    if (!user.verificationSentAt) return 0;
    return Math.max(0, user.verificationSentAt.getTime() + RESEND_COOLDOWN_MS - Date.now());
};

const assert_cooldown_passed = (user) => {
    const left = cooldown_left_ms(user);
    if (left > 0) {
        throw new TooManyRequestsError(
            `Please wait ${Math.ceil(left / 1000)} seconds before requesting a new code`
        );
    }
};

// بيولّد كود جديد، يخزن الهاش، ويبعت الإيميل (الكود القديم بيبطل لأن الهاش اتغيّر)
const issue_verification_code = async (user) => {
    const code = generate_code();
    user.verificationCodeHash = hash_code(user.email, code);
    user.verificationExpiresAt = new Date(Date.now() + CODE_TTL_MINUTES * 60 * 1000);
    user.verificationAttempts = 0;
    user.verificationSentAt = new Date();
    await user.save({ validateBeforeSave: false });

    await send_verification_email(user.email, code, user.name, CODE_TTL_MINUTES);
};

// ---------- Auth flows ----------

const register_user = async ({
    name,
    email,
    password,
    college,
    department,
    accountType,
    role,
} = {}) => {
    if (!name || !email || !password) {
        throw new BadRequestError('Please provide name, email and password');
    }
    // typeof checks stop NoSQL-injection payloads like {"email": {"$gt": ""}}
    if ([name, email, password].some((v) => typeof v !== 'string')) {
        throw new BadRequestError('name, email and password must be strings');
    }
    if (
        (college !== undefined && typeof college !== 'string') ||
        (department !== undefined && typeof department !== 'string')
    ) {
        throw new BadRequestError('college and department must be strings');
    }
    if (
        (accountType !== undefined && typeof accountType !== 'string') ||
        (role !== undefined && typeof role !== 'string')
    ) {
        throw new BadRequestError('accountType and role must be strings');
    }
    // Validate the PLAIN password here: the schema's minlength only ever sees the 60-char hash
    if (password.length < 8 || password.length > 72) {
        throw new BadRequestError('Password must be between 8 and 72 characters');
    }
    const normalized_email = email.trim().toLowerCase();
    const is_admin_registration = is_admin_email(normalized_email);
    const requests_admin =
        [accountType, role].some((value) => value?.trim().toLowerCase() === 'admin');
    if (requests_admin && !is_admin_registration) {
        throw new ForbiddenError('This email is not authorized as an admin email.');
    }
    if (!is_admin_registration) {
        if (!college && !department) {
            throw new ForbiddenError('This email is not authorized as an admin email.');
        }
        if (!college || !department) {
            throw new BadRequestError('Please provide both college and department');
        }
        // الفرونت dropdown مش حماية: لازم الزوج كلية/قسم يتأكد منه هنا
        if (!is_valid_pair(college, department)) {
            throw new BadRequestError('Invalid college or department');
        }
    } else if (college && department && !is_valid_pair(college, department)) {
        throw new BadRequestError('Invalid college or department');
    }

    let user = await User.findOne({ email: normalized_email }).select('+verificationSentAt');
    if (user) {
        // "Pending" = مسجّل بس لسه ماأكدش، وفعلًا اتبعتله كود قبل كده.
        // شرط verificationSentAt بيحمي الحسابات القديمة (اللي اتعملت قبل الميزة دي) من إن حد يكتب فوقها.
        const is_pending = !user.isEmailVerified && user.verificationSentAt;
        if (!is_pending) {
            throw new ConflictError('Email is already registered');
        }
        assert_cooldown_passed(user);
    }

    const hashed_password = await bcrypt.hash(password, 12);

    if (user) {
        // حساب لسه مش متأكد: نكتب البيانات الجديدة فوقه بدل ما نقفل الإيميل على صاحبه الحقيقي
        user.name = name;
        user.password = hashed_password;
        user.role = is_admin_registration ? 'admin' : 'student';
        user.college = is_admin_registration ? undefined : college;
        user.department = is_admin_registration ? undefined : department;
        await user.save();
    } else {
        user = await User.create({
            name,
            email: normalized_email,
            password: hashed_password,
            role: is_admin_registration ? 'admin' : 'student',
            college: is_admin_registration ? undefined : college,
            department: is_admin_registration ? undefined : department,
        });
    }

    await issue_verification_code(user);

    // مفيش token هنا: الـ token بيتعمل بعد التحقق من الكود بس
    return { email: user.email, requiresVerification: true };
};

const verify_email = async ({ email, code } = {}) => {
    if (!email || !code) {
        throw new BadRequestError('Please provide email and code');
    }
    if (typeof email !== 'string' || typeof code !== 'string') {
        throw new BadRequestError('email and code must be strings');
    }
    if (!/^\d{6}$/.test(code)) {
        throw new BadRequestError(INVALID_CODE_MESSAGE);
    }

    const normalized_email = email.trim().toLowerCase();

    // خطوة واحدة ذرّية: ندوّر + نتأكد إن الكود لسه صالح والمحاولات ما خلصتش + نزوّد العدّاد.
    // لو عملناها على مرحلتين (اقرا ثم زوّد) فطلبات متزامنة كتير تتخطى حد المحاولات.
    const user = await User.findOneAndUpdate(
        {
            email: normalized_email,
            isEmailVerified: false,
            isActive: true,
            verificationCodeHash: { $ne: null },
            verificationExpiresAt: { $gt: new Date() },
            verificationAttempts: { $lt: MAX_VERIFY_ATTEMPTS },
        },
        { $inc: { verificationAttempts: 1 } },
        { new: true }
    ).select('+verificationCodeHash');

    if (!user) {
        throw new BadRequestError(INVALID_CODE_MESSAGE);
    }

    if (!safe_equal(user.verificationCodeHash, hash_code(user.email, code))) {
        throw new BadRequestError(INVALID_CODE_MESSAGE); // العدّاد زاد بالفعل فوق
    }

    user.isEmailVerified = true;
    apply_admin_role(user);
    user.verificationCodeHash = null;
    user.verificationExpiresAt = null;
    user.verificationAttempts = 0;
    await user.save({ validateBeforeSave: false });

    return { user: to_public_user(user), token: generate_token(user._id) };
};

const resend_verification_code = async ({ email } = {}) => {
    if (!email) {
        throw new BadRequestError('Please provide email');
    }
    if (typeof email !== 'string') {
        throw new BadRequestError('email must be a string');
    }

    const user = await User.findOne({
        email: email.trim().toLowerCase(),
        isEmailVerified: false,
        isActive: true,
    }).select('+verificationSentAt');

    // Keep the public response identical for pending, unknown and verified emails.
    // During the cooldown we silently skip sending another message instead of
    // returning 429, which would reveal that the address belongs to a pending account.
    if (!user || cooldown_left_ms(user) > 0) return;

    await issue_verification_code(user);
};

const login_user = async ({ email, password } = {}) => {
    if (!email || !password) {
        throw new BadRequestError('Please provide email and password');
    }
    if (typeof email !== 'string' || typeof password !== 'string') {
        throw new BadRequestError('email and password must be strings');
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() }).select(
        '+password +verificationSentAt'
    );
    const valid_password = user && (await bcrypt.compare(password, user.password));
    if (!valid_password || !user.isActive) {
        throw new UnauthorizedError('Invalid email or password');
    }

    if (!user.isEmailVerified) {
        // الباسورد صح بس الإيميل مش متأكد: نبعتله كود جديد (لو الـ cooldown عدّى) ونوجّه الفرونت لصفحة التحقق
        if (cooldown_left_ms(user) === 0) {
            await issue_verification_code(user).catch((e) =>
                console.error('Could not send verification email:', e)
            );
        }
        throw new ForbiddenError('Please verify your email before signing in', 'EMAIL_NOT_VERIFIED');
    }

    apply_admin_role(user);                 // <-- جديد
    user.lastLoginAt = new Date();
    await user.save({ validateBeforeSave: false }); // password here is the hash; skip re-validation

    return { user: to_public_user(user), token: generate_token(user._id) };
};

const change_password = async (user_id, { currentPassword, newPassword } = {}) => {
    if (!currentPassword || !newPassword) {
        throw new BadRequestError('Please provide your current and new passwords');
    }
    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
        throw new BadRequestError('Passwords must be strings');
    }
    if (newPassword.length < 8 || newPassword.length > 72) {
        throw new BadRequestError('Password must be between 8 and 72 characters');
    }

    const user = await User.findById(user_id).select('+password');
    if (!user || !user.isActive) {
        throw new UnauthorizedError('User no longer exists or is inactive');
    }
    if (user.role === 'admin') {
        throw new ForbiddenError('Student account action only');
    }

    const valid_password = await bcrypt.compare(currentPassword, user.password);
    if (!valid_password) {
        throw new UnauthorizedError('The current password is incorrect');
    }
    if (await bcrypt.compare(newPassword, user.password)) {
        throw new BadRequestError('The new password must be different from the current password');
    }

    user.password = await bcrypt.hash(newPassword, 12);
    await user.save({ validateBeforeSave: false });

    if (typeof send_password_changed_email === 'function') {
        await Promise.resolve(send_password_changed_email(user.email, user.name)).catch((error) =>
            console.error('Could not send password-changed email:', error)
        );
    }
    return { message: 'Password changed successfully' };
};

const delete_account = async (user_id, { password } = {}) => {
    if (!password || typeof password !== 'string') {
        throw new BadRequestError('Please provide your current password');
    }

    const user = await User.findById(user_id).select('+password');
    if (!user || !user.isActive) {
        throw new UnauthorizedError('User no longer exists or is inactive');
    }
    if (user.role === 'admin') {
        throw new ForbiddenError('Student account action only');
    }
    if (!(await bcrypt.compare(password, user.password))) {
        throw new UnauthorizedError('The current password is incorrect');
    }

    const [profile, schedule, folderFiles, mathMessages] = await Promise.all([
        Profile.findOne({ user: user_id }).select('avatar'),
        Schedule.findOne({ user: user_id }).select('image'),
        FolderFile.find({ user: user_id }).select('key'),
        MathMessage.find({ user: user_id }).select('images'),
    ]);
    const storageKeys = [
        profile?.avatar?.key,
        schedule?.image?.key,
        ...folderFiles.map((file) => file.key),
        ...mathMessages.flatMap((message) =>
            (message.images ?? []).filter((image) => !String(image).startsWith('data:image/'))
        ),
    ].filter(Boolean);

    await Promise.all([
        Profile.deleteMany({ user: user_id }),
        Schedule.deleteMany({ user: user_id }),
        Task.deleteMany({ user: user_id }),
        Review.deleteMany({ user: user_id }),
        FolderFile.deleteMany({ user: user_id }),
        PendingFolderFile.deleteMany({ user: user_id }),
        Folder.deleteMany({ user: user_id }),
        RecentActivity.deleteMany({ user: user_id }),
        MathMessage.deleteMany({ user: user_id }),
        MathConversation.deleteMany({ user: user_id }),
    ]);
    await User.deleteOne({ _id: user_id });

    const results = await Promise.allSettled(storageKeys.map((key) => storage.delete_object(key)));
    results.forEach((result) => {
        if (result.status === 'rejected') console.error('Account storage cleanup failed:', result.reason);
    });
    return { message: 'Account deleted successfully' };
};

module.exports = {
    register_user,
    verify_email,
    resend_verification_code,
    login_user,
    verify_token,
    change_password,
    delete_account,
};