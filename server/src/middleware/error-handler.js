export default function errorHandler(error, _request, response, _next) {
  const status = Number.isInteger(error.status)
    ? error.status
    : error.type === 'entity.parse.failed'
      ? 400
      : error.name === 'ValidationError'
        ? 400
        : error.code === 11000
          ? 409
          : 500;

  response.status(status).json({
    error: {
      message: status >= 500 ? 'Internal server error' : error.message,
      ...(error.details ? { details: error.details } : {}),
    },
  });
}
