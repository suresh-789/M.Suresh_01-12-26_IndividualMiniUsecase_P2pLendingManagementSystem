import * as authService from "../services/auth.service.js";

export async function register(req, res, next) {
  try {
    const user = await authService.register(req.body || {});
    res.status(201).json({ ok: true, user });
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const user = await authService.login(req.body || {});
    res.json({ ok: true, user });
  } catch (err) {
    next(err);
  }
}