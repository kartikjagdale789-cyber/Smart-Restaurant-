import http from 'node:http';
import { createApp } from './app.js';
import { connectDB } from './config/db.js';
import { env } from './config/env.js';
import { checkAndFlagDelayedTickets } from './services/kitchenTicketService.js';
import { initSocketServer } from './sockets/socketServer.js';

async function startServer() {
  await connectDB();

  const app = createApp();
  const httpServer = http.createServer(app);
  initSocketServer(httpServer);

  // Server-side delay monitor every 30s
  const delayInterval = setInterval(() => {
    checkAndFlagDelayedTickets().catch((err) => {
      console.error('Delay monitor error:', err.message);
    });
  }, 30000);
  delayInterval.unref();

  httpServer.listen(env.port, () => {
    console.log(
      `RestaurantOS API & Socket.IO server listening on http://localhost:${env.port} (${env.nodeEnv})`
    );
  });
}

startServer();
