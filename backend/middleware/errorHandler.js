export function errorHandler(err, req, res, next) {
  const status = err.status || 500;
  if (status >= 500) {
    console.error(err);
  }
  res.status(status).json({ ok: false, error: err.message || "Server error." });
}

export function notFound(req, res) {
  res.status(404).json({ ok: false, error: "Not found." });
}