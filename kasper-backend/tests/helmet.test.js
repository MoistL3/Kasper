const request = require('supertest');
const app = require('../src/app');

describe('Helmet security headers', () => {
    it('adds baseline HTTP security headers to API responses', async () => {
        const res = await request(app).get('/api/health');

        expect(res.status).toBe(200);
        expect(res.headers['x-content-type-options']).toBe('nosniff');
        expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
        expect(res.headers['content-security-policy']).toContain("frame-ancestors 'none'");
        expect(res.headers['referrer-policy']).toBe('no-referrer');
        expect(res.headers).not.toHaveProperty('x-powered-by');
    });

    it('reports database health from the health endpoint', async () => {
        const res = await request(app).get('/api/health');

        expect(res.status).toBe(200);
        expect(res.body.database).toBe('connected');
    });
});
