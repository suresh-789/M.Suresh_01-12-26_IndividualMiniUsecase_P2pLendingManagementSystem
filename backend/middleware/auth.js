import User from "../models/User.js";

function fail(message, status) {
  throw Object.assign(new Error(message), { status });
}

function extractUserId(req) {
  return (
    req.headers["x-user-id"] ||
    (req.body && req.body.userId) ||
    (req.params && req.params.userId) ||
    null
  );
}

// Resolves the authenticated user from the x-user-id header (or body/params)
// and attaches it to req.user. Rejects when no valid user is present.
export async function requireAuth(req, res, next) {
  try {
    const userId = extractUserId(req);
    if (!userId) fail("Authentication required.", 401);
    const user = await User.findById(userId);
    if (!user) fail("User not found.", 404);
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

// Authorizes that the authenticated user has one of the given roles.
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) fail("Authentication required.", 401);
    if (!roles.includes(req.user.role)) {
      fail("You do not have permission to perform this action.", 403);
    }
    next();
  };
}