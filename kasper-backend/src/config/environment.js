const { write_log } = require('../middlewares/request-logger.js');

const get_allowed_origins = () =>
    [process.env.CORS_ORIGIN, process.env.FRONTEND_URL]
        .filter(Boolean)
        .flatMap((value) => value.split(','))
        .map((value) => value.trim())
        .filter(Boolean)
        .filter((value, index, values) => values.indexOf(value) === index);

const get_trust_proxy_hops = () => {
    const raw = process.env.TRUST_PROXY_HOPS;
    const fallback = process.env.NODE_ENV === 'production' ? 1 : 0;
    if (raw === undefined || raw === null || String(raw).trim() === '') return fallback;
    if (!/^\d+$/.test(String(raw).trim())) return fallback;
    return Number.parseInt(String(raw).trim(), 10);
};

const validate_trust_proxy_hops = () => {
    const raw = process.env.TRUST_PROXY_HOPS;
    if (raw === undefined || raw === null || String(raw).trim() === '') return null;
    const value = String(raw).trim();
    if (!/^\d+$/.test(value)) {
        return 'TRUST_PROXY_HOPS: must be a non-negative integer';
    }
    if (Number.parseInt(value, 10) < 0) {
        return 'TRUST_PROXY_HOPS: must be a non-negative integer';
    }
    return null;
};

const validate_environment = () => {
    if (process.env.NODE_ENV !== 'production') return;

    const problems = [];
    const jwt_secret = process.env.JWT_SECRET?.trim();
    if (!jwt_secret) {
        problems.push('JWT_SECRET: is missing');
    } else if (jwt_secret === 'change_me_to_a_long_random_string') {
        problems.push('JWT_SECRET: still uses the placeholder value');
    } else if (jwt_secret.length < 32) {
        problems.push('JWT_SECRET: must be at least 32 characters');
    }

    const mongo_uri = process.env.MONGO_URI?.trim();
    if (!mongo_uri) {
        problems.push('MONGO_URI: is missing');
    } else {
        const mongo_host_match = mongo_uri.match(
            /^mongodb(?:\+srv)?:\/\/(?:[^@]+@)?([^:/]+)/i
        );
        const mongo_host = mongo_host_match?.[1]?.toLowerCase();
        if (mongo_host === 'localhost' || mongo_host === '127.0.0.1') {
            problems.push('MONGO_URI: must not point to localhost or 127.0.0.1');
        }
    }

    if (get_allowed_origins().length === 0) {
        problems.push('CORS_ORIGIN or FRONTEND_URL: allow-list is empty');
    }

    if (process.env.S3_ENDPOINT?.trim() || process.env.AWS_S3_ENDPOINT?.trim()) {
        problems.push('S3_ENDPOINT or AWS_S3_ENDPOINT: must be unset in production');
    }

    if (process.env.AWS_ACCESS_KEY_ID?.trim() === 'test') {
        problems.push('AWS_ACCESS_KEY_ID: must not use the LocalStack test value');
    }

    if (!process.env.AWS_S3_BUCKET?.trim()) {
        problems.push('AWS_S3_BUCKET: is missing');
    }

    if (!process.env.AWS_REGION?.trim()) {
        problems.push('AWS_REGION: is missing');
    }

    const trust_proxy_problem = validate_trust_proxy_hops();
    if (trust_proxy_problem) problems.push(trust_proxy_problem);

    if (problems.length > 0) {
        write_log('error', 'environment_validation_failed', {
            problems,
        });
        throw new Error(
            `Production environment validation failed:\n- ${problems.join('\n- ')}`
        );
    }
};

module.exports = {
    get_allowed_origins,
    get_trust_proxy_hops,
    validate_environment,
};
