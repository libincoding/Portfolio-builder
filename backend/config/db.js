import dns from 'dns';
import mongoose from 'mongoose';

const connectDB = async () => {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    throw new Error('MONGO_URI missing in .env');
  }
  try {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
    await mongoose.connect(uri, { dbName: process.env.DB_NAME || undefined });
    console.log('MongoDB connected');
  } catch (err) {
    throw new Error(`DB connection error: ${err.message}`);
  }
};

export default connectDB;
