import * as loanService from "../services/loan.service.js";

export function config(req, res) {
  res.json({ ok: true, policy: loanService.getPolicy() });
}

export function preview(req, res, next) {
  try {
    const result = loanService.preview(req.body || {});
    res.json({ ok: true, preview: result });
  } catch (err) {
    next(err);
  }
}

export async function apply(req, res, next) {
  try {
    const application = await loanService.apply({
      user: req.user,
      requestedAmount: req.body?.requestedAmount,
      loanPurpose: req.body?.loanPurpose,
      tenureMonths: req.body?.tenureMonths,
      interestRate: req.body?.interestRate,
    });
    res.status(201).json({ ok: true, application });
  } catch (err) {
    next(err);
  }
}

export async function list(req, res, next) {
  try {
    const applications = await loanService.listByUser(req.user);
    res.json({ ok: true, applications });
  } catch (err) {
    next(err);
  }
}

export async function getOne(req, res, next) {
  try {
    const application = await loanService.getOne(req.user, req.params.id);
    res.json({ ok: true, application });
  } catch (err) {
    next(err);
  }
}