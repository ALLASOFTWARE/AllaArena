
export function createErrorHandler(
  logger = console
) {
  return function errorHandler(
    error,
    _req,
    res,
    next
  ) {
    if (res.headersSent) {
      return next(error);
    }

    if (error.type === 'entity.parse.failed') {
      return res.status(400).json({
        error: 'JSON inválido',
      });
    }

    if (error.type === 'entity.too.large') {
      return res.status(413).json({
        error: 'Conteúdo excede o limite',
      });
    }

    logger.error(
      'Erro interno da aplicação'
    );

    return res.status(500).json({
      error: 'Erro interno',
    });
  };
}
