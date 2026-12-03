// Validates req.body / req.query with a zod schema and replaces it with the parsed (clean) data.
const HttpError = require('../utils/HttpError');

const validate = (schema, source = 'body') => (req, res, next) => {
  const result = schema.safeParse(req[source]);
  if (!result.success) {
    const details = result.error.issues.map((i) => ({
      field: i.path.join('.') || source,
      message: i.message,
    }));
    throw new HttpError(400, 'Validation failed', details);
  }
  if (source === 'query') {
    req.validatedQuery = result.data; // req.query is read-only in Express 5
  } else {
    req[source] = result.data;
  }
  next();
};

// Parses a numeric route param like :projectId
const idParam = (req, name) => {
  const n = Number(req.params[name]);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, `Invalid ${name}`);
  return n;
};

module.exports = { validate, idParam };