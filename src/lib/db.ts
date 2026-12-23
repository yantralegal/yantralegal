import { MongoClient, Db, ObjectId } from 'mongodb';

const uri = process.env.MONGODB_URI;
if (!uri) {
  throw new Error('Please add your MONGODB_URI to .env');
}

let client: MongoClient;
let clientPromise: Promise<MongoClient>;

// Fail fast when the DB is unreachable (e.g. a transient Atlas blip) instead of
// hanging on MongoDB's 30s default. A quick failure lets callers fall back to
// their static defaults in seconds rather than blocking every page render.
const mongoOptions = {
  serverSelectionTimeoutMS: 5000,
  connectTimeoutMS: 10000,
};

if (process.env.NODE_ENV === 'development') {
  const globalWithMongo = global as typeof globalThis & {
    _mongoClientPromise?: Promise<MongoClient>;
  };

  if (!globalWithMongo._mongoClientPromise) {
    client = new MongoClient(uri, mongoOptions);
    globalWithMongo._mongoClientPromise = client.connect();
  }
  clientPromise = globalWithMongo._mongoClientPromise;
} else {
  client = new MongoClient(uri, mongoOptions);
  clientPromise = client.connect();
}

export interface Booking {
  _id?: ObjectId;
  name: string;
  email: string;
  phone?: string;
  matterType?: string;
  method?: string;
  description?: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM (e.g. "09:30")
  duration: number; // minutes
  status: 'PENDING_APPROVAL' | 'CONFIRMED';
  googleEventId?: string;
  createdAt: Date;
}

export async function connectToDatabase(): Promise<{ client: MongoClient; db: Db }> {
  try {
    const connectedClient = await clientPromise;
    return { client: connectedClient, db: connectedClient.db() };
  } catch {
    // The cached connection promise rejected (e.g. a failed cold-start connect).
    // Recreate it so the next request can recover, instead of being stuck on the
    // poisoned rejected promise for the entire life of this instance.
    client = new MongoClient(uri as string, mongoOptions);
    clientPromise = client.connect();
    if (process.env.NODE_ENV === 'development') {
      (global as typeof globalThis & {
        _mongoClientPromise?: Promise<MongoClient>;
      })._mongoClientPromise = clientPromise;
    }
    const connectedClient = await clientPromise;
    return { client: connectedClient, db: connectedClient.db() };
  }
}
