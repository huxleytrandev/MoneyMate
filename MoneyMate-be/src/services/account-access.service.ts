import { fromNodeHeaders } from 'better-auth/node';
import type { IncomingHttpHeaders } from 'node:http';
import { setInitialPasswordSchema } from '../schemas/user.schema.ts';
import { SOCIAL_AUTH } from '../constants/social-auth.constant.ts';
import { userRepository } from '../repositories/user.repository.ts';
import { withUserWrite } from '../repositories/finance.repository.ts';
import { AppError } from '../utils/app-error.ts';
import type { Database } from '../types/database.types.ts';
import type { Authentication } from '../types/auth.types.ts';
export function accountAccessService(database: Database, auth: Authentication) {
  async function requireSession(userId: string, headers: IncomingHttpHeaders) {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(headers) });
    if (!session || session.user.id !== userId)
      throw new AppError(401, 'Phiên đăng nhập không hợp lệ.');
    return session;
  }
  function fresh(createdAt: Date) {
    const age = Date.now() - new Date(createdAt).getTime();
    return age >= 0 && age < SOCIAL_AUTH.freshSessionMs;
  }
  async function status(userId: string, headers: IncomingHttpHeaders) {
    const [credential, session] = await Promise.all([
      userRepository(database).credential(userId),
      requireSession(userId, headers),
    ]);
    return {
      hasPassword: !!credential?.password,
      canSetPassword: !credential?.password && fresh(session.session.createdAt),
    };
  }
  async function setInitialPassword(input: {
    userId: string;
    headers: IncomingHttpHeaders;
    body: unknown;
  }) {
    const body = setInitialPasswordSchema.parse(input.body);
    return withUserWrite(database, input.userId, async (transaction) => {
      const session = await requireSession(input.userId, input.headers);
      if (!fresh(session.session.createdAt))
        throw new AppError(
          403,
          'Hãy đăng xuất và đăng nhập lại trước khi thiết lập mật khẩu lần đầu.',
        );
      if ((await userRepository(transaction).credential(input.userId))?.password)
        throw new AppError(409, 'Tài khoản đã có mật khẩu. Hãy dùng chức năng đổi mật khẩu.');
      await auth.api.setPassword({ headers: fromNodeHeaders(input.headers), body });
      return { ok: true };
    });
  }
  return { status, setInitialPassword };
}
