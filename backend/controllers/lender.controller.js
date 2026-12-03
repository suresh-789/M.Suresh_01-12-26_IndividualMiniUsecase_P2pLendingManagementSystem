import * as lenderService from "../services/lender.service.js";

export async function dashboard(req, res, next) {
  try {
    res.json({ ok: true, dashboard: await lenderService.dashboard(req.user) });
  } catch (err) {
    next(err);
  }
}

export async function list(req, res, next) {
  try {
    res.json({ ok: true, applications: await lenderService.list(req.user) });
  } catch (err) {
    next(err);
  }
}

export async function details(req, res, next) {
  try {
    res.json({ ok: true, application: await lenderService.details(req.user, req.params.id) });
  } catch (err) {
    next(err);
  }
}

export async function invest(req, res, next) {
  try {
    const result = await lenderService.invest(req.user, {
      loanApplicationId: req.body?.loanApplicationId,
      amount: req.body?.amount,
    });
    res.status(201).json({ ok: true, ...result });
  } catch (err) {
    next(err);
  }
}

export async function listInvestments(req, res, next) {
  try {
    res.json({ ok: true, investments: await lenderService.listInvestments(req.user) });
  } catch (err) {
    next(err);
  }
}

export async function investmentDetails(req, res, next) {
  try {
    res.json({ ok: true, investment: await lenderService.investmentDetails(req.user, req.params.id) });
  } catch (err) {
    next(err);
  }
}

export async function portfolio(req, res, next) {
  try {
    res.json({ ok: true, portfolio: await lenderService.portfolio(req.user) });
  } catch (err) {
    next(err);
  }
}

export async function funding(req, res, next) {
  try {
    res.json({ ok: true, funding: await lenderService.funding(req.user, req.params.id) });
  } catch (err) {
    next(err);
  }
}

export async function recommendations(req, res, next) {
  try {
    res.json({ ok: true, ...(await lenderService.recommendations(req.user)) });
  } catch (err) {
    next(err);
  }
}