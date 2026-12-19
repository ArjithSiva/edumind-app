/**
 * Express middleware factory for zod request body validation.
 */
export function validateBody(schema) {
  return (req, _res, next) => {
    req.body = schema.parse(req.body);
    next();
  };
}
