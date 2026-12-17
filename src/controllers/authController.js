
import {
  createUserSession,
  revokeUserSession,
  recoverUserCsrf,
} from '../services/sessionService.js';

import {
  hasPermission,
} from '../utils/permissions.js';

import {
  ARENA_SESSION_COOKIE as COOKIE,
  sessionCookie,
  sessionCookieOptions,
} from '../utils/sessionCookie.js';

import {
  consumeLoginAttempt,
} from '../services/authThrottleService.js';

import {
  requestUserPasswordReset,
  consumeUserPasswordReset,
  changeUserPassword,
} from '../services/passwordService.js';

export function createAuthController({
  config,
  database,
  deliverReset,
  logger = console,
}) {
  const cookieOptions =
    sessionCookieOptions(config);

  async function login(req, res) {
    const {
      slug,
      email,
      password,
    } = req.body || {};

    if (
      typeof slug !== 'string' ||
      slug.length > 80 ||
      typeof email !== 'string' ||
      email.length > 254 ||
      typeof password !== 'string' ||
      password.length > 1024
    ) {
      return res.status(400).json({
        error: 'Dados inválidos',
      });
    }

    const allowed = await consumeLoginAttempt(
      database,
      {
        ip: req.ip,
        slug,
        email,
      }
    );

    if (!allowed) {
      return res.status(429).json({
        error:
          'Muitas tentativas; tente novamente mais tarde',
      });
    }

    const issued = await createUserSession(
      database,
      {
        slug,
        email,
        password,
      }
    );

    if (!issued) {
      return res.status(401).json({
        error: 'Credenciais inválidas',
      });
    }

    res.cookie(COOKIE, issued.token, {
      ...cookieOptions,
      expires: issued.expiresAt,
    });

    return res.json({
      csrfToken: issued.csrf,
      expiresAt: issued.expiresAt,
    });
  }

  async function forgotPassword(req, res) {
    const { slug, email } = req.body || {};

    if (
      typeof slug !== 'string' ||
      slug.length > 80 ||
      typeof email !== 'string' ||
      email.length > 254
    ) {
      return res.status(400).json({
        error: 'Dados inválidos',
      });
    }

    const allowed = await consumeLoginAttempt(
      database,
      {
        ip: req.ip,
        slug,
        email,
      }
    );

    if (!allowed) {
      return res.status(429).json({
        error:
          'Muitas tentativas; tente novamente mais tarde',
      });
    }

    if (deliverReset) {
      setImmediate(() => {
        void requestUserPasswordReset(
          database,
          { slug, email },
          deliverReset
        ).catch(() =>
          logger.error(
            'Falha na solicitação de recuperação de senha'
          )
        );
      });
    }

    return res.json({
      message:
        'Se os dados estiverem corretos, as instruções serão enviadas.',
    });
  }

  async function resetPassword(req, res) {
    const { token, password } =
      req.body || {};

    if (
      typeof token !== 'string' ||
      token.length < 40 ||
      token.length > 100 ||
      typeof password !== 'string' ||
      password.length < 12 ||
      password.length > 1024
    ) {
      return res.status(400).json({
        error: 'Dados inválidos',
      });
    }

    const allowed = await consumeLoginAttempt(
      database,
      {
        ip: req.ip,
        slug: 'reset',
        email: token,
      }
    );

    if (!allowed) {
      return res.status(429).json({
        error:
          'Muitas tentativas; tente novamente mais tarde',
      });
    }

    const consumed =
      await consumeUserPasswordReset(
        database,
        token,
        password
      );

    if (!consumed) {
      return res.status(400).json({
        error: 'Link inválido ou expirado',
      });
    }

    return res.json({
      message: 'Senha redefinida.',
    });
  }

  function me(req, res) {
    const user = req.arenaSession.user;

    const rolePermissions =
      user.role.permissions.map(
        (item) => item.permission
      );

    const names = new Set([
      ...rolePermissions,
      ...user.permissions.map(
        (item) => item.permission
      ),
    ]);

    return res.json({
      id: user.id,
      name: user.name,

      arena: {
        id: user.arena.id,
        name: user.arena.name,
      },

      role: user.role.kind,

      permissions: [...names].filter(
        (name) =>
          hasPermission(
            rolePermissions,
            user.permissions,
            name
          )
      ),
    });
  }

  async function csrf(req, res) {
    const csrfToken = await recoverUserCsrf(
      database,
      req.arenaSession,
      sessionCookie(req)
    );

    if (!csrfToken) {
      return res.status(401).json({
        error: 'Autenticação necessária',
      });
    }

    return res.json({ csrfToken });
  }

  async function logout(req, res) {
    await revokeUserSession(
      database,
      req.arenaSession
    );

    res.clearCookie(
      COOKIE,
      cookieOptions
    );

    return res.status(204).end();
  }

  async function changePassword(req, res) {
    const {
      currentPassword,
      newPassword,
    } = req.body || {};

    if (
      typeof currentPassword !== 'string' ||
      currentPassword.length > 1024 ||
      typeof newPassword !== 'string' ||
      newPassword.length < 12 ||
      newPassword.length > 1024
    ) {
      return res.status(400).json({
        error: 'Dados inválidos',
      });
    }

    const allowed = await consumeLoginAttempt(
      database,
      {
        ip: req.ip,
        slug: 'password-change',
        email: req.arenaSession.userId,
      }
    );

    if (!allowed) {
      return res.status(429).json({
        error:
          'Muitas tentativas; tente novamente mais tarde',
      });
    }

    const changed = await changeUserPassword(
      database,
      req.arenaSession,
      currentPassword,
      newPassword
    );

    if (!changed) {
      return res.status(400).json({
        error:
          'Não foi possível alterar a senha',
      });
    }

    res.clearCookie(
      COOKIE,
      cookieOptions
    );

    return res.json({
      message:
        'Senha alterada. Entre novamente.',
    });
  }

  return {
    login,
    forgotPassword,
    resetPassword,
    me,
    csrf,
    logout,
    changePassword,
  };
}
