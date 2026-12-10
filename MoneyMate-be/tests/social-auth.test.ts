import assert from 'node:assert/strict';
import { test } from 'node:test';
import { socialAuthSettings, publicAuthOptions } from '../src/configs/social-auth.config.ts';
import { telegramVerifiedProfile, normalizedProviderName } from '../src/utils/social-profile.ts';
import { emailValidation } from '../src/validations/auth.validation.ts';
test('social auth is opt-in, incomplete config fails without leaking secrets', () => {
  assert.deepEqual(publicAuthOptions(socialAuthSettings({})), { google: false, telegram: false });
  assert.deepEqual(
    publicAuthOptions(
      socialAuthSettings({ GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret' }),
    ),
    { google: true, telegram: false },
  );
  assert.deepEqual(
    publicAuthOptions(socialAuthSettings({ GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '' })),
    { google: false, telegram: false },
  );
  assert.throws(
    () => socialAuthSettings({ TELEGRAM_LOGIN_CLIENT_SECRET: 'never-log-me' }),
    (error) => error instanceof Error && !error.message.includes('never-log-me'),
  );
});
test('verified Telegram claims map stable subject to reserved unverified email, not username', () => {
  const encode = (claims: object) =>
    Buffer.from('{}').toString('base64url') +
    '.' +
    Buffer.from(JSON.stringify(claims)).toString('base64url') +
    '.signature';
  const first = telegramVerifiedProfile(
    encode({
      iss: 'https://oauth.telegram.org',
      sub: 'fixture-subject',
      name: ' An ',
      preferred_username: 'oldname',
    }),
  );
  const second = telegramVerifiedProfile(
    encode({
      iss: 'https://oauth.telegram.org',
      sub: 'fixture-subject',
      preferred_username: 'newname',
    }),
  );
  assert.equal(first.email, second.email);
  assert.equal(first.emailVerified, false);
  assert.equal(first.name, 'An');
  assert.equal(emailValidation.safeParse(first.email).success, false);
  assert.equal(normalizedProviderName('x'.repeat(120)).length, 100);
  assert.throws(() =>
    telegramVerifiedProfile(encode({ iss: 'https://evil.example', sub: 'fixture-subject' })),
  );
});
