describe('Production environment validation', () => {
    const originalEnv = process.env;

    beforeEach(() => {
        jest.resetModules();
        process.env = { ...originalEnv };
    });

    afterEach(() => {
        process.env = originalEnv;
    });

    const set_valid_production_env = () => {
        process.env.NODE_ENV = 'production';
        process.env.MONGO_URI = 'mongodb+srv://user:pass@cluster.example.mongodb.net/kasper';
        process.env.JWT_SECRET = 'a'.repeat(32);
        process.env.AWS_REGION = 'eu-west-1';
        process.env.AWS_S3_BUCKET = 'kasper-production';
        process.env.FRONTEND_URL = 'https://kasper.example.com';
        process.env.CORS_ORIGIN = 'https://kasper.example.com';
        process.env.TRUST_PROXY_HOPS = '1';
        delete process.env.S3_ENDPOINT;
        delete process.env.AWS_S3_ENDPOINT;
        delete process.env.AWS_ACCESS_KEY_ID;
        delete process.env.AWS_SECRET_ACCESS_KEY;
    };

    it('accepts a complete production configuration', () => {
        set_valid_production_env();
        jest.resetModules();
        const { validate_environment } = require('../src/config/environment');
        expect(() => validate_environment()).not.toThrow();
    });

    it.each([
        ['missing JWT_SECRET', 'JWT_SECRET', undefined, 'JWT_SECRET'],
        ['placeholder JWT_SECRET', 'JWT_SECRET', 'change_me_to_a_long_random_string', 'JWT_SECRET'],
        ['short JWT_SECRET', 'JWT_SECRET', 'short', 'JWT_SECRET'],
        ['missing MONGO_URI', 'MONGO_URI', undefined, 'MONGO_URI'],
        ['localhost MONGO_URI', 'MONGO_URI', 'mongodb://localhost:27017/kasper', 'MONGO_URI'],
        ['127.0.0.1 MONGO_URI', 'MONGO_URI', 'mongodb://127.0.0.1:27017/kasper', 'MONGO_URI'],
        ['empty CORS allow-list', 'CORS', '', 'CORS_ORIGIN or FRONTEND_URL'],
        ['S3_ENDPOINT set', 'S3_ENDPOINT', 'http://localhost:4567', 'S3_ENDPOINT'],
        ['AWS_S3_ENDPOINT set', 'AWS_S3_ENDPOINT', 'http://localhost:4567', 'S3_ENDPOINT'],
        ['test AWS access key', 'AWS_ACCESS_KEY_ID', 'test', 'AWS_ACCESS_KEY_ID'],
        ['missing S3 bucket', 'AWS_S3_BUCKET', undefined, 'AWS_S3_BUCKET'],
        ['missing AWS region', 'AWS_REGION', undefined, 'AWS_REGION'],
        ['invalid trust proxy', 'TRUST_PROXY_HOPS', '*', 'TRUST_PROXY_HOPS'],
    ])('fails production for %s', (_label, variable, value, expectedName) => {
        set_valid_production_env();
        if (variable === 'CORS') {
            process.env.CORS_ORIGIN = '';
            process.env.FRONTEND_URL = '';
        } else if (value === undefined) {
            delete process.env[variable];
        } else {
            process.env[variable] = value;
        }
        jest.resetModules();
        const { validate_environment } = require('../src/config/environment');
        expect(() => validate_environment()).toThrow(expectedName);
    });

    it('allows development without production-only variables', () => {
        process.env.NODE_ENV = 'development';
        delete process.env.MONGO_URI;
        delete process.env.JWT_SECRET;
        const { validate_environment } = require('../src/config/environment');
        expect(() => validate_environment()).not.toThrow();
    });

    it('configures S3 for real AWS when no custom endpoint is set', () => {
        process.env.AWS_REGION = 'eu-west-1';
        process.env.AWS_S3_BUCKET = 'kasper-production';
        delete process.env.AWS_S3_ENDPOINT;
        jest.resetModules();
        const { s3, getBucket } = require('../src/config/s3');
        expect(getBucket()).toBe('kasper-production');
        expect(s3.config.forcePathStyle).toBe(false);
    });

    it('uses path-style S3 only for an explicit custom endpoint', () => {
        process.env.AWS_REGION = 'us-east-1';
        process.env.AWS_S3_ENDPOINT = 'http://localhost:4567';
        jest.resetModules();
        const { s3 } = require('../src/config/s3');
        expect(s3.config.forcePathStyle).toBe(true);
    });

    it.each([
        [undefined, 8000],
        ['8000', 8000],
        ['5000', 5000],
        ['999', 8000],
        ['60001', 8000],
        ['abc', 8000],
    ])('parses SHUTDOWN_TIMEOUT_MS=%s as %i', (value, expected) => {
        if (value === undefined) delete process.env.SHUTDOWN_TIMEOUT_MS;
        else process.env.SHUTDOWN_TIMEOUT_MS = value;
        jest.resetModules();
        const { get_shutdown_timeout_ms } = require('../src/server');
        expect(get_shutdown_timeout_ms()).toBe(expected);
    });
});
