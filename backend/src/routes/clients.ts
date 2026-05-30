import { Router, type Request, type Response } from "express";
import { NewClientBody, UpdateClientBody, NewNoteBody } from "../schema/client.js";
import { store } from "../store/memory-store.js";

export function clientsRouter(): Router {
  const router = Router();

  router.get("/clients", (_req: Request, res: Response) => {
    return res.json(store.listClients());
  });

  router.get("/clients/:id", (req: Request, res: Response) => {
    const id = req.params["id"];
    if (!id) return res.status(400).json({ error: "missing_id" });
    const client = store.getClient(id);
    if (!client) return res.status(404).json({ error: "not_found" });
    return res.json(client);
  });

  router.post("/clients", (req: Request, res: Response) => {
    const parsed = NewClientBody.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ error: "invalid_request", issues: parsed.error.issues });
    }
    const client = store.addClient({ ...parsed.data, active: true });
    return res.status(201).json(client);
  });

  router.patch("/clients/:id", (req: Request, res: Response) => {
    const id = req.params["id"];
    if (!id) return res.status(400).json({ error: "missing_id" });
    const parsed = UpdateClientBody.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ error: "invalid_request", issues: parsed.error.issues });
    }
    const client = store.updateClient(id, parsed.data);
    if (!client) return res.status(404).json({ error: "not_found" });
    return res.json(client);
  });

  router.get("/clients/:id/sent-log", (req: Request, res: Response) => {
    const id = req.params["id"];
    if (!id) return res.status(400).json({ error: "missing_id" });
    const client = store.getClient(id);
    if (!client) return res.status(404).json({ error: "not_found" });
    return res.json(store.getSentLog(id));
  });

  router.post("/clients/:id/notes", (req: Request, res: Response) => {
    const id = req.params["id"];
    if (!id) return res.status(400).json({ error: "missing_id" });
    const client = store.getClient(id);
    if (!client) return res.status(404).json({ error: "not_found" });

    const parsed = NewNoteBody.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ error: "invalid_request", issues: parsed.error.issues });
    }

    const { category, note_body, captured_by, date } = parsed.data;
    const today = date ?? new Date().toISOString().slice(0, 10);
    const bullet = `- [${today}] (${category}) ${note_body}  -- ${captured_by}`;

    store.addNote({ bullet, client_id: id, added_at: new Date().toISOString() });
    return res.status(201).json({ ok: true, bullet });
  });

  return router;
}
