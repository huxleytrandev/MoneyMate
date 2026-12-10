import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  emptyAuthValues,
  validateAuthForm,
  visibleAuthErrors,
  submitValidatedAuth,
} from '../src/helpers/auth-form.ts';
import {
  initialPasswordSchema,
  accountChangesSchema,
  loginSchema,
} from '../src/schemas/auth.schema.ts';
import {
  socialAuthError,
  socialReturnTarget,
  visibleAccountEmail,
} from '../src/helpers/social-auth.ts';
const valid = {
  ...emptyAuthValues,
  displayName: '  Nguyễn An  ',
  email: ' USER@EXAMPLE.COM ',
  password: '  secret-123456!  ',
  confirmPassword: '  secret-123456!  ',
};
test('invalid auth input never invokes a login/register request', async () => {
  let calls = 0;
  const result = {
    user: {
      id: 'fixture',
      email: 'user@example.com',
      displayName: 'An',
      timezone: 'Asia/Ho_Chi_Minh',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
  };
  const actions = {
    login: async () => {
      calls++;
      return result;
    },
    register: async () => {
      calls++;
      return result;
    },
  };
  for (const email of [
    '',
    'not-an-email',
    'a@',
    'a'.repeat(255) + '@example.com',
    'telegram.x@telegram.moneymate.invalid',
  ])
    await assert.rejects(
      submitValidatedAuth({ mode: 'register', values: { ...valid, email }, actions }),
    );
  for (const password of ['short', 'x'.repeat(129)])
    await assert.rejects(
      submitValidatedAuth({
        mode: 'register',
        values: { ...valid, password, confirmPassword: password },
        actions,
      }),
    );
  await assert.rejects(
    submitValidatedAuth({
      mode: 'register',
      values: { ...valid, confirmPassword: 'wrong' },
      actions,
    }),
  );
  await assert.rejects(
    submitValidatedAuth({ mode: 'login', values: { ...valid, password: '' }, actions }),
  );
  await assert.rejects(
    submitValidatedAuth({
      mode: 'login',
      values: { ...valid, password: 'x'.repeat(129) },
      actions,
    }),
  );
  assert.equal(calls, 0);
});
test('live validation updates confirmation errors and preserves password whitespace and legacy login', async () => {
  assert.equal(validateAuthForm('register', valid).valid, true);
  const changed = validateAuthForm('register', { ...valid, password: 'different-password' });
  assert.ok(changed.errors.confirmPassword);
  assert.deepEqual(visibleAuthErrors(changed.errors, { email: true }), {});
  assert.ok(visibleAuthErrors(changed.errors, { confirmPassword: true }).confirmPassword);
  let received: unknown;
  await submitValidatedAuth({
    mode: 'register',
    values: valid,
    actions: {
      login: async () => {
        throw Error('unexpected');
      },
      register: async (input) => {
        received = input;
        return { user: {} as never };
      },
    },
  });
  assert.deepEqual(received, { ...valid, displayName: 'Nguyễn An', email: 'user@example.com' });
  assert.equal(loginSchema.safeParse({ email: 'a@example.com', password: 'old' }).success, true);
});
test('security forms validate before requests; social callback cannot choose an external redirect', () => {
  assert.equal(
    initialPasswordSchema.safeParse({ newPassword: 'long-password123', confirmPassword: 'wrong' })
      .success,
    false,
  );
  assert.equal(
    accountChangesSchema.safeParse({ displayName: 'An', email: 'bad', currentPassword: 'valid' })
      .success,
    false,
  );
  assert.equal(
    accountChangesSchema.safeParse({ displayName: 'An', newPassword: 'long-password123' }).success,
    false,
  );
  assert.equal(socialReturnTarget('https://evil.example'), '/home');
  assert.equal(socialReturnTarget('profile'), '/profile');
  assert.equal(visibleAccountEmail('telegram.x@telegram.moneymate.invalid'), '');
  assert.equal(visibleAccountEmail('a@example.com'), 'a@example.com');
  assert.ok(socialAuthError('account_not_linked').includes('Hồ sơ'));
  assert.equal(
    socialAuthError('https://secret.example'),
    'Không thể hoàn tất đăng nhập. Vui lòng thử lại.',
  );
});
