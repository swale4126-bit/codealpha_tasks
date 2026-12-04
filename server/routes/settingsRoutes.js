import { Router } from 'express';
import { getPublicSettingsHandler } from '../controllers/settingsController.js';

const router = Router();

router.get('/public', getPublicSettingsHandler);

export default router;
