const crypto = require('crypto');
const request = require('supertest');
const jwt = require('jsonwebtoken');

// mock email 3shan n test mn gher ma yeb3at email 7a2e2y 
jest.mock('../src/services/mail-service');

const app = require('../src/app');
const { User } = require('../src/models/User');
const { send_verification_email } = require('../src/services/mail-service');

const credentials = {
    name: 'Test User',
    email: 'test@kasper.dev',
    password: 'Passw0rd!123',
    college: 'Computers & AI',
    department: 'Computer Science',
};

const INVALID_CODE_MESSAGE = 'Invalid or expired verification code';
const RESEND_MESSAGE =
    'If this account is awaiting verification, a new code has been sent';

const register = (body = credentials) =>
    request(app).post('/api/auth/register').send(body);

const verify = (body) =>
    request(app).post('/api/auth/verify-email').send(body);

const resend = (email) =>
    request(app).post('/api/auth/resend-code').send({ email });

const login = (email, password) =>
    request(app).post('/api/auth/login').send({ email, password });

//ha nb3rf el code elly etb3at mn el mock 3shan n test beha.
const get_last_sent_code = () => {
    const { calls } = send_verification_email.mock;

    if (calls.length === 0) {
        throw new Error('No verification email was generated');
    }

    return calls[calls.length - 1][1];
};

const get_wrong_code = () =>
    get_last_sent_code() === '000000' ? '000001' : '000000';

// hngrb n8le el cooldown 3shan n test el resend code functionality mn gher ma nstanna.
const skip_cooldown = (email = credentials.email) =>
    User.updateOne(
        { email },
        { verificationSentAt: new Date(Date.now() - 2 * 60 * 1000) }
    );

