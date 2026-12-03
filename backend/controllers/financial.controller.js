import * as financialService from "../services/financial.service.js";

export async function save(req, res, next) {
  try {
    const financial = await financialService.saveFinancial(req.body || {});
    res.status(200).json({ ok: true, financial });
  } catch (err) {
    next(err);
  }
}

export async function get(req, res, next) {
  try {
    const financial = await financialService.getFinancial(req.params.userId);
    res.json({ ok: true, financial });
  } catch (err) {
    next(err);
  }
}