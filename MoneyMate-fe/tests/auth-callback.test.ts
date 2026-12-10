import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildAuthCallback } from '../src/helpers/auth-callback.ts';
test('native OAuth returns to MoneyMate rather than backend or Metro', () => {
  const result = new URL(buildAuthCallback({ platform: 'native', target: 'home' }));
  assert.equal(result.protocol, 'moneymate:');
  assert.equal(result.hostname, 'auth-callback');
  assert.equal(result.searchParams.get('returnTo'), 'home');
  assert.equal(
    new URL(buildAuthCallback({ platform: 'native', target: 'profile' })).searchParams.get(
      'returnTo',
    ),
    'profile',
  );
});
test('web callback stays on the frontend origin', () => {
  assert.equal(
    buildAuthCallback({ platform: 'web', target: 'home', webOrigin: 'http://localhost:8081' }),
    'http://localhost:8081/auth-callback?returnTo=home',
  );
  assert.throws(() =>
    buildAuthCallback({ platform: 'web', target: 'home', webOrigin: 'file:///tmp' }),
  );
});
