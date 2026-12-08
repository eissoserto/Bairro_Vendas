export class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

// Repassa erros de funções async para o tratador de erros do Express.
export const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

export function notFound(req, res) {
  res.status(404).json({ error: { code: 'not_found', message: 'Rota não encontrada.' } });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  if (err instanceof HttpError) {
    return res.status(err.status).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
  }
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { code: 'invalid_json', message: 'O corpo da requisição não é um JSON válido.' } });
  }
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ error: { code: 'payload_too_large', message: 'Corpo da requisição grande demais.' } });
  }

  // Erro inesperado: registra no servidor (sem dados sensíveis) e responde de forma genérica.
  console.error('[erro]', req.method, req.path, err && err.code ? `(${err.code})` : '', err && err.message);
  return res.status(500).json({ error: { code: 'internal_error', message: 'Erro interno. Tente novamente.' } });
}