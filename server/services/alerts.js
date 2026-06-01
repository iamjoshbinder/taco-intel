import db from "../db.js";

/**
 * Create a new alert and return it
 */
export function createAlert(type, message) {
  const stmt = db.prepare("INSERT INTO alerts (type, message) VALUES (?, ?)");
  const result = stmt.run(type, message);
  return {
    id: result.lastInsertRowid,
    ts: new Date().toISOString(),
    type,
    message,
    dismissed: false,
  };
}

/**
 * Get recent alerts
 */
export function getAlerts(limit = 50) {
  return db.prepare("SELECT * FROM alerts WHERE dismissed = 0 ORDER BY id DESC LIMIT ?").all(limit);
}

/**
 * Dismiss an alert
 */
export function dismissAlert(id) {
  db.prepare("UPDATE alerts SET dismissed = 1 WHERE id = ?").run(id);
}

/**
 * Check if a step change warrants an alert
 */
export function checkStepAlert(type, oldStep, newStep, stepData) {
  if (oldStep === newStep) return null;

  const direction = newStep > oldStep ? "ADVANCED" : "REVERTED";
  const message = `${type} playbook ${direction} to Step ${newStep}: ${stepData.label} — Signal: ${stepData.signal}`;

  return createAlert("STEP_CHANGE", message);
}

/**
 * Create an alert for a classified event
 */
export function eventAlert(event, classification) {
  const message = `New ${classification.type} event classified at Step ${classification.step} (${classification.label}): "${event.text.slice(0, 80)}..." — Confidence: ${(classification.confidence * 100).toFixed(0)}%`;
  return createAlert("EVENT_CLASSIFIED", message);
}

/**
 * VIX threshold alerts
 */
const VIX_THRESHOLDS = [20, 25, 30, 35, 40];
let lastVixAlert = 0;

export function checkVixAlert(vixPrice) {
  if (!vixPrice) return null;

  for (const threshold of VIX_THRESHOLDS) {
    if (vixPrice >= threshold && lastVixAlert < threshold) {
      lastVixAlert = threshold;
      return createAlert("VIX_THRESHOLD", `VIX crossed ${threshold} — currently at ${vixPrice.toFixed(2)}. Fear levels elevated.`);
    }
  }

  // Reset if VIX drops below lowest threshold
  if (vixPrice < VIX_THRESHOLDS[0]) {
    lastVixAlert = 0;
  }

  return null;
}

/**
 * Friday evening heightened monitoring alert
 */
export function checkFridayAlert() {
  const now = new Date();
  const etHour = now.getUTCHours() - 4; // rough ET offset
  const day = now.getDay();

  if (day === 5 && etHour >= 16 && etHour <= 17) {
    return createAlert("FRIDAY_WATCH", "HEIGHTENED MONITORING: Friday after-hours window active. This is the 'signature move' window. Watch for tariff escalation or military action announcements.");
  }

  return null;
}
