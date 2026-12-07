const express = require('express');
const cors = require('cors');
const request = require('supertest');
const app = require('../src/app');
const {
    get_allowed_origins,
    get_trust_proxy_hops,
} = require('../src/config/environment');

describe('CORS policy', () => {
    const originalEnv = process.env;

    beforeEach(() => {
        process.env = { ...originalEnv };
        process.env.NODE_ENV = 'test';
        delete process.env.CORS_ORIGIN;
        delete process.env.FRONTEND_URL;
    });

    afterEach(() => {
        process.env = originalEnv;
    });

    it('allows requests with no Origin header', async () => {
        const res = await request(app).get('/api/health');
        expect(res.status).toBe(200);
    });

    it('echoes an allowed exact origin', async () => {
        process.env.CORS_ORIGIN = 'https://allowed.example.com';
        const res = await request(app)
            .get('/api/health')
            .set('Origin', 'https://allowed.example.com');
        expect(res.headers['access-control-allow-origin']).toBe('https://allowed.example.com');
    });

    it('does not echo a disallowed origin', async () => {
        process.env.CORS_ORIGIN = 'https://allowed.example.com';
        const res = await request(app)
            .get('/api/health')
            .set('Origin', 'https://blocked.example.com');
        expect(res.headers).not.toHaveProperty('access-control-allow-origin');
    });

    it('denies cross-origin requests in production with an empty allow-list', async () => {
        process.env.NODE_ENV = 'production';
        const res = await request(app)
            .get('/api/health')
            .set('Origin', 'https://blocked.example.com');
        expect(res.headers).not.toHaveProperty('access-control-allow-origin');
    });

    it('allows only localhost:5173 with an empty allow-list outside production', async () => {
        const allowed = await request(app)
            .get('/api/health')
            .set('Origin', 'http://localhost:5173');
        expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');

        const blocked = await request(app)
            .get('/api/health')
            .set('Origin', 'https://blocked.example.com');
        expect(blocked.headers).not.toHaveProperty('access-control-allow-origin');
    });

    it('never sets Access-Control-Allow-Credentials', async () => {
        process.env.CORS_ORIGIN = 'https://allowed.example.com';
        const res = await request(app)
            .get('/api/health')
            .set('Origin', 'https://allowed.example.com');
        expect(res.headers).not.toHaveProperty('access-control-allow-credentials');
    });

    it('parses and de-duplicates the allow-list lazily', () => {
        process.env.CORS_ORIGIN = 'https://one.example.com, https://two.example.com';
        process.env.FRONTEND_URL = 'https://one.example.com';
        expect(get_allowed_origins()).toEqual([
            'https://one.example.com',
            'https://two.example.com',
        ]);
    });
});

describe('Trust proxy hops', () => {
    const originalEnv = process.env;

    beforeEach(() => {
        process.env = { ...originalEnv };
    });

    afterEach(() => {
        process.env = originalEnv;
    });

    it('uses the X-Forwarded-For client IP with one hop', async () => {
        process.env.NODE_ENV = 'production';
        process.env.TRUST_PROXY_HOPS = '1';

        const tinyApp = express();
        tinyApp.set('trust proxy', get_trust_proxy_hops());
        tinyApp.get('/ip', (req, res) => res.json({ ip: req.ip }));

        const res = await request(tinyApp)
            .get('/ip')
            .set('X-Forwarded-For', '203.0.113.9');
        expect(res.body.ip).toBe('203.0.113.9');
    });

    it('ignores X-Forwarded-For with zero hops', async () => {
        process.env.NODE_ENV = 'test';
        process.env.TRUST_PROXY_HOPS = '0';

        const tinyApp = express();
        tinyApp.set('trust proxy', get_trust_proxy_hops());
        tinyApp.get('/ip', (req, res) => res.json({ ip: req.ip }));

        const res = await request(tinyApp)
            .get('/ip')
            .set('X-Forwarded-For', '203.0.113.9');
        expect(res.body.ip).not.toBe('203.0.113.9');
    });
});
