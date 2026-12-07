import { connectDB } from './config/db.js';
import { env } from './config/env.js';
import { createApp } from './app.js';

async function startServer() {
  await connectDB();

  const app = createApp();

  app.listen(env.port, () => {
    console.log(`RestaurantOS API server listening on http://localhost:${env.port} (${env.nodeEnv})`);
  });
}

startServer();
