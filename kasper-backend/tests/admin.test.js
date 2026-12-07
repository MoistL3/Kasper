const request = require('supertest');

jest.mock('../src/services/auth-service.js', () => {
  const jwt = require('jsonwebtoken');
  const secret = process.env.JWT_SECRET || 'test-secret-key';
  let currentUser = null;

  return {
    register_user: jest.fn(async ({ name, email, password }) => {
      currentUser = {
        id: 'user_123',
        name,
        email: email.toLowerCase(),
        role: 'member',
        isActive: true,
      };
      const token = jwt.sign({ id: currentUser.id }, secret, { expiresIn: '1h' });
      return { user: currentUser, token };
    }),

    login_user: jest.fn(async ({ email, password }) => {
      if (!currentUser || email.toLowerCase() !== currentUser.email || !password) {
        const err = new Error('Invalid email or password');
        err.statusCode = 401;
        throw err;
      }
      const token = jwt.sign({ id: currentUser.id }, secret, { expiresIn: '1h' });
      return { user: currentUser, token };
    }),

    verify_token: jest.fn((token) => jwt.verify(token, secret)),
  };
});

jest.mock('../src/middlewares/auth-middleware.js', () => ({
  protect: (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ status: 'fail', message: 'Not authorized' });
    }
    req.user = {
      id: 'user_123',
      name: 'Test User',
      email: 'test@example.com',
      role: 'member',
    };
    next();
  },
}));

const app = require('../src/app');

describe('Auth & Health Endpoints', () => {
  const testUser = {
    name: 'Test User',
    email: `test_${Date.now()}@example.com`,
    password: 'Password123!',
  };
  let token;

  test('returns 200 on health check', async () => {
    const res = await request(app).get('/api/health');
    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('success');
  });

  test('registers a new user and returns 201', async () => {
    const res = await request(app).post('/api/auth/register').send(testUser);
    expect(res.statusCode).toBe(201);
    expect(res.body.status).toBe('success');
    token = res.body.data?.token;
  });

  test('logs in and returns token', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: testUser.email,
      password: testUser.password,
    });
    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('success');
    token = res.body.data?.token || token;
    expect(token).toBeTruthy();
  });

  test('rejects /api/auth/me without token', async () => {
    const res = await request(app).get('/api/auth/me');
    expect([401, 403]).toContain(res.statusCode);
  });

  test('returns user data with valid token', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('success');
  });
});