const path = require('node:path');

// Always load kasper-backend/.env, independent of the shell's current directory.
// This must run before importing app.js or any config/service that reads process.env.
require('dotenv').config({
    path: path.resolve(__dirname, '../.env'),
});

const app = require('./app');
const { connectDB } = require('./config/db');
const { sync_admin_roles } = require('./services/admin-service');
const { write_log } = require('./middlewares/request-logger');

const PORT = Number(process.env.PORT) || 3000;

const startServer = async () => {
    try {
        await connectDB();
        await sync_admin_roles();

        app.listen(PORT, () => {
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

startServer();