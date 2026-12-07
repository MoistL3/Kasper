const mongoose = require('mongoose');
const { write_log } = require('../middlewares/request-logger.js');
const { MathMessage } = require('../models/MathMessage.js');
const { MathConversation } = require('../models/MathConversation.js');

// Mongoose only ADDS the indexes declared in the schema. It never removes old ones, so an index from an
// earlier version of the schema can stay in the database and reject valid writes (duplicate key errors
// that the code cannot recover from). syncIndexes() drops every index that is not in the schema and
// creates the missing ones. It is limited to the math collections on purpose.
const sync_math_indexes = async () => {
    for (const model of [MathMessage, MathConversation]) {
        try {
            const dropped = await model.syncIndexes();
            if (dropped.length > 0) {
                write_log('warn', 'stale_indexes_dropped', {
                    model: model.modelName,
                    indexes: dropped,
                });
            }
        } catch (error) {
            // Never block the server from starting because of an index problem: log it and move on
            write_log('error', 'index_sync_failed', {
                model: model.modelName,
                errorName: error.name,
                errorMessage: error.message,
            });
        }
    }
};

const connectDB = async () => {
    const uri = process.env.MONGO_URI;
    if (!uri) {
        throw new Error('MONGO_URI is missing in .env');
    }

    // Dev only: prints every query Mongoose sends to MongoDB
    if (process.env.MONGOOSE_DEBUG === 'true') {
        mongoose.set('debug', true);
        console.log('Mongoose debug is ON');
    }

    await mongoose.connect(uri);
    write_log('info', 'database_connected', { host: mongoose.connection.host });

    await sync_math_indexes();
};

module.exports = { connectDB };