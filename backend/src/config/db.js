import mongoose from 'mongoose';
import { env } from './env.js';

/**
 * Establishes connection to MongoDB (Atlas or local instance).
 */
export async function connectDB() {
  try {
    const conn = await mongoose.connect(env.mongoUri, {
      autoIndex: true,
    });
    if (env.nodeEnv !== 'test') {
      console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
    }
    return conn;
  } catch (error) {
    console.error('MongoDB connection error:', error.message);
    process.exit(1);
  }
}
