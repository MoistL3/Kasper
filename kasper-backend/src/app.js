const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const mongoose = require('mongoose');
const { request_logger } = require('./middlewares/request-logger');
const {
    get_allowed_origins,
    get_trust_proxy_hops,
} = require('./config/environment');
const authRoutes = require('./routes/auth-routes');
const profileRoutes = require('./routes/profile-routes');
const academicRoutes = require('./routes/academic-routes');
const scheduleRoutes = require('./routes/schedule-routes');
const taskRoutes = require('./routes/task-routes');
const mathRoutes = require('./routes/math-routes');
const folderRoutes = require('./routes/folder-routes');
const errorHandler = require('./middlewares/error-middleware');
const { NotFoundError } = require('./utils/errors');
const recentRoutes = require('./routes/recent-routes');
const reviewRoutes = require('./routes/review-routes');
const adminRoutes = require('./routes/admin-routes');

const app = express();

app.use(request_logger);
app.set('trust proxy', get_trust_proxy_hops());
app.use(
    helmet({
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                baseUri: ["'self'"],
                formAction: ["'self'"],
                frameAncestors: ["'none'"],
                objectSrc: ["'none'"],
                upgradeInsecureRequests: [],
            },
        },
    })
);

app.use(cors({
    origin(origin, callback) {
        if (!origin) {
            callback(null, true);
            return;
        }
        const allowedOrigins = get_allowed_origins();
        if (allowedOrigins.length > 0) {
            callback(null, allowedOrigins.includes(origin));
            return;
        }
        if (process.env.NODE_ENV === 'production') {
            callback(null, false);
            return;
        }
        callback(null, origin === 'http://localhost:5173');
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-ID'],
}));

// /api/math parses its own (bigger) JSON body after authentication, see routes/math-routes.js.
// Every other route keeps the small default limit.
const default_json_parser = express.json();
app.use((req, res, next) =>
    req.path.startsWith('/api/math') ? next() : default_json_parser(req, res, next)
);

app.get('/api/health', async (req, res) => {
    try {
        if (mongoose.connection.readyState !== 1) {
            throw new Error('MongoDB is not connected');
        }
        await mongoose.connection.db.admin().ping();
        res.status(200).json({
            status: 'success',
            message: 'Kasper API is running',
            database: 'connected',
        });
    } catch (error) {
        res.status(503).json({
            status: 'error',
            message: 'Database unavailable',
            database: 'disconnected',
        });
    }
});

// Routes

app.use('/api/auth', authRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/academic', academicRoutes);
app.use('/api/schedule', scheduleRoutes);
app.use('/api/folders', folderRoutes);
app.use('/api/recent', recentRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/math', mathRoutes);
app.use('/api/admin', adminRoutes);


// Anything that didn't match a route above
app.use((req, res, next) => {
    next(new NotFoundError(`Route ${req.method} ${req.originalUrl} not found`));
});

// Must be last, and must have exactly 4 params
app.use(errorHandler);

module.exports = app;