export default function validateRequest(schema, property = 'body') {
  return function requestValidator(request, _response, next) {
    const result = schema.safeParse(request[property]);

    if (!result.success) {
      const error = new Error('Request validation failed');
      error.status = 400;
      error.details = result.error.issues.map(({ path, message }) => ({ path, message }));
      next(error);
      return;
    }

    request.validated ??= {};
    request.validated[property] = result.data;
    next();
  };
}
