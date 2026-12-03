import * as advisoryService from "../services/advisory.service.js";

export async function borrower(req, res, next) {
  try {
    const advisory = await advisoryService.borrowerAdvice(req.user, {
      requestedAmount: req.body?.requestedAmount,
      tenureMonths: req.body?.tenureMonths,
      interestRate: req.body?.interestRate,
    });
    res.json({ ok: true, advisory });
  } catch (err) {
    next(err);
  }
}

export async function lender(req, res, next) {
  try {
    res.json({ ok: true, advisory: await advisoryService.lenderVerdict(req.user, req.params.id) });
  } catch (err) {
    next(err);
  }
}

export async function admin(req, res, next) {
  try {
    res.json({ ok: true, advisory: await advisoryService.adminVerdict(req.user, req.params.id) });
  } catch (err) {
    next(err);
  }
}