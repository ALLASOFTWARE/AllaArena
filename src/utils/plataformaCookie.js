
export const PLATFORM_SESSION_COOKIE =
  'platform_session';

export function platformCookie(req) {
  const values = (req.headers.cookie || '')
    .split(';')
    .map((part) => part.trim())
    .filter((part) =>
      part.startsWith(
        `${PLATFORM_SESSION_COOKIE}=`
      )
    );

  return values.length === 1
    ? values[0].slice(
        PLATFORM_SESSION_COOKIE.length + 1
      )
    : '';
}

export function platformCookieOptions(config) {
  return {
    httpOnly: true,
    sameSite: 'strict',
    secure: config.corsOrigin.startsWith('https:'),
    path: '/platform',
  };
}
