import { Router } from 'express';
import { devLogin } from '../controllers/auth.controller';

/** Development-only token issuing; see config.authDevLogin. */
const router: Router = Router();

router.post('/dev-login', devLogin);

export default router;
