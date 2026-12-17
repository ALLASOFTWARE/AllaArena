
export function health(_req, res) {
  return res.json({
    status: 'ok',
  });
}

export function createDatabaseHealth(
  database,
  logger = console
) {
  return async function databaseHealth(
    _req,
    res
  ) {
    try {
      await database.$queryRaw`SELECT 1`;

      return res.json({
        status: 'ok',
      });
    } catch {
      logger.error(
        'Falha na verificação do banco'
      );

      return res.status(503).json({
        status: 'unavailable',
      });
    }
  };
}
