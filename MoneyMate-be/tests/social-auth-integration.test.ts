import assert from 'node:assert/strict';
import { test } from 'node:test';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { randomUUID, createHash } from 'node:crypto';
import { generateKeyPair, exportJWK, SignJWT } from 'jose';
import { eq } from 'drizzle-orm';
import { createDatabase } from '../src/configs/database.ts';
import { loadEnvironment } from '../src/configs/environment.ts';
import { createApplication } from '../src/configs/express.config.ts';
import { CategoryModel, UserModel, SessionModel, AuthAccountModel } from '../src/models/index.ts';
import { SOCIAL_AUTH } from '../src/constants/social-auth.constant.ts';
import { telegramVerifiedProfile } from '../src/utils/social-profile.ts';
test(
  'Telegram OIDC uses signed claims, PKCE and nonce; social-only accounts can set password only in a fresh session',
  { skip: process.env.RUN_DB_TESTS !== '1', timeout: 180000 },
  async () => {
    const database = createDatabase(
      { ...loadEnvironment(), DB_CONNECTION_TIMEOUT_MS: 30000 },
      { queryTimeoutMs: 30000 },
    );
    const key = await generateKeyPair('RS256'),
      wrongKey = await generateKeyPair('RS256');
    const jwk = {
      ...(await exportJWK(key.publicKey)),
      kid: 'fixture-key',
      alg: 'RS256',
      use: 'sig',
    };
    const clientId = 'fixture-client',
      clientSecret = 'fixture-secret';
    type Grant = {
      nonce: string;
      challenge: string;
      subject: string;
      audience?: string;
      wrongSignature?: boolean;
      wrongNonce?: boolean;
    };
    const grants = new Map<string, Grant>(),
      createdEmails = new Set<string>();
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (input, options) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url === SOCIAL_AUTH.telegramDiscovery)
        return Response.json({
          issuer: SOCIAL_AUTH.telegramIssuer,
          authorization_endpoint: SOCIAL_AUTH.telegramIssuer + '/auth',
          token_endpoint: SOCIAL_AUTH.telegramIssuer + '/token',
          jwks_uri: SOCIAL_AUTH.telegramIssuer + '/.well-known/jwks.json',
          id_token_signing_alg_values_supported: ['RS256'],
          response_types_supported: ['code'],
          subject_types_supported: ['pairwise'],
          token_endpoint_auth_methods_supported: ['client_secret_basic'],
        });
      if (url === SOCIAL_AUTH.telegramIssuer + '/.well-known/jwks.json')
        return Response.json({ keys: [jwk] });
      if (url === SOCIAL_AUTH.telegramIssuer + '/token') {
        const parameters = new URLSearchParams(String(options?.body));
        const grant = grants.get(parameters.get('code') ?? '');
        assert.ok(grant);
        assert.equal(
          new Headers(options?.headers).get('authorization'),
          'Basic ' + Buffer.from(clientId + ':' + clientSecret).toString('base64'),
        );
        assert.equal(
          createHash('sha256')
            .update(parameters.get('code_verifier') ?? '')
            .digest('base64url'),
          grant.challenge,
        );
        const token = await new SignJWT({
          name: 'Fixture Telegram',
          nonce: grant.wrongNonce ? 'different-nonce' : grant.nonce,
        })
          .setProtectedHeader({ alg: 'RS256', kid: 'fixture-key' })
          .setIssuer(SOCIAL_AUTH.telegramIssuer)
          .setAudience(grant.audience ?? clientId)
          .setSubject(grant.subject)
          .setIssuedAt()
          .setExpirationTime('5m')
          .sign(grant.wrongSignature ? wrongKey.privateKey : key.privateKey);
        createdEmails.add(telegramVerifiedProfile(token).email);
        return Response.json({
          access_token: 'fixture-access-token',
          token_type: 'Bearer',
          expires_in: 300,
          id_token: token,
        });
      }
      return originalFetch(input, options);
    };
    const server = createApplication({
      checkReadiness: async () => {},
      database: database.db,
      frontendBaseUrl: 'http://localhost:8081',
      auth: {
        secret: 'fixture-only-auth-secret-at-least-32-characters',
        baseURL: 'http://127.0.0.1:3000/api/auth',
        production: false,
        social: { telegram: { clientId, clientSecret } },
      },
    }).listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const base = 'http://127.0.0.1:' + address.port;
    function transport() {
      const cookies = new Map<string, string>();
      return async (resource: string, options: RequestInit = {}) => {
        const headers = new Headers(options.headers);
        headers.set('Origin', 'http://localhost:8081');
        headers.set('Cookie', [...cookies].map(([name, value]) => name + '=' + value).join('; '));
        const response = await fetch(base + resource, { ...options, headers, redirect: 'manual' });
        for (const cookie of response.headers.getSetCookie()) {
          const pair = cookie.split(';')[0],
            index = pair.indexOf('=');
          cookies.set(pair.slice(0, index), pair.slice(index + 1));
        }
        return response;
      };
    }
    async function begin(
      request: ReturnType<typeof transport>,
      modifications: Partial<Grant> = {},
    ) {
      const response = await request('/api/auth/sign-in/social', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'telegram',
          callbackURL: 'moneymate://auth-callback?returnTo=home',
          errorCallbackURL: 'moneymate://auth-callback?returnTo=home',
        }),
      });
      assert.equal(response.status, 200);
      const data = (await response.json()) as { url: string };
      const url = new URL(data.url),
        state = url.searchParams.get('state'),
        nonce = url.searchParams.get('nonce'),
        challenge = url.searchParams.get('code_challenge');
      assert.ok(state && nonce && challenge);
      assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
      assert.equal(url.searchParams.get('scope'), 'openid profile');
      const code = randomUUID();
      grants.set(code, { nonce, challenge, subject: 'fixture-' + randomUUID(), ...modifications });
      return { code, state };
    }
    try {
      const publicOptions = await (await fetch(base + '/api/auth-options')).json();
      assert.deepEqual(publicOptions, { google: false, telegram: true });
      for (const tamper of [
        { wrongSignature: true },
        { wrongNonce: true },
        { audience: 'wrong-client' },
      ]) {
        const request = transport(),
          flow = await begin(request, tamper);
        const callback = await request('/api/auth/callback/telegram?' + new URLSearchParams(flow));
        assert.ok(new URL(callback.headers.get('location')!).searchParams.get('error'));
        assert.equal(await (await request('/api/auth/get-session')).json(), null);
      }
      // Better Auth uses a rolling 10s window; keep production rate limiting enabled.
      await delay(11000);
      const request = transport(),
        flow = await begin(request);
      const response = await request('/api/auth/callback/telegram?' + new URLSearchParams(flow));
      assert.equal(response.status, 302);
      const appReturn = new URL(response.headers.get('location')!);
      assert.equal(appReturn.protocol, 'moneymate:');
      assert.equal(appReturn.hostname, 'auth-callback');
      assert.equal(appReturn.searchParams.get('returnTo'), 'home');
      assert.ok(appReturn.searchParams.get('cookie')); // Better Auth Expo plugin transfers its own session cookie.

      assert.equal(new URL(response.headers.get('location')!).searchParams.get('error'), null);
      const active = (await (await request('/api/auth/get-session')).json()) as {
        user: { id: string; email: string };
        session: { id: string };
      };
      assert.ok(active?.user?.id);
      assert.ok(active.user.email.endsWith('@telegram.moneymate.invalid'));
      const userId = active.user.id;
      assert.equal(
        (await database.db.select().from(CategoryModel).where(eq(CategoryModel.userId, userId)))
          .length > 0,
        true,
      );
      assert.equal(
        ((await (await request('/api/users/me/security')).json()) as { hasPassword: boolean })
          .hasPassword,
        false,
      );
      await database.db
        .update(SessionModel)
        .set({ createdAt: new Date(Date.now() - 6 * 60000) })
        .where(eq(SessionModel.id, active.session.id));
      const password = 'fixture-password-at-least-12!';
      const setPassword = () =>
        request('/api/users/me/password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ newPassword: password }),
        });
      assert.equal((await setPassword()).status, 403);
      await database.db
        .update(SessionModel)
        .set({ createdAt: new Date() })
        .where(eq(SessionModel.id, active.session.id));
      assert.equal((await setPassword()).status, 200);
      assert.equal((await setPassword()).status, 409);
      // Explicit linking must support Telegram's absent email, but never steal an existing provider account.
      const primary = transport();
      const email = 'social-link-' + randomUUID() + '@example.invalid';
      createdEmails.add(email);
      const registration = await primary('/api/auth/sign-up/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Primary fixture',
          email,
          password: 'primary-fixture-password!',
        }),
      });
      assert.equal(registration.status, 200);
      const primaryUser = ((await registration.json()) as { user: { id: string } }).user;
      async function linkSubject(subject: string) {
        const response = await primary('/api/auth/link-social', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            provider: 'telegram',
            callbackURL: 'http://localhost:8081/auth-callback?returnTo=profile',
            errorCallbackURL: 'http://localhost:8081/auth-callback?returnTo=profile',
          }),
        });
        assert.equal(response.status, 200);
        const url = new URL(((await response.json()) as { url: string }).url);
        const code = randomUUID();
        grants.set(code, {
          subject,
          nonce: url.searchParams.get('nonce')!,
          challenge: url.searchParams.get('code_challenge')!,
        });
        return primary(
          '/api/auth/callback/telegram?' +
            new URLSearchParams({ code, state: url.searchParams.get('state')! }),
        );
      }
      const stolen = await linkSubject(grants.get(flow.code)!.subject);
      assert.equal(
        new URL(stolen.headers.get('location')!).searchParams.get('error'),
        'account_already_linked_to_different_user',
      );
      const linkedSubject = 'linked-' + randomUUID();
      const linked = await linkSubject(linkedSubject);
      assert.equal(new URL(linked.headers.get('location')!).searchParams.get('error'), null);
      const primaryAccounts = await database.db
        .select()
        .from(AuthAccountModel)
        .where(eq(AuthAccountModel.userId, primaryUser.id));
      assert.ok(
        primaryAccounts.some(
          (account) => account.providerId === 'telegram' && account.accountId === linkedSubject,
        ),
      );
      assert.equal(
        (await database.db.select().from(UserModel).where(eq(UserModel.id, primaryUser.id)))[0]
          .email,
        email,
      );
      const accounts = await database.db
        .select()
        .from(AuthAccountModel)
        .where(eq(AuthAccountModel.userId, userId));
      const credential = accounts.find((account) => account.providerId === 'credential');
      assert.ok(credential?.password);
      assert.notEqual(credential.password, password);
      assert.equal(
        (
          await request('/api/users/me/verify-password', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password }),
          })
        ).status,
        200,
      );
    } finally {
      globalThis.fetch = originalFetch;
      for (const email of createdEmails) {
        const users = await database.db.select().from(UserModel).where(eq(UserModel.email, email));
        for (const user of users) {
          await database.db.delete(CategoryModel).where(eq(CategoryModel.userId, user.id));
          await database.db.delete(UserModel).where(eq(UserModel.id, user.id));
        }
      }
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await database.pool.end();
    }
  },
);
