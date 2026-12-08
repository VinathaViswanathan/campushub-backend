import express, { type Express } from 'express';
import { config } from './config';
import { connectDatabase, disconnectDatabase } from './config/database';
import { corsMiddleware } from './middleware/cors';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { sanitizeRequest } from './middleware/sanitize';
import { securityHeaders } from './middleware/securityHeaders';
import { buildApiRouter } from './routes';

export interface CreateAppOptions {
  /** Defaults to config.authDevLogin. */
  authDevLogin?: boolean;
  /** Defaults to config.devLoginStudentOnly (true in production). */
  devLoginStudentOnly?: boolean;
  /** Defaults to config.clientOrigins (CLIENT_ORIGIN). */
  clientOrigins?: readonly string[];
}

/** Builds the Express app without starting it (handy for tests). */
export function createApp(options: CreateAppOptions = {}): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(securityHeaders);
  app.use(corsMiddleware(options.clientOrigins ?? config.clientOrigins));
  app.use(express.json({ limit: '10kb' }));
  app.use(sanitizeRequest);

  // Base path matches the OpenAPI server URL: http://localhost:3000/api/v1
  app.use(
    config.apiPrefix || '/',
    buildApiRouter({
      authDevLogin: options.authDevLogin ?? config.authDevLogin,
      devLoginStudentOnly: options.devLoginStudentOnly ?? config.devLoginStudentOnly,
    }),
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

async function start(): Promise<void> {
  await connectDatabase(config.mongoUri);

  const app = createApp();
  const server = app.listen(config.port, () => {
    console.log(
      `[app] CampusHub API (${config.nodeEnv}) listening on http://localhost:${config.port}${config.apiPrefix}`,
    );
  });

  const shutdown = async (signal: string, exitCode = 0): Promise<void> => {
    console.log(`[app] ${signal} received, shutting down...`);
    server.close();
    await disconnectDatabase();
    process.exit(exitCode);
  };

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
  // Request errors are handled by errorHandler; this catches stray background rejections so they
  // are logged and the process restarts cleanly instead of continuing in an unknown state.
  process.on('unhandledRejection', (reason: unknown) => {
    console.error('[app] Unhandled promise rejection:', reason);
    void shutdown('unhandledRejection', 1);
  });
  if (config.authDevLogin) {
    console.warn(
      config.devLoginStudentOnly
        ? '[app] Demo login is enabled in production: anyone can get a STUDENT token. Use only for demos.'
        : '[app] AUTH_DEV_LOGIN is enabled: POST /auth/dev-login issues tokens (development only).',
    );
  }
  if (config.clientOrigins.length > 0) {
    console.log(`[app] CORS allowed origins: ${config.clientOrigins.join(', ')}`);
  }
}

if (require.main === module) {
  start().catch((err: unknown) => {
    console.error('[app] Failed to start server:', err);
    process.exit(1);
  });
}
