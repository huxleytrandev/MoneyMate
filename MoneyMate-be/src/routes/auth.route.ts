import { socialAuthSettings, publicAuthOptions } from '../configs/social-auth.config.ts';
import type { SocialAuthSettings } from '../types/social-auth.types.ts';
import type { Express } from 'express';
import { toNodeHandler } from 'better-auth/node';
import type { Authentication } from '../types/auth.types.ts';
export function mountAuthRoutes(
  app: Express,
  auth: Authentication,
  social: SocialAuthSettings = socialAuthSettings(),
) {
  app.get('/api/auth-options', (_request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.json(publicAuthOptions(social));
  });
  app.all('/api/auth/{*path}', toNodeHandler(auth));
}
