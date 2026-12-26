import mongoose from 'mongoose';

export async function connectDB() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI is not defined in backend/.env');
  }
  if (uri.includes('<db_password>') || uri.includes('<password>')) {
    throw new Error(
      'MONGODB_URI still contains a <db_password> placeholder. Replace it with your real MongoDB Atlas password in backend/.env.'
    );
  }

  mongoose.set('strictQuery', true);

  const conn = await mongoose.connect(uri, {
    autoIndex: true,
    dbName: uri.match(/mongodb(?:\+srv)?:\/\/[^/]+\/([^?]+)/) ? undefined : 'megzcart',
  });

  console.log(`[MongoDB] Connected: ${conn.connection.host}/${conn.connection.name}`);
  return conn;
}
