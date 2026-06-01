import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const tariffPlaybook = JSON.parse(readFileSync(join(__dirname, "..", "data", "tariff-playbook.json"), "utf8"));
const conflictPlaybook = JSON.parse(readFileSync(join(__dirname, "..", "data", "conflict-playbook.json"), "utf8"));

// Key accounts to monitor
const TRUMP_ACCOUNTS = ["realdonaldtrump", "potus", "potus47"];
const ADMIN_ACCOUNTS = ["secbessent", "howardlutnick", "peloton_navarro"];

// Context-aware keyword patterns for each playbook step
const TARIFF_PATTERNS = [
  { step: 1, patterns: [/\b(considering|looking at|reviewing|exploring)\b.*\b(tariff|trade|import)/i, /\bcould\b.*\btariff/i] },
  { step: 2, patterns: [/\b(\d{2,3})%\s*tariff/i, /tariff.*\bannounce/i, /effective\s*immediately/i, /reciprocal\s*tariff/i] },
  { step: 3, patterns: [/\b(rally|bounce|recovery)\b.*\b(fail|fade|reverse)/i, /fresh\s*low/i, /dead\s*cat/i] },
  { step: 4, patterns: [/friday.*\b(escalat|expand|additional|double)/i, /after\s*(market|hours|close).*tariff/i] },
  { step: 5, patterns: [/\b(retaliat|counter|respond)\b/i, /\bcountermeasure/i] },
  { step: 6, patterns: [/working\s*on/i, /talks\s*(are|have)\s*(happening|been)/i, /good\s*(call|conversation|talk)/i, /productive/i] },
  { step: 7, patterns: [/futures.*gap\s*(up|higher)/i, /momentum.*fade/i] },
  { step: 8, patterns: [/bessent/i, /constructive.*negotiat/i, /treasury\s*secretary/i] },
  { step: 9, patterns: [/framework/i, /timeline/i, /close\s*to\s*(a\s*)?deal/i, /lutnick/i, /navarro/i] },
  { step: 10, patterns: [/deal\s*(announce|sign|reach)/i, /trade\s*deal/i, /historic\s*(deal|agreement)/i, /record\s*high/i] },
  { step: 11, patterns: [/next\s*target/i, /new\s*tariff/i, /cycle\s*reset/i] },
];

const CONFLICT_PATTERNS = [
  { step: 1, patterns: [/unnamed\s*official/i, /sources?\s*(say|suggest|report)/i, /\bUS\s*is\s*considering\b/i, /contingency/i] },
  { step: 2, patterns: [/military\s*assets?\s*(moved|deploy)/i, /carrier\s*(group|strike)/i, /all\s*options/i, /briefed\s*allies/i] },
  { step: 3, patterns: [/\b(airstrike|strike|bomb|sanction|deploy)\b/i, /military\s*action/i, /friday\s*(night|evening)/i] },
  { step: 4, patterns: [/risk\s*premium/i, /worst\s*case/i, /safe\s*haven/i, /bond\s*yields?\s*(fall|drop|plunge)/i] },
  { step: 5, patterns: [/\bforever\b.*\bwar\b/i, /unlimited\s*(weapons?|power|capability)/i, /total\s*destruction/i] },
  { step: 6, patterns: [/third\s*dip/i, /capitulat/i, /structural\s*(low|change|position)/i, /panic\s*sell/i] },
  { step: 7, patterns: [/ending\s*soon/i, /secret\s*(talks?|negotiat)/i, /de-?escalat/i, /openness\s*to\s*talks/i] },
  { step: 8, patterns: [/ceasefire/i, /\bframework\b/i, /concession/i, /back[\s-]*channel/i] },
  { step: 9, patterns: [/deal\s*(announce|sign)/i, /peace\s*(deal|agreement)/i, /\bvictory\b/i] },
  { step: 10, patterns: [/record\s*high/i, /repricing\s*complete/i, /risk\s*premium.*unwind/i] },
];

/**
 * Classify an event text and determine which playbook step it matches.
 * Returns { type, step, confidence } or null if no match.
 */
export function classifyEvent(text, source = "") {
  const results = [];

  // Check tariff patterns
  for (const { step, patterns } of TARIFF_PATTERNS) {
    let matchCount = 0;
    for (const pattern of patterns) {
      if (pattern.test(text)) matchCount++;
    }
    if (matchCount > 0) {
      results.push({
        type: "TARIFF",
        step,
        confidence: Math.min(matchCount / patterns.length + 0.3, 1.0),
        label: tariffPlaybook[step - 1].label,
        signal: tariffPlaybook[step - 1].signal,
      });
    }
  }

  // Check conflict patterns
  for (const { step, patterns } of CONFLICT_PATTERNS) {
    let matchCount = 0;
    for (const pattern of patterns) {
      if (pattern.test(text)) matchCount++;
    }
    if (matchCount > 0) {
      results.push({
        type: "CONFLICT",
        step,
        confidence: Math.min(matchCount / patterns.length + 0.3, 1.0),
        label: conflictPlaybook[step - 1].label,
        signal: conflictPlaybook[step - 1].signal,
      });
    }
  }

  // Boost confidence if from key accounts
  const sourceLower = source.toLowerCase();
  const isKeyAccount = TRUMP_ACCOUNTS.some((a) => sourceLower.includes(a)) ||
    ADMIN_ACCOUNTS.some((a) => sourceLower.includes(a));

  if (isKeyAccount) {
    results.forEach((r) => (r.confidence = Math.min(r.confidence + 0.2, 1.0)));
  }

  // Friday evening detection (bonus for steps 3-4)
  const now = new Date();
  const isFridayEvening = now.getDay() === 5 && now.getHours() >= 16;
  const isWeekend = now.getDay() === 0 || now.getDay() === 6;

  if (isFridayEvening || isWeekend) {
    results.forEach((r) => {
      if ((r.type === "TARIFF" && r.step === 4) || (r.type === "CONFLICT" && r.step === 3)) {
        r.confidence = Math.min(r.confidence + 0.15, 1.0);
      }
    });
  }

  // Sort by confidence, return top match
  results.sort((a, b) => b.confidence - a.confidence);
  return results.length > 0 ? results[0] : null;
}

/**
 * Get recommendations for a given playbook type and step.
 */
export function getRecommendations(type, step) {
  const playbook = type === "TARIFF" ? tariffPlaybook : conflictPlaybook;
  const stepData = playbook[step - 1];
  if (!stepData) return null;

  return {
    step,
    type,
    label: stepData.label,
    signal: stepData.signal,
    action: stepData.action,
    assets: stepData.assets,
    timing: stepData.timing,
    recommendations: stepData.recommendations || [],
  };
}
