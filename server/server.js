import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import app from './app.js';

async function start() {
  console.log('Brevo API email configuration presence:', {
    BREVO_API_KEY: Boolean(env.brevoApiKey),
    SMTP_FROM: Boolean(env.emailFrom),
    CLIENT_URL: Boolean(env.clientUrls[0]),
  });
  await connectDB();
  const server = app.listen(env.port, () => {
    console.log(`Taskora API listening on port ${env.port} (${env.nodeEnv})`);
  });

  const shutdown = (signal) => {
    console.log(`${signal} received, shutting down.`);
    server.close(() => process.exit(0));
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start().catch((err) => {
  console.error('Failed to start the server:', err.message);
  process.exit(1);
});
