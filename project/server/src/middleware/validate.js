import { HttpError } from "../utils/httpError.js";

/**
 * Validate req[source] (body/query/params) with a Zod schema.
 * Replaces req[source] with the parsed value on success.
 */
export function validate(schema, source = "body") {
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        path: issue.path.join(".") || source,
        message: issue.message,
      }));
      return next(new HttpError(400, "Validation failed.", details));
    }
    if (source === "query") {
      // req.query is a getter in Express 5; store parsed values separately.
      req.validatedQuery = result.data;
    } else {
      req[source] = result.data;
    }
    next();
  };
}

export function getQuery(req) {
  return req.validatedQuery || req.query || {};
}

export function parseObjectId(value, label = "identifier") {
  if (!/^[a-f\d]{24}$/i.test(String(value || ""))) {
    throw new HttpError(400, `Invalid ${label}.`);
  }
  return String(value);
}
