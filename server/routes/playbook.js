import { Router } from "express";
import db from "../db.js";
import { getRecommendations } from "../services/classifier.js";
import { checkStepAlert } from "../services/alerts.js";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const tariffPlaybook = JSON.parse(readFileSync(join(__dirname, "..", "data", "tariff-playbook.json"), "utf8"));
const conflictPlaybook = JSON.parse(readFileSync(join(__dirname, "..", "data", "conflict-playbook.json"), "utf8"));

const router = Router();

// GET /api/playbook/state
router.get("/state", (req, res) => {
  const state = db.prepare("SELECT * FROM playbook_state WHERE id = 1").get();
  res.json(state);
});

// PUT /api/playbook/state - update step
router.put("/state", (req, res) => {
  const { tariff_step, conflict_step } = req.body;
  const current = db.prepare("SELECT * FROM playbook_state WHERE id = 1").get();

  const newTariff = tariff_step ?? current.tariff_step;
  const newConflict = conflict_step ?? current.conflict_step;

  db.prepare(
    "UPDATE playbook_state SET tariff_step = ?, conflict_step = ?, updated_at = datetime('now') WHERE id = 1"
  ).run(newTariff, newConflict);

  const io = req.app.get("io");

  // Check for step change alerts
  if (tariff_step && tariff_step !== current.tariff_step) {
    const stepData = tariffPlaybook[newTariff - 1];
    const alert = checkStepAlert("TARIFF", current.tariff_step, newTariff, stepData);
    if (alert && io) io.emit("newAlert", alert);
  }
  if (conflict_step && conflict_step !== current.conflict_step) {
    const stepData = conflictPlaybook[newConflict - 1];
    const alert = checkStepAlert("CONFLICT", current.conflict_step, newConflict, stepData);
    if (alert && io) io.emit("newAlert", alert);
  }

  if (io) {
    io.emit("stateUpdate", { tariff_step: newTariff, conflict_step: newConflict });
  }

  res.json({ tariff_step: newTariff, conflict_step: newConflict });
});

// GET /api/playbook/recommend - get recommendations for current state
router.get("/recommend", (req, res) => {
  const state = db.prepare("SELECT * FROM playbook_state WHERE id = 1").get();
  const tariffRec = getRecommendations("TARIFF", state.tariff_step);
  const conflictRec = getRecommendations("CONFLICT", state.conflict_step);

  res.json({ tariff: tariffRec, conflict: conflictRec });
});

// GET /api/playbook/data - full playbook data
router.get("/data", (req, res) => {
  res.json({ tariff: tariffPlaybook, conflict: conflictPlaybook });
});

export default router;
