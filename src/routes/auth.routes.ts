import { Router } from 'express';
import { devLoginHandler } from '../controllers/auth.controller';

/** Development/demo token issuing; see config.authDevLogin and config.devLoginStudentOnly. */
export function buildAuthRouter(options: { studentOnly: boolean }): Router {
  const router: Router = Router();
  router.post('/dev-login', devLoginHandler(options.studentOnly));
  return router;
}
