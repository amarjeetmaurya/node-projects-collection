import { MongoClient } from 'mongodb';

export async function findBooksByAuthor(author) {
  const { MONGODB_URI, MONGODB_DATABASE = 'mcp_learning' } = process.env;

  if (!MONGODB_URI) {
    throw new Error('Set MONGODB_URI in the project’s .env file.');
  }

  const client = new MongoClient(MONGODB_URI, { serverSelectionTimeoutMS: 5000 });

  try {
    const books = client.db(MONGODB_DATABASE).collection('books');

    return await books
      .find({ author }, { projection: { _id: 0, title: 1, author: 1 } })
      .sort({ title: 1 })
      .limit(10)
      .toArray();
  } finally {
    await client.close();
  }
}
