import * as chatService from "../services/chat.service.js";

export async function message(req, res, next) {
  try {
    res.json({ ok: true, ...(await chatService.handleMessage(req.user, req.body?.message)) });
  } catch (err) {
    next(err);
  }
}

export async function list(req, res, next) {
  try {
    res.json({ ok: true, conversations: await chatService.listConversations(req.user) });
  } catch (err) {
    next(err);
  }
}

export async function get(req, res, next) {
  try {
    res.json({ ok: true, conversation: await chatService.getConversation(req.user, req.params.id) });
  } catch (err) {
    next(err);
  }
}

export async function remove(req, res, next) {
  try {
    res.json({ ok: true, ...(await chatService.deleteConversation(req.user, req.params.id)) });
  } catch (err) {
    next(err);
  }
}