const { connectDB } = require('./config/db');
const { sync_admin_roles } = require('./services/admin-service');

const PORT = process.env.PORT || 3000;

connectDB()
    .then(async () => {
        await sync_admin_roles();
        app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
        });
    })
    .catch((error) => {
        console.error('Failed to start the server:', error);
        process.exit(1);
    });