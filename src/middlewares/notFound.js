
export function notFound(_req, res) {
  return res.status(404).json({
    error: 'Rota não encontrada',
  });
}
