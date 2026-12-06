const { create_rate_limiter } = require('../src/middlewares/rate-limit-middleware');
const { TooManyRequestsError } = require('../src/utils/errors');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const makeRequest = (limiter, req) => {
    const res = { set: jest.fn() };
    const next = jest.fn();
    return { res, next, call: () => limiter(req, res, next) };
};

describe('create_rate_limiter', () => {
    it('lets a user through up to the limit', () => {
        const limiter = create_rate_limiter({ windowMs: 60_000, max: 3, message: 'Slow down.' });
        const req = { user: { _id: 'u1' } };

        for (let i = 0; i < 3; i += 1) {
            const { next, call } = makeRequest(limiter, req);
            call();
            expect(next).toHaveBeenCalledTimes(1);
        }
    });

    it('throws TooManyRequestsError (429) on the next call and sets Retry-After', () => {
        const limiter = create_rate_limiter({ windowMs: 60_000, max: 2, message: 'Slow down.' });
        const req = { user: { _id: 'u1' } };
        makeRequest(limiter, req).call();
        makeRequest(limiter, req).call();

        const { res, next, call } = makeRequest(limiter, req);

        expect(call).toThrow(TooManyRequestsError);
        expect(call).toThrow(/Slow down\. Try again in \d+ seconds\./);
        expect(next).not.toHaveBeenCalled();

        const [header, value] = res.set.mock.calls[0];
        expect(header).toBe('Retry-After');
        expect(Number(value)).toBeGreaterThanOrEqual(1);
        expect(Number(value)).toBeLessThanOrEqual(60);

        try {
            call();
        } catch (error) {
            expect(error.statusCode).toBe(429);
        }
    });

    it('counts every user separately', () => {
        const limiter = create_rate_limiter({ windowMs: 60_000, max: 1, message: 'Slow down.' });
        makeRequest(limiter, { user: { _id: 'u1' } }).call();

        const blocked = makeRequest(limiter, { user: { _id: 'u1' } });
        expect(blocked.call).toThrow(TooManyRequestsError);

        const other = makeRequest(limiter, { user: { _id: 'u2' } });
        other.call();
        expect(other.next).toHaveBeenCalledTimes(1);
    });

    it('supports a custom key for protecting unauthenticated auth endpoints', () => {
        const limiter = create_rate_limiter({
            windowMs: 60_000,
            max: 1,
            message: 'Too many auth attempts.',
            keyGenerator: (req) => `${req.ip}:${req.body.email}`,
        });

        limiter({ ip: '1.2.3.4', body: { email: 'one@example.com' } }, { set: jest.fn() }, jest.fn());

        expect(() =>
            limiter(
                { ip: '1.2.3.4', body: { email: 'one@example.com' } },
                { set: jest.fn() },
                jest.fn()
            )
        ).toThrow(TooManyRequestsError);

        expect(() =>
            limiter(
                { ip: '1.2.3.4', body: { email: 'two@example.com' } },
                { set: jest.fn() },
                jest.fn()
            )
        ).not.toThrow();
    });

    it('falls back to the IP address when there is no signed-in user', () => {
        const limiter = create_rate_limiter({ windowMs: 60_000, max: 1, message: 'Slow down.' });
        makeRequest(limiter, { ip: '1.2.3.4' }).call();

        expect(makeRequest(limiter, { ip: '1.2.3.4' }).call).toThrow(TooManyRequestsError);

        const other = makeRequest(limiter, { ip: '5.6.7.8' });
        other.call();
        expect(other.next).toHaveBeenCalledTimes(1);
    });

    it('lets the user back in once the window has passed (sliding window)', async () => {
        const limiter = create_rate_limiter({ windowMs: 100, max: 1, message: 'Slow down.' });
        const req = { user: { _id: 'u1' } };
        makeRequest(limiter, req).call();
        expect(makeRequest(limiter, req).call).toThrow(TooManyRequestsError);

        await sleep(160);

        const { next, call } = makeRequest(limiter, req);
        call();
        expect(next).toHaveBeenCalledTimes(1);
    });

    it('does not extend the lock-out when a blocked user keeps hammering', async () => {
        const limiter = create_rate_limiter({ windowMs: 150, max: 1, message: 'Slow down.' });
        const req = { user: { _id: 'u1' } };
        makeRequest(limiter, req).call();

        for (let i = 0; i < 5; i += 1) {
            expect(makeRequest(limiter, req).call).toThrow(TooManyRequestsError);
        }

        await sleep(220); // only the first (allowed) request counted, so the window has fully expired

        const { next, call } = makeRequest(limiter, req);
        call();
        expect(next).toHaveBeenCalledTimes(1);
    });
});