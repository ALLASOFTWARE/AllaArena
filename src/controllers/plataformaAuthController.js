
import {
  createPlatformSession,
  revokePlatformSession,
} from '../services/plataformaSessionService.js';

import {
  csrfForSession,
} from '../services/sessionService.js';

import {
  consumeLoginAttempt,
} from '../services/authThrottleService.js';

import {
  requestPlatformReset,
  consumePlatformReset,
  changePlatformPassword,
} from '../services/plataformaPasswordService.js';

import {
  PLATFORM_SESSION_COOKIE,
  platformCookie,
  platformCookieOptions,
} from '../utils/plataformaCookie.js';

export function createPlataformaAuthController({
  config,
  database,
  deliverReset,
  logger = console,
}) {
  const cookieOptions =
    platformCookieOptions(config);

  async function login(req, res) {
    const { email, password } = req.body || {};

    if (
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
        slug: 'platform',
        email,
      }
    );

    if (!allowed) {
      return res.status(429).json({
        error: 'Muitas tentativas; tente novamente mais tarde',
      });
    }

    const issued = await createPlatformSession(
      database,
      { email, password }
    );

    if (!issued) {
      return res.status(401).json({
        error: 'Credenciais inválidas',
      });
    }

    res.cookie(
      PLATFORM_SESSION_COOKIE,
      issued.token,
      {
        ...cookieOptions,
        expires: issued.expiresAt,
      }
    );

    return res.json({
      csrfToken: issued.csrf,
      expiresAt: issued.expiresAt,
    });
  }

  async function forgotPassword(req, res) {
    const { email } = req.body || {};

    if (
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
        slug: 'platform-reset-request',
        email,
      }
    );

    if (!allowed) {
      return res.status(429).json({
        error: 'Muitas tentativas; tente novamente mais tarde',
      });
    }

    if (deliverReset) {
      setImmediate(() => {
        void requestPlatformReset(
          database,
          email,
          deliverReset
        ).catch(() => {
          logger.error(
            'Falha na solicitação de recuperação de plataforma'
          );
        });
      });
    }

    return res.json({
      message:
        'Se os dados estiverem corretos, as instruções serão enviadas.',
    });
  }

  async function resetPassword(req, res) {
    const { token, password } = req.body || {};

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
        slug: 'platform-reset',
        email: token,
      }
    );

    if (!allowed) {
      return res.status(429).json({
        error: 'Muitas tentativas; tente novamente mais tarde',
      });
    }

    const changed = await consumePlatformReset(
      database,
      token,
      password
    );

    if (!changed) {
      return res.status(400).json({
        error: 'Link inválido ou expirado',
      });
    }

    return res.json({
      message: 'Senha redefinida.',
    });
  }

  function me(req, res) {
    const user = req.platformSession.user;

    return res.json({
      id: user.id,
      name: user.name,
      email: user.email,
    });
  }

  function csrf(req, res) {
    return res.json({
      csrfToken: csrfForSession(
        platformCookie(req)
      ),
    });
  }

  async function logout(req, res) {
    await revokePlatformSession(
      database,
      req.platformSession
    );

    res.clearCookie(
      PLATFORM_SESSION_COOKIE,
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
        slug: 'platform-password-change',
        email: req.platformSession.userId,
      }
    );

    if (!allowed) {
      return res.status(429).json({
        error: 'Muitas tentativas; tente novamente mais tarde',
      });
    }

    const changed = await changePlatformPassword(
      database,
      req.platformSession,
      currentPassword,
      newPassword
    );

    if (!changed) {
      return res.status(400).json({
        error: 'Não foi possível alterar a senha',
      });
    }

    res.clearCookie(
      PLATFORM_SESSION_COOKIE,
      cookieOptions
    );

    return res.json({
      message: 'Senha alterada. Entre novamente.',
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
