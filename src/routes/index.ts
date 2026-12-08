import { Router } from 'express';
import { buildAuthRouter } from './auth.routes';
import healthRoutes from './health.routes';
import reservationRoutes from './reservation.routes';
import resourceRoutes from './resource.routes';

export interface ApiRouterOptions {
  /** Mount POST /auth/dev-login (development, tests, and opted-in demo deployments). */
  authDevLogin: boolean;
  /** Refuse STAFF/ADMIN dev-login tokens (production demo mode). */
  devLoginStudentOnly: boolean;
}

export function buildApiRouter(options: ApiRouterOptions): Router {
  const apiRouter: Router = Router();
  apiRouter.use('/health', healthRoutes);
  apiRouter.use('/resources', resourceRoutes);
  apiRouter.use('/reservations', reservationRoutes);
  if (options.authDevLogin) {
    apiRouter.use('/auth', buildAuthRouter({ studentOnly: options.devLoginStudentOnly }));
  }
  return apiRouter;
}
