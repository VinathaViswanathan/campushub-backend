import { Router } from 'express';
import authRoutes from './auth.routes';
import reservationRoutes from './reservation.routes';
import resourceRoutes from './resource.routes';

export interface ApiRouterOptions {
  /** Mount POST /auth/dev-login (development and tests only). */
  authDevLogin: boolean;
}

export function buildApiRouter(options: ApiRouterOptions): Router {
  const apiRouter: Router = Router();
  apiRouter.use('/resources', resourceRoutes);
  apiRouter.use('/reservations', reservationRoutes);
  if (options.authDevLogin) apiRouter.use('/auth', authRoutes);
  return apiRouter;
}
