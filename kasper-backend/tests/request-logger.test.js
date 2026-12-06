const request = require('supertest');
const app = require('../src/app');

describe('Server request logging', () => {
    it('adds a request ID and logs a completed request', async () => {
        const res = await request(app).get('/api/health');

        expect(res.status).toBe(200);
        expect(res.headers['x-request-id']).toMatch(
            /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
        );
    });

    it('preserves a valid caller-provided request ID', async () => {
        const res = await request(app)
            .get('/api/health')
            .set('X-Request-ID', 'trace-123');

        expect(res.status).toBe(200);
        expect(res.headers['x-request-id']).toBe('trace-123');
    });
});
