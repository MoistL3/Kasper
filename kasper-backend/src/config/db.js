const mongoose = require('mongoose');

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
    console.log(`MongoDB connected: ${mongoose.connection.host}`);
};

module.exports = { connectDB };