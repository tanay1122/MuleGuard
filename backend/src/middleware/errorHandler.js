export function notFound(req, res) {
  res.status(404).json({ error: "Not found" });
}

export function errorHandler(err, req, res, _next) {
  // Handle CORS origin rejection with a clean 403 instead of 500
  if (err.message && err.message.startsWith("CORS:")) {
    console.warn("[cors]", err.message, "origin:", req.headers.origin);
    return res.status(403).json({ error: "Forbidden: origin not allowed" });
  }
  console.error(`[error] ${req.method} ${req.originalUrl} ->`, err);
  const status = err.status || 500;
  // Never leak stack / SQL / secrets in production. 4xx and explicit 503 config
  // errors keep their message; unexpected 500s are masked in production only.
  const isProd = process.env.NODE_ENV === "production";
  const message = status === 500 && isProd ? "Internal server error" : err.message;
  res.status(status).json({ error: message, ...(err.details ? { details: err.details } : {}) });
}
