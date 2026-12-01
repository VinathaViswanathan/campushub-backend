/**
 * Starts the real CampusHub API for Playwright E2E runs, backed by a private in-memory MongoDB,
 * plus a test-only control server for resetting data between scenarios.
 *
 * Started automatically by playwright.config.ts (webServer); run by hand with:
 *   npx tsx e2e/support/start-e2e-api.ts
 *
 *   API:      http://localhost:3100/api/v1   (E2E_API_PORT)
 *   Control:  POST http://localhost:3101/reset   (E2E_CONTROL_PORT) -> 204, reloads test data
 *
 * Test harness only: the control server is not part of the application in src/.
 */
import http from 'node:http';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { E2E_PORTS, E2E_RESOURCES } from './test-data';

async function main(): Promise<void> {
  const mongo = await MongoMemoryServer.create({
    binary: { version: process.env.MONGOMS_VERSION ?? '7.0.14' },
  });

  // src/config reads these when first imported, so set them before importing the app.
  process.env.MONGO_URI = mongo.getUri('campushub-e2e');
  process.env.PORT = String(E2E_PORTS.api);
  // E2E-only signing secret; dev login lets the UI and the specs obtain tokens.
  process.env.JWT_SECRET = 'e2e-only-jwt-secret-not-for-production-use';
  process.env.AUTH_DEV_LOGIN = 'true';

  const { connectDatabase, disconnectDatabase } = await import('../../src/config/database');
  const { createApp } = await import('../../src/app');
  const { Resource } = await import('../../src/models/Resource.model');
  const { Reservation } = await import('../../src/models/Reservation.model');

  const resetData = async (): Promise<void> => {
    await Reservation.deleteMany({});
    await Resource.deleteMany({});
    await Resource.insertMany([...E2E_RESOURCES]);
  };

  await connectDatabase(process.env.MONGO_URI);
  await resetData();

  const api = createApp().listen(E2E_PORTS.api, () => {
    console.log(`[e2e] API on http://localhost:${E2E_PORTS.api}/api/v1 (in-memory MongoDB)`);
  });

  const control = http
    .createServer((req, res) => {
      if (req.method === 'POST' && req.url === '/reset') {
        resetData().then(
          () => {
            res.writeHead(204).end();
          },
          (err: unknown) => {
            res.writeHead(500, { 'Content-Type': 'text/plain' }).end(String(err));
          },
        );
        return;
      }
      res.writeHead(404).end();
    })
    .listen(E2E_PORTS.control, () => {
      console.log(`[e2e] Control server on http://localhost:${E2E_PORTS.control} (POST /reset)`);
    });

  const shutdown = async (): Promise<void> => {
    api.close();
    control.close();
    await disconnectDatabase();
    await mongo.stop();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

main().catch((err: unknown) => {
  console.error('[e2e] Failed to start the E2E API:', err);
  process.exit(1);
});
