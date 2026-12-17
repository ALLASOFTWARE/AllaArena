
export function noStore(req, res, next) {
  res.set('Cache-Control', 'no-store');

  return next();
}

export function createOriginMiddleware({
  config,
}) {
  return function validateOrigin(
    req,
    res,
    next
  ) {
    if (
      req.get('Origin') !== config.corsOrigin
    ) {
      return res.status(403).json({
        error: 'Origem não permitida',
      });
    }

    return next();
  };
}
