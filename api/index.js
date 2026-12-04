import express from 'express';
import { createAuthRouter } from './auth.js';
import { createGoogleAuthRouter } from './google-auth.js';
import { isGeminiConfigured } from './gemini.js';
import { createUserRouter } from './user.js';
import { createLearningAiRouter } from './learning.js';
import { createCommunityRouter } from './community.js';
import { createCertificatesRouter } from './certificates.js';
import { createAdminRouter } from './admin.js';
import { APP_CONFIG } from '../config/app-config.js';
import { getEnvConfig } from './config.js';

export function createApiRouter() {
  const router = express.Router();

  router.get('/health', (_req, res) => {
    const env = getEnvConfig();
    res.json({
      ok: true,
      service: `${APP_CONFIG.appName} Local API`,
      aiConfigured: isGeminiConfigured(),
      googleOAuthConfigured: Boolean(env.googleClientId),
      emailProviderConfigured: Boolean(env.resendApiKey),
    });
  });

  router.use('/auth/google', createGoogleAuthRouter());
  router.use('/auth', createAuthRouter());
  router.use('/user', createUserRouter());
  router.use('/ai', createLearningAiRouter());
  router.use('/community', createCommunityRouter());
  router.use('/certificates', createCertificatesRouter());
  router.use('/admin', createAdminRouter());

  return router;
}
