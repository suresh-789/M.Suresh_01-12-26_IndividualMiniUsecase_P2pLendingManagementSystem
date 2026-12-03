import * as repaymentService from "../services/repayment.service.js";

export async function borrowerList(req, res, next) {
  try {
    res.json({ ok: true, loans: await repaymentService.borrowerList(req.user) });
  } catch (err) {
    next(err);
  }
}

export async function borrowerDetail(req, res, next) {
  try {
    res.json({ ok: true, repayment: await repaymentService.borrowerDetail(req.user, req.params.loanId) });
  } catch (err) {
    next(err);
  }
}

export async function borrowerPay(req, res, next) {
  try {
    const result = await repaymentService.pay(req.user, req.params.repaymentId, req.body?.amount);
    res.json({ ok: true, ...result });
  } catch (err) {
    next(err);
  }
}

export async function adminList(req, res, next) {
  try {
    res.json({ ok: true, repayments: await repaymentService.adminList({ status: req.query.status, search: req.query.search }) });
  } catch (err) {
    next(err);
  }
}

export async function adminStats(req, res, next) {
  try {
    res.json({ ok: true, stats: await repaymentService.adminStats() });
  } catch (err) {
    next(err);
  }
}

export async function adminDetail(req, res, next) {
  try {
    res.json({ ok: true, installment: await repaymentService.adminDetail(req.params.id) });
  } catch (err) {
    next(err);
  }
}

export async function lenderList(req, res, next) {
  try {
    res.json({ ok: true, repayments: await repaymentService.lenderList(req.user) });
  } catch (err) {
    next(err);
  }
}

export async function lenderDetail(req, res, next) {
  try {
    res.json({ ok: true, repayment: await repaymentService.lenderDetail(req.user, req.params.investmentId) });
  } catch (err) {
    next(err);
  }
}