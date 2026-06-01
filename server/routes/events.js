import { Router } from "express";
import db from "../db.js";
import { processEvent } from "../services/eventIngest.js";

const router = Router();

// GET /api/events - list events with optional filters
router.get("/", (req, res) => {
  const { type, limit = 100, offset = 0 } = req.query;
  let query = "SELECT * FROM events";
  const params = [];

  if (type) {
    query += " WHERE type = ?";
    params.push(type);
  }

  query += " ORDER BY id DESC LIMIT ? OFFSET ?";
  params.push(parseInt(limit), parseInt(offset));

  const events = db.prepare(query).all(...params);
  res.json(events);
});

// POST /api/events - add manual event
router.post("/", (req, res) => {
  const { type, step, source = "Manual", text } = req.body;

  if (!text || !type || !step) {
    return res.status(400).json({ error: "type, step, and text are required" });
  }

  const result = processEvent(text, source, type, parseInt(step));
  if (!result) {
    return res.status(400).json({ error: "Failed to process event" });
  }

  // Emit via socket if available
  const io = req.app.get("io");
  if (io) {
    io.emit("newEvent", result.event);
    if (result.alert) io.emit("newAlert", result.alert);
  }

  res.status(201).json(result.event);
});

// DELETE /api/events/:id
router.delete("/:id", (req, res) => {
  db.prepare("DELETE FROM events WHERE id = ?").run(req.params.id);
  res.json({ ok: true });
});

export default router;