describe('email verification: additional coverage', () => {
    //  kol test hyb2a 3ndo user gdyd 3shan n test el verification functionality mn gher ma y2asar 3la el tests el tanyeen.
    beforeEach(async () => {
        jest.clearAllMocks();

        const response = await register();
        expect(response.status).toBe(201);
        expect(send_verification_email).toHaveBeenCalledTimes(1);
    });

    // -----------------------------------------------------------------------
    //  hntest el code elly etb3at w elly et5zn 3la el user mn gher ma nstanna 10 d2aye2
    // -----------------------------------------------------------------------
    describe('code generation and storage', () => {
        it('sends a 6-digit code with the user name and 10-minute TTL', () => {
            expect(send_verification_email).toHaveBeenCalledWith(
                credentials.email,
                expect.stringMatching(/^\d{6}$/),
                credentials.name,
                10
            );
        });

        it('normalizes the email before storing it and sending the verification code', async () => {
            //  hn delete el user elly et3ml by foreach 3shan n test el email normalization
            await User.deleteOne({ email: credentials.email });

            const mixedCaseEmail = `  ${credentials.email.toUpperCase()}  `;
            const response = await register({
                ...credentials,
                email: mixedCaseEmail,
            });

            expect(response.status).toBe(201);
            expect(response.body.data.email).toBe(credentials.email);

            const user = await User.findOne({ email: credentials.email });
            expect(user).not.toBeNull();
            expect(user.email).toBe(credentials.email);

            expect(send_verification_email).toHaveBeenLastCalledWith(
                credentials.email,
                expect.stringMatching(/^\d{6}$/),
                credentials.name,
                10
            );
        });

        it('stores an HMAC of "email:code" (bound to the email), not the plain code', async () => {
            const code = get_last_sent_code();

            const user = await User.findOne({
                email: credentials.email,
            }).select('+verificationCodeHash');

            const expected = crypto
                .createHmac('sha256', process.env.JWT_SECRET)
                .update(`${credentials.email}:${code}`)
                .digest('hex');

            expect(user.verificationCodeHash).toBe(expected);
            expect(user.verificationCodeHash).not.toBe(code);
        });

        it('sets the expiry about 10 minutes from now', async () => {
            const user = await User.findOne({
                email: credentials.email,
            }).select('+verificationExpiresAt');

            const ttl_ms = user.verificationExpiresAt.getTime() - Date.now();
            expect(ttl_ms).toBeGreaterThan(9 * 60 * 1000);
            expect(ttl_ms).toBeLessThanOrEqual(10 * 60 * 1000);
        });
    });

    // -----------------------------------------------------------------------
    // 3dd el m7owalat w el enth2 
    // -----------------------------------------------------------------------
    describe('attempt and expiry boundaries', () => {
        it('still accepts the correct code as the 5th attempt (after four wrong ones)', async () => {
            const code = get_last_sent_code();

            for (let attempt = 0; attempt < 4; attempt += 1) {
                const response = await verify({
                    email: credentials.email,
                    code: get_wrong_code(),
                });
                expect(response.status).toBe(400);
            }

            const response = await verify({ email: credentials.email, code });
            expect(response.status).toBe(200);

            const user = await User.findOne({
                email: credentials.email,
            }).select('+verificationAttempts');
            expect(user.isEmailVerified).toBe(true);
            expect(user.verificationAttempts).toBe(0);
        });

        it('accepts a code that is about to expire but is still valid', async () => {
            await User.updateOne(
                { email: credentials.email },
                { verificationExpiresAt: new Date(Date.now() + 60 * 1000) }
            );

            const response = await verify({
                email: credentials.email,
                code: get_last_sent_code(),
            });

            expect(response.status).toBe(200);
        });

        it('keeps the user unverified and does not count an attempt when the code is expired', async () => {
            await User.updateOne(
                { email: credentials.email },
                { verificationExpiresAt: new Date(Date.now() - 1000) }
            );

            const response = await verify({
                email: credentials.email,
                code: get_last_sent_code(),
            });
            expect(response.status).toBe(400);

            const user = await User.findOne({
                email: credentials.email,
            }).select('+verificationAttempts');
            expect(user.isEmailVerified).toBe(false);
            expect(user.verificationAttempts).toBe(0);
        });

        it('caps failed attempts at 5 even under concurrent requests', async () => {
            const code = get_last_sent_code();
            const wrong = get_wrong_code();

            const responses = await Promise.all(
                Array.from({ length: 20 }, () =>
                    verify({ email: credentials.email, code: wrong })
                )
            );
            responses.forEach((response) => {
                expect(response.status).toBe(400);
                expect(response.body.message).toBe(INVALID_CODE_MESSAGE);
            });

            const user = await User.findOne({
                email: credentials.email,
            }).select('+verificationAttempts');
            expect(user.verificationAttempts).toBe(5);

            const afterLock = await verify({ email: credentials.email, code });
            expect(afterLock.status).toBe(400);
        });
    });

    // -----------------------------------------------------------------------
    // Security 
    // -----------------------------------------------------------------------
    describe('security', () => {
        it("rejects another user's valid code", async () => {
            const firstCode = get_last_sent_code();

            let otherCode;

            // Generate a second user's code; retry if the random 6-digit codes collide.
            for (let attempt = 0; attempt < 10; attempt += 1) {
                const registerOther = await register({
                    ...credentials,
                    name: 'Other User',
                    email: `other-${attempt}@kasper.dev`,
                });
                expect(registerOther.status).toBe(201);

                otherCode = get_last_sent_code();
                if (otherCode !== firstCode) break;
            }

            expect(otherCode).not.toBe(firstCode);

            const response = await verify({
                email: credentials.email,
                code: otherCode,
            });

            expect(response.status).toBe(400);
            expect(response.body.message).toBe(INVALID_CODE_MESSAGE);

            const user = await User.findOne({ email: credentials.email });
            expect(user.isEmailVerified).toBe(false);
        });

        it('returns identical responses for unknown email, wrong code, expired code and deactivated user', async () => {
            const code = get_last_sent_code();

            const unknown = await verify({
                email: 'unknown@kasper.dev',
                code: '123456',
            });

            const wrongCode = await verify({
                email: credentials.email,
                code: get_wrong_code(),
            });

            await User.updateOne(
                { email: credentials.email },
                { verificationExpiresAt: new Date(Date.now() - 1000) }
            );
            const expired = await verify({ email: credentials.email, code });

            // Keep the code valid so this request isolates the inactive-user condition.
            await User.updateOne(
                { email: credentials.email },
                {
                    isActive: false,
                    verificationExpiresAt: new Date(Date.now() + 5 * 60 * 1000),
                }
            );
            const deactivated = await verify({
                email: credentials.email,
                code,
            });

            [wrongCode, expired, deactivated].forEach((response) => {
                expect(response.status).toBe(unknown.status);
                expect(response.body).toEqual(unknown.body);
            });
        });

        it('returns a JWT for the verified user that expires after JWT_EXPIRES_IN', async () => {
            const response = await verify({
                email: credentials.email,
                code: get_last_sent_code(),
            });
            expect(response.status).toBe(200);

            const { token } = response.body.data;
            const user = await User.findOne({ email: credentials.email });
            const decoded = jwt.verify(token, process.env.JWT_SECRET);

            expect(decoded.id).toBe(String(user._id));
            expect(decoded.exp - decoded.iat).toBe(60 * 60); // '1h' from tests/setup.js
            expect(decoded).not.toHaveProperty('password');
        });

        it('returns exactly the public user fields and a student role', async () => {
            const response = await verify({
                email: credentials.email,
                code: get_last_sent_code(),
            });

            expect(response.status).toBe(200);
            expect(response.body.data.user).toEqual({
                id: expect.any(String),
                name: credentials.name,
                email: credentials.email,
                role: 'student',
                college: credentials.college,
                department: credentials.department,
            });
        });
    });

    // -----------------------------------------------------------------------
    // Input validation 
    // -----------------------------------------------------------------------
    describe('input validation', () => {
        it.each([
            ['email and code are null', { email: null, code: null }],
            ['email and code are empty strings', { email: '', code: '' }],
        ])('returns 400 when %s', async (_description, body) => {
            const response = await verify(body);

            expect(response.status).toBe(400);
            expect(response.body.message).toBe('Please provide email and code');
        });

        it('returns 400 when the email is only whitespace', async () => {
            const response = await verify({ email: '   ', code: '123456' });

            expect(response.status).toBe(400);
            expect(response.body.status).toBe('fail');
        });

        it.each([
            ['email is an array', { email: [credentials.email], code: '123456' }],
            ['code is an array', { email: credentials.email, code: ['123456'] }],
            ['email is a boolean', { email: true, code: '123456' }],
            ['code is a boolean', { email: credentials.email, code: true }],
        ])('rejects non-string input when %s', async (_description, body) => {
            const response = await verify(body);

            expect(response.status).toBe(400);
            expect(response.body.message).toBe(
                'email and code must be strings'
            );
        });

        it.each([
            ['Arabic-Indic digits', '١٢٣٤٥٦'],
            ['full-width digits', '１２３４５６'],
            ['a decimal point', '1.2345'],
            ['a leading plus sign', '+12345'],
            ['a hex prefix', '0x1234'],
            ['exponent notation', '1e5000'],
            ['a trailing newline', '123456\n'],
        ])('rejects a code with %s', async (_description, code) => {
            const response = await verify({ email: credentials.email, code });

            expect(response.status).toBe(400);
            expect(response.body.message).toBe(INVALID_CODE_MESSAGE);
        });

        it('rejects very long fields without crashing', async () => {
            const response = await verify({
                email: `${'a'.repeat(10000)}@kasper.dev`,
                code: '1'.repeat(10000),
            });

            expect(response.status).toBe(400);
        });

        it.each(['get', 'put', 'patch', 'delete'])(
            'does not expose the endpoint through %s (404)',
            async (method) => {
                const response = await request(app)[method](
                    '/api/auth/verify-email'
                );

                expect(response.status).toBe(404);
                expect(response.body.status).toBe('fail');
            }
        );
    });

    // -----------------------------------------------------------------------
    // Full flow: register -> login blocked -> verify -> login works
    // -----------------------------------------------------------------------
    describe('registration to login flow', () => {
        it('blocks login until the email is verified, then allows it', async () => {
            const before = await login(credentials.email, credentials.password);
            expect(before.status).toBe(403);
            expect(before.body.code).toBe('EMAIL_NOT_VERIFIED');
            expect(before.body.data).toBeUndefined();

            // Login during the cooldown must not invalidate the registration code.
            const verification = await verify({
                email: credentials.email,
                code: get_last_sent_code(),
            });
            expect(verification.status).toBe(200);

            const after = await login(credentials.email, credentials.password);
            expect(after.status).toBe(200);
            expect(after.body.data.token).toEqual(expect.any(String));
        });
    });

    // -----------------------------------------------------------------------
    // POST /api/auth/resend-code
    // -----------------------------------------------------------------------
    describe('resend-code', () => {
        it('invalidates the previous code and accepts the new one', async () => {
            const oldCode = get_last_sent_code();

            await skip_cooldown();
            const resendResponse = await resend(credentials.email);
            expect(resendResponse.status).toBe(200);
            expect(resendResponse.body.message).toBe(RESEND_MESSAGE);

            let newCode = get_last_sent_code();

            // Ensure the replacement code differs from the previous one.
            for (let attempt = 0; newCode === oldCode && attempt < 10; attempt += 1) {
                await skip_cooldown();
                const retryResponse = await resend(credentials.email);
                expect(retryResponse.status).toBe(200);
                newCode = get_last_sent_code();
            }

            expect(newCode).not.toBe(oldCode);

            const oldResponse = await verify({
                email: credentials.email,
                code: oldCode,
            });
            expect(oldResponse.status).toBe(400);
            expect(oldResponse.body.message).toBe(INVALID_CODE_MESSAGE);

            const newResponse = await verify({
                email: credentials.email,
                code: newCode,
            });
            expect(newResponse.status).toBe(200);
        });

        it('lets a locked-out user recover with a fresh code', async () => {
            const oldCode = get_last_sent_code();

            for (let attempt = 0; attempt < 5; attempt += 1) {
                await verify({
                    email: credentials.email,
                    code: get_wrong_code(),
                });
            }

            const locked = await verify({
                email: credentials.email,
                code: oldCode,
            });
            expect(locked.status).toBe(400);

            await skip_cooldown();
            expect((await resend(credentials.email)).status).toBe(200);

            const user = await User.findOne({
                email: credentials.email,
            }).select('+verificationAttempts');
            expect(user.verificationAttempts).toBe(0);

            const recovered = await verify({
                email: credentials.email,
                code: get_last_sent_code(),
            });
            expect(recovered.status).toBe(200);
        });

        it('gives the same answer for pending, unknown and already verified accounts', async () => {
            await skip_cooldown();

            const pending = await resend(credentials.email);
            const unknown = await resend('nobody@kasper.dev');

            const verification = await verify({
                email: credentials.email,
                code: get_last_sent_code(),
            });
            expect(verification.status).toBe(200);
            const verified = await resend(credentials.email);

            [unknown, verified].forEach((response) => {
                expect(response.status).toBe(pending.status);
                expect(response.body).toEqual(pending.body);
            });
        });
    });

    // -----------------------------------------------------------------------
    //  elly et3ml 3shan n test el gaps elly mwgoda fl code w elly m7tagin n fixhom
    // -----------------------------------------------------------------------
    describe('known gaps (fail until fixed)', () => {
        it('returns the same generic response for a pending and unknown email during cooldown', async () => {
            // Right after registration the account is still inside the cooldown.
            const pending = await resend(credentials.email);
            const unknown = await resend('nobody@kasper.dev');

            expect(pending.status).toBe(unknown.status);
            expect(pending.body).toEqual(unknown.body);
        });

        it('returns 413 (not 500) when the JSON body is over the size limit', async () => {
            const errorSpy = jest
                .spyOn(console, 'error')
                .mockImplementation(() => {});

            try {
                const response = await verify({
                    email: credentials.email,
                    code: '1'.repeat(200 * 1024),
                });

                expect(response.status).toBe(413);
            } finally {
                errorSpy.mockRestore();
            }
        });
    });
});
