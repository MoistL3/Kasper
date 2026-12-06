const request = require('supertest');
const app = require('../src/app');

describe('Academic and health endpoints', () => {
    it('returns the public academic structure', async () => {
        const res = await request(app).get('/api/academic/structure');

        expect(res.status).toBe(200);
        expect(res.body.status).toBe('success');
        expect(res.body.data.structure).toBeInstanceOf(Object);
        expect(Object.keys(res.body.data.structure).length).toBeGreaterThan(0);
    });

    it('reports MongoDB as connected when ping succeeds', async () => {
        const res = await request(app).get('/api/health');

        expect(res.status).toBe(200);
        expect(res.body.database).toBe('connected');
    });

    it('returns helmet headers and request ID on public routes', async () => {
        const res = await request(app)
            .get('/api/academic/structure')
            .set('X-Request-ID', 'academic-ci');

        expect(res.headers['x-request-id']).toBe('academic-ci');
        expect(res.headers['x-content-type-options']).toBe('nosniff');
        expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
        expect(res.headers).not.toHaveProperty('x-powered-by');
    });
});
