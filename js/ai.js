// KI-Funktionen über die offizielle Anthropic-SDK, direkt vom Gerät aus.
// Der API-Schlüssel liegt nur lokal in der App-Datenbank.
import Anthropic from "../vendor/anthropic.mjs";
import { getKV } from "./db.js";

export const MODELS = [
  { id: "claude-opus-5-5", label: "Claude Opus 5.5 – beste Erklärungen" },
  { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5 – schneller, günstiger" },
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5 – am günstigsten" },
];
export const DEFAULT_MODEL = "claude-opus-5-5";

export class AIError extends Error {}

async function setup() {
  const apiKey = await getKV("apiKey", "");
  if (!apiKey) throw new AIError("Für die KI brauchst du einen API-Schlüssel. Trag ihn unter „Mehr → KI-Einstellungen“ ein.");
  const model = await getKV("model", DEFAULT_MODEL);
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  return { client, model };
}

// Wenn ein Sicherheitsfilter eine Anfrage ablehnt, springt serverseitig ein anderes Modell ein.
// Für Haiku 5.5 gibt es das nicht.
function fallbackParams(model) {
  if (model === "claude-opus-5-5" || model === "claude-sonnet-5-5") {
    return { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" };
  }
  return {};
}

// Prüft Schlüssel und Modellzugriff, ohne Tokens zu verbrauchen.
export async function checkConnection() {
  const { client, model } = await setup();
  await client.models.retrieve(model);
}

export function friendlyError(err) {
  if (err instanceof AIError) return err.message;
  if (err?.name === "AbortError" || err instanceof Anthropic.APIUserAbortError) return "Abgebrochen.";
  if (err instanceof Anthropic.AuthenticationError) return "Der API-Schlüssel stimmt nicht. Prüf ihn unter „Mehr → KI-Einstellungen“.";
  if (err instanceof Anthropic.PermissionDeniedError) return "Dieser Schlüssel darf das gewählte Modell nicht nutzen.";
  if (err instanceof Anthropic.RateLimitError) return "Zu viele Anfragen auf einmal. Warte kurz und versuch es nochmal.";
  if (err instanceof Anthropic.BadRequestError) return `Die Anfrage wurde abgelehnt: ${err.message}`;
  if (err instanceof Anthropic.InternalServerError) return "Der KI-Dienst hat gerade ein Problem. Versuch es gleich nochmal.";
  if (err instanceof Anthropic.APIConnectionError) return "Keine Verbindung. Die KI braucht Internet.";
  if (err instanceof Anthropic.APIError) return `Fehler ${err.status ?? ""}: ${err.message}`;
  return err?.message || String(err);
}

export function tutorSystemPrompt(profile, subjectName) {
  const who = [
    profile.name ? `Die Schülerin oder der Schüler heißt ${profile.name}.` : "",
    profile.grade ? `Klassenstufe: ${profile.grade}.` : "",
    profile.school ? `Schulform: ${profile.school}.` : "",
    subjectName ? `Das aktuelle Fach ist ${subjectName}.` : "",
  ].filter(Boolean).join(" ");
  return `Du bist ein geduldiger Lern-Tutor für Schülerinnen und Schüler in Deutschland. ${who}

So hilfst du:
- Antworte auf Deutsch, klar und altersgerecht, ohne Fachjargon, den die Person nicht kennen kann.
- Bei Hausaufgaben: erklär den Lösungsweg Schritt für Schritt und lass die Person mitdenken. Stell am Ende eine kurze Kontrollfrage.
- Wenn ein Foto einer Aufgabe kommt: lies die Aufgabe zuerst vor, dann erklär sie.
- Schreib Formeln mit normalen Zeichen und Unicode (x², √, π, ·, ÷, ≤), nicht in LaTeX.
- Nutze kurze Absätze, Aufzählungen und **fett** für Schlüsselbegriffe. Keine Tabellen.
- Wenn du dir bei einem Fakt nicht sicher bist, sag das.`;
}

/**
 * Tutor-Antwort streamen.
 * messages: vollständiger Verlauf; Assistenten-Antworten werden unverändert (inkl. Denk-Blöcken) zurückgeschickt.
 */
export async function streamTutor({ system, messages, onText, signal }) {
  const { client, model } = await setup();
  const stream = client.beta.messages.stream(
    {
      model,
      max_tokens: 64000,
      system,
      messages,
      output_config: { effort: "medium" },
      ...fallbackParams(model),
    },
    { signal },
  );
  stream.on("text", (t) => onText(t));
  const msg = await stream.finalMessage();
  if (msg.stop_reason === "refusal") {
    throw new AIError("Dazu kann die KI leider nicht antworten. Formuliere die Frage bitte anders.");
  }
  return msg;
}

const textOf = (msg) => msg.content.filter((b) => b.type === "text").map((b) => b.text).join("");

async function structured({ prompt, images = [], schema, signal }) {
  const { client, model } = await setup();
  const content = [
    ...images.map((img) => ({ type: "image", source: { type: "base64", media_type: img.mediaType, data: img.data } })),
    { type: "text", text: prompt },
  ];
  const msg = await client.beta.messages.create(
    {
      model,
      max_tokens: 16000,
      messages: [{ role: "user", content }],
      output_config: { effort: "medium", format: { type: "json_schema", schema } },
      ...fallbackParams(model),
    },
    { signal },
  );
  if (msg.stop_reason === "refusal") throw new AIError("Die KI hat diese Anfrage abgelehnt.");
  if (msg.stop_reason === "max_tokens") throw new AIError("Die Antwort war zu lang. Versuch es mit einem kürzeren Lernzettel.");
  try {
    return JSON.parse(textOf(msg));
  } catch {
    throw new AIError("Die KI-Antwort war unvollständig. Bitte nochmal versuchen.");
  }
}

const CARD_SCHEMA = {
  type: "object",
  properties: {
    cards: {
      type: "array",
      items: {
        type: "object",
        properties: { front: { type: "string" }, back: { type: "string" } },
        required: ["front", "back"],
        additionalProperties: false,
      },
    },
  },
  required: ["cards"],
  additionalProperties: false,
};

export async function generateCards({ title, text, images, count = 12, grade, signal }) {
  const prompt = `Erstelle aus diesem Lernzettel ${count} Karteikarten zum Auswendiglernen${grade ? ` für Klasse ${grade}` : ""}.
Regeln: Vorderseite = eine konkrete Frage oder ein Begriff. Rückseite = kurze, richtige Antwort (höchstens 2 Sätze).
Jede Karte prüft genau einen Fakt. Keine doppelten Karten. Schreib Formeln mit Unicode statt LaTeX. Sprache: Deutsch.
${images?.length ? "Die Fotos gehören zum Lernzettel; nutze ihren Inhalt." : ""}

Titel: ${title || "(ohne Titel)"}
Inhalt:
${text || "(nur Fotos)"}`;
  const out = await structured({ prompt, images, schema: CARD_SCHEMA, signal });
  return (out.cards || []).filter((c) => c.front?.trim() && c.back?.trim());
}

const QUIZ_SCHEMA = {
  type: "object",
  properties: {
    questions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          question: { type: "string" },
          options: { type: "array", items: { type: "string" } },
          correct: { type: "integer" },
          explanation: { type: "string" },
        },
        required: ["question", "options", "correct", "explanation"],
        additionalProperties: false,
      },
    },
  },
  required: ["questions"],
  additionalProperties: false,
};

export async function generateQuiz({ title, text, images, count = 8, grade, signal }) {
  const prompt = `Erstelle aus diesem Lernzettel ein Quiz mit ${count} Multiple-Choice-Fragen${grade ? ` für Klasse ${grade}` : ""}.
Jede Frage hat genau 4 Antwortmöglichkeiten, genau eine ist richtig. "correct" ist der Index (0 bis 3) der richtigen Antwort.
Falsche Antworten sollen plausibel sein. "explanation" erklärt in 1–2 Sätzen, warum die richtige Antwort stimmt.
Verteile die richtige Antwort zufällig auf die Positionen. Sprache: Deutsch. Formeln mit Unicode statt LaTeX.

Titel: ${title || "(ohne Titel)"}
Inhalt:
${text || "(nur Fotos)"}`;
  const out = await structured({ prompt, images, schema: QUIZ_SCHEMA, signal });
  return (out.questions || []).filter(
    (q) => q.question && Array.isArray(q.options) && q.options.length >= 2 && q.correct >= 0 && q.correct < q.options.length,
  );
}
