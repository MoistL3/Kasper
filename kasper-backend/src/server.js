const path = require('node:path');
const mongoose = require('mongoose');

// Always load kasper-backend/.env, independent of the shell's current directory.
// This must run before importing app.js or any config/service that reads process.env.
require('dotenv').config({
    path: path.resolve(__dirname, '../.env'),
});

const { validate_environment } = require('./config/environment');
const { write_log } = require('./middlewares/request-logger');

validate_environment();

const app = require('./app');
const { connectDB } = require('./config/db');
const { sync_admin_roles } = require('./services/admin-service');

const PORT = Number(process.env.PORT) || 3000;
let httpServer = null;
let shuttingDown = false;

// must stay lower than the container stop grace period
// (Docker: stop_grace_period, default 10s)
const DEFAULT_SHUTDOWN_TIMEOUT_MS = 8000;
const get_shutdown_timeout_ms = () => {
    const raw = process.env.SHUTDOWN_TIMEOUT_MS;
    if (raw === undefined || raw === null || String(raw).trim() === '') {
        return DEFAULT_SHUTDOWN_TIMEOUT_MS;
    }
    if (!/^\d+$/.test(String(raw).trim())) {
        write_log('warn', 'invalid_shutdown_timeout', {
            reason: 'SHUTDOWN_TIMEOUT_MS must be an integer between 1000 and 60000',
        });
        return DEFAULT_SHUTDOWN_TIMEOUT_MS;
    }
    const value = Number.parseInt(String(raw).trim(), 10);
    if (value < 1000 || value > 60000) {
        write_log('warn', 'invalid_shutdown_timeout', {
            reason: 'SHUTDOWN_TIMEOUT_MS must be an integer between 1000 and 60000',
        });
        return DEFAULT_SHUTDOWN_TIMEOUT_MS;
    }
    return value;
};

const shutdown = (signal, exitCode = 0) => {
    if (shuttingDown) return;
    shuttingDown = true;
    write_log('info', 'server_shutdown_started', { signal });

    const forceExitTimer = setTimeout(() => {
        write_log('error', 'server_shutdown_timeout', { signal });
        process.exit(1);
    }, get_shutdown_timeout_ms());
    forceExitTimer.unref();

    const closeConnections = async () => {
        try {
            if (httpServer) {
                if (typeof httpServer.closeIdleConnections === 'function') {
                    httpServer.closeIdleConnections();
                }
                await new Promise((resolve, reject) => {
                    httpServer.close((error) => (error ? reject(error) : resolve()));
                });
                if (typeof httpServer.closeIdleConnections === 'function') {
                    httpServer.closeIdleConnections();
                }
            }
            await mongoose.connection.close();
            clearTimeout(forceExitTimer);
            write_log('info', 'server_shutdown_complete', { signal });
            process.exit(exitCode);
        } catch (error) {
            clearTimeout(forceExitTimer);
            write_log('error', 'server_shutdown_failed', {
                signal,
                errorName: error.name,
                errorMessage: error.message,
            });
            process.exit(1);
        }
    };

    closeConnections();
};

const startServer = async () => {
    try {
        await connectDB();
        await sync_admin_roles();

        httpServer = app.listen(PORT, () => {
            write_log('info', 'server_started', { port: PORT });
        });
    } catch (error) {
        write_log('error', 'server_start_failed', {
            errorName: error.name,
            errorMessage: error.message,
        });
        process.exit(1);
    }
};

process.once('SIGTERM', () => shutdown('SIGTERM', 0));
process.once('SIGINT', () => shutdown('SIGINT', 0));
process.once('unhandledRejection', (reason) => {
    write_log('error', 'unhandled_rejection', {
        errorName: reason?.name,
        errorMessage: reason?.message ?? String(reason),
    });
    shutdown('unhandledRejection', 1);
});
process.once('uncaughtException', (error) => {
    write_log('error', 'uncaught_exception', {
        errorName: error?.name,
        errorMessage: error?.message,
    });
    shutdown('uncaughtException', 1);
});

if (require.main === module) {
    startServer();
}

module.exports = { startServer, shutdown, get_shutdown_timeout_ms };