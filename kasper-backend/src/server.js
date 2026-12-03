const path = require('node:path');

// Always load kasper-backend/.env, independent of the shell's current directory.
// This must run before importing app.js or any config/service that reads process.env.
require('dotenv').config({
    path: path.resolve(__dirname, '../.env'),
});

const app = require('./app');
const { connectDB } = require('./config/db');
const { sync_admin_roles } = require('./services/admin-service');

const PORT = Number(process.env.PORT) || 3000;

const startServer = async () => {
    try {
        await connectDB();
        await sync_admin_roles();

        app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
        });
    } catch (error) {
        console.error('Failed to start the server:', error);
        process.exit(1);
    }
};

startServer();