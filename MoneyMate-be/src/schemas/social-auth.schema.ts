import { z } from 'zod';
import { SOCIAL_AUTH } from '../constants/social-auth.constant.ts';
export const telegramClaimsSchema = z.object({
  iss: z.literal(SOCIAL_AUTH.telegramIssuer),
  sub: z.string().min(1).max(255),
  name: z.string().optional(),
  preferred_username: z.string().optional(),
  picture: z.preprocess(
    (value) => (value === '' || value === null ? undefined : value),
    z.url().optional(),
  ),
});
