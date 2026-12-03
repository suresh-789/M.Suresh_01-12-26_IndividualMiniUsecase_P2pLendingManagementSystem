import * as adminService from "../services/admin.service.js";

export async function stats(req, res, next) {
  try {
    res.json({ ok: true, stats: await adminService.stats() });
  } catch (err) {
    next(err);
  }
}

export async function list(req, res, next) {
  try {
    const applications = await adminService.list({
      status: req.query.status,
      search: req.query.search,
    });
    res.json({ ok: true, applications });
  } catch (err) {
    next(err);
  }
}

export async function details(req, res, next) {
  try {
    res.json({ ok: true, application: await adminService.details(req.params.id) });
  } catch (err) {
    next(err);
  }
}

export async function decide(req, res, next) {
  try {
    const result = await adminService.decide({
      admin: req.user,
      id: req.params.id,
      newStatus: req.body?.newStatus,
      reason: req.body?.reason,
    });
    res.json({ ok: true, application: result });
  } catch (err) {
    next(err);
  }
}

export async function history(req, res, next) {
  try {
    res.json({ ok: true, history: await adminService.history(req.params.id) });
  } catch (err) {
    next(err);
  }
}

export async function listUsers(req, res, next) {
  try {
    const users = await adminService.listUsers({ role: req.query.role, search: req.query.search });
    res.json({ ok: true, users });
  } catch (err) {
    next(err);
  }
}

export async function userDetails(req, res, next) {
  try {
    res.json({ ok: true, ...(await adminService.userDetails(req.user, req.params.id)) });
  } catch (err) {
    next(err);
  }
}

export async function updateUserRole(req, res, next) {
  try {
    const result = await adminService.updateUserRole(req.user, req.params.id, req.body?.role);
    res.json({ ok: true, ...result });
  } catch (err) {
    next(err);
  }
}

export async function deleteUser(req, res, next) {
  try {
    const result = await adminService.deleteUser(req.user, req.params.id);
    res.json({ ok: true, ...result });
  } catch (err) {
    next(err);
  }
}