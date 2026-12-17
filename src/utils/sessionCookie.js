
export const ARENA_SESSION_COOKIE =
  'arena_session';

export function sessionCookie(req) {
  const values = (req.headers.cookie || '')
    .split(';')
    .map((part) => part.trim())
    .filter((part) =>
      part.startsWith(
        `${ARENA_SESSION_COOKIE}=`
      )
    );

  return values.length === 1
    ? values[0].slice(
        ARENA_SESSION_COOKIE.length + 1
      )
    : '';
}

export function sessionCookieOptions(config) {
  return {
    httpOnly: true,
    sameSite: 'strict',
    secure: config.corsOrigin.startsWith('https:'),
    path: '/',
  };
}
