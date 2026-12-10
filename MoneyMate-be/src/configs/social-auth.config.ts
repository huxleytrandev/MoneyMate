import { z } from 'zod';
import type { SocialAuthSettings } from '../types/social-auth.types.ts';
const optionalSecret = z.preprocess(
  (value) => (value === '' ? undefined : value),
  z.string().trim().min(1).optional(),
);
const schema = z
  .object({
    GOOGLE_CLIENT_ID: optionalSecret,
    GOOGLE_CLIENT_SECRET: optionalSecret,
    TELEGRAM_LOGIN_CLIENT_ID: optionalSecret,
    TELEGRAM_LOGIN_CLIENT_SECRET: optionalSecret,
  })
  .superRefine((data, ctx) => {
    for (const [id, secret] of [
      ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
      ['TELEGRAM_LOGIN_CLIENT_ID', 'TELEGRAM_LOGIN_CLIENT_SECRET'],
    ] as const)
      if (Boolean(data[id]) !== Boolean(data[secret]))
        ctx.addIssue({
          code: 'custom',
          path: [id],
          message: 'Both client ID and client secret are required',
        });
  });
export function socialAuthSettings(
  environment: NodeJS.ProcessEnv = process.env,
): SocialAuthSettings {
  const result = schema.safeParse(environment);
  if (!result.success)
    throw new Error(
      'Invalid social authentication configuration: ' +
        result.error.issues.map((issue) => issue.path.join('.')).join(', '),
    );
  const config = result.data;
  return {
    google:
      config.GOOGLE_CLIENT_ID && config.GOOGLE_CLIENT_SECRET
        ? { clientId: config.GOOGLE_CLIENT_ID, clientSecret: config.GOOGLE_CLIENT_SECRET }
        : undefined,
    telegram:
      config.TELEGRAM_LOGIN_CLIENT_ID && config.TELEGRAM_LOGIN_CLIENT_SECRET
        ? {
            clientId: config.TELEGRAM_LOGIN_CLIENT_ID,
            clientSecret: config.TELEGRAM_LOGIN_CLIENT_SECRET,
          }
        : undefined,
  };
}
export function publicAuthOptions(settings: SocialAuthSettings) {
  return { google: !!settings.google, telegram: !!settings.telegram };
}
