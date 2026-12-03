import * as payoffService from "../services/payoff.service.js";

export async function borrowerCreate(req, res, next) {
  try {
    const result = await payoffService.borrowerCreate(req.user, {
      loanId: req.body?.loanId,
      type: req.body?.type,
      amount: req.body?.amount,
      note: req.body?.note,
    });
    res.status(201).json({ ok: true, ...result });
  } catch (err) {
    next(err);
  }
}

export async function borrowerList(req, res, next) {
  try {
    res.json({ ok: true, requests: await payoffService.borrowerListRequests(req.user) });
  } catch (err) {
    next(err);
  }
}

export async function borrowerPay(req, res, next) {
  try {
    const result = await payoffService.borrowerPay(req.user, req.params.requestId);
    res.json({ ok: true, ...result });
  } catch (err) {
    next(err);
  }
}

export async function lenderList(req, res, next) {
  try {
    res.json({ ok: true, requests: await payoffService.lenderListRequests(req.user) });
  } catch (err) {
    next(err);
  }
}

export async function lenderDecide(req, res, next) {
  try {
    const result = await payoffService.lenderDecide(req.user, req.params.requestId, {
      status: req.body?.status,
      reason: req.body?.reason,
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    next(err);
  }
}