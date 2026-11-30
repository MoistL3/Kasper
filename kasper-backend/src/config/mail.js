const nodemailer = require('nodemailer');

let transporter;

// lazy: بنعمله أول استخدام، بعد ما dotenv يكون حمّل المتغيرات
const getTransporter = () => {
    if (!transporter) {
        const user = process.env.SMTP_USER;
        const secure = process.env.SMTP_SECURE === 'true'; // true لبورت 465 فقط
        transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST || '127.0.0.1',
            port: Number(process.env.SMTP_PORT) || 1025,
            secure,
            // لو في auth (سيرفر حقيقي) نجبر STARTTLS على 587 عشان الباسورد ميتبعتش plain
            requireTLS: Boolean(user) && !secure,
            auth: user ? { user, pass: process.env.SMTP_PASS } : undefined, // Mailpit مش محتاج auth
            connectionTimeout: 5000,
            greetingTimeout: 5000,
            socketTimeout: 10000,
        });
    }
    return transporter;
};

const getFrom = () => process.env.MAIL_FROM || 'Kasper <no-reply@kasper.dev>';

module.exports = { getTransporter, getFrom };