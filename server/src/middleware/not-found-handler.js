export default function notFoundHandler(request, _response, next) {
  const error = new Error(`Route not found: ${request.method} ${request.path}`);
  error.status = 404;
  next(error);
}
