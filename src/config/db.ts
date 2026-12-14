import { MongoClient, type Db, type Collection, type Document } from "mongodb";
import { env } from "./env.js";

const client = new MongoClient(env.MONGODB_URI);

let cachedDb: Db | null = null;
let connectPromise: Promise<Db> | null = null;

export async function connectDB(): Promise<Db> {
  if (cachedDb) return cachedDb;
  if (!connectPromise) {
    connectPromise = client.connect().then((connected) => {
      cachedDb = connected.db(env.DB_NAME);
      return cachedDb;
    });
  }
  return connectPromise;
}

export function getDB(): Db {
  return cachedDb || client.db(env.DB_NAME);
}

export function usersCollection(): Collection<Document> {
  return getDB().collection("user");
}

export function subscribersCollection(): Collection<Document> {
  return getDB().collection("subscribers");
}

export function servicesCollection(): Collection<Document> {
  return getDB().collection("services");
}

export function bookingsCollection(): Collection<Document> {
  return getDB().collection("bookings");
}

export function transactionsCollection(): Collection<Document> {
  return getDB().collection("transactions");
}
