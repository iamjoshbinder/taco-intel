import { Router } from "express";
import { getAlerts, dismissAlert } from "../services/alerts.js";

const router = Router();

// GET /api/alerts
router.get("/", (req, res) => {
  const limit = parseInt(req.query.limit) || 50;
  const alerts = getAlerts(limit);
  res.json(alerts);
});

// PUT /api/alerts/:id/dismiss
router.put("/:id/dismiss", (req, res) => {
  dismissAlert(req.params.id);
  res.json({ ok: true });
});

export default router;
