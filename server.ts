import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, Type, ThinkingLevel } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === "production";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

interface TranslationWord {
  source: string;
  target: string;
  phonetic: string;
  note: string;
}

interface TranslationResult {
  sourceText: string;
  detectedLanguage: string;
  translatedText: string;
  phonetic: string;
  wordBreakdown: TranslationWord[];
  culturalNote: string;
}

const translationSchema = {
  type: Type.OBJECT,
  properties: {
    sourceText: {
      type: Type.STRING,
      description: "The original or extracted source text.",
    },
    detectedLanguage: {
      type: Type.STRING,
      description: "Detected source language name (e.g., Thai, Pa'O, English, Burmese).",
    },
    translatedText: {
      type: Type.STRING,
      description:
        "The accurate translation in the target script (Thai script for Thai, Myanmar-Unicode Pa'O script for Pa'O).",
    },
    phonetic: {
      type: Type.STRING,
      description:
        "Clear, easy-to-read romanized phonetic pronunciation of the translated text with syllable/tone guidance.",
    },
    wordBreakdown: {
      type: Type.ARRAY,
      description: "Word-by-word or phrase-by-phrase breakdown of key terms.",
      items: {
        type: Type.OBJECT,
        properties: {
          source: { type: Type.STRING },
          target: { type: Type.STRING },
          phonetic: { type: Type.STRING },
          note: { type: Type.STRING },
        },
        required: ["source", "target", "phonetic", "note"],
      },
    },
    culturalNote: {
      type: Type.STRING,
      description:
        "Brief register, politeness, or dialect note (e.g. Southern Pa'O Taunggyi standard vs Northern Thailand Pa'O usage, or polite particles).",
    },
  },
  required: [
    "sourceText",
    "detectedLanguage",
    "translatedText",
    "phonetic",
    "wordBreakdown",
    "culturalNote",
  ],
};

function getSystemInstruction(targetLang: "th" | "pao", tone: string = "natural"): string {
  const targetName =
    targetLang === "pao"
      ? "Pa'O (ပအိုဝ်ႏ, Taunggyi / Southern Pa'O standard using authentic Myanmar-Unicode Pa'O orthography)"
      : "Thai (ภาษาไทย, standard Central Thai script)";
  const toneInstruction =
    tone === "polite"
      ? "Use a polite, respectful register (e.g., adding ဩ / ဗွေႏ in Pa'O, or ครับ/ค่ะ in Thai)."
      : tone === "casual"
        ? "Use a natural, informal everyday register among friends or loved ones (do NOT append formal ครับ/ค่ะ in Thai unless specifically required; use natural casual phrasing like เลย, นะ, อร่อยมาก, etc.)."
        : "Use a natural, clear, widely understood register suitable for daily communication.";

  return [
    `You are an expert bilingual linguist specializing in Thai (ภาษาไทย) and Pa'O (ပအိုဝ်ႏ, the Karenic language spoken in Shan State, Myanmar and Northern Thailand).`,
    `Translate the user's input accurately into ${targetName}.`,
    toneInstruction,
    `CRITICAL ORTHOGRAPHY & INPUT RULES:`,
    `- Recognize both formal Taunggyi Pa'O Unicode orthography (with tone marks U+108F 'ႏ' and U+1086 'ꩻ') AND casual/mobile-keyboard Pa'O spellings (for example: အွီး for အွီႏ 'delicious', စွဉ်း for စွဉ်ႏ, ငါး for ငါႏ 'very', လွုမ်ꩻ 'only').`,
    `- When translating into Pa'O, write authentic Pa'O using standard Myanmar-Unicode Pa'O script (including proper Pa'O tone marks such as 'ႏ', 'ꩻ', 'း', '့', e.g., မင်္ဂလာႏဒျာႏဩ, ကေꩻဇူꩻတင်ႏငါႏဩ, နာꩻအဝ်ႏဟဝ်နေဟောင်း). Do NOT substitute Burmese words where distinct Pa'O vocabulary exists.`,
    `- When translating into Thai, write natural, idiomatic Thai script matching the requested tone.`,
    `- Provide a clear, readable romanized phonetic pronunciation for the translated output.`,
    `- Provide up to 6 concise items in wordBreakdown showing key words or expressions from the translation.`,
    `- Keep culturalNote concise (1–2 sentences max) with practical usage or dialect guidance.`,
  ].join("\n");
}

function parseJsonSafely<T>(raw: string | undefined, fallbackError: string): T {
  if (!raw || !raw.trim()) {
    throw new Error(fallbackError);
  }
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  return JSON.parse(cleaned) as T;
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          const timeoutErr = new Error("Model request timed out") as Error & { status?: number };
          timeoutErr.status = 504;
          reject(timeoutErr);
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function generateTranslationWithFallback(
  contents: Parameters<typeof ai.models.generateContent>[0]["contents"],
  systemInstruction: string,
) {
  try {
    return await withTimeout(
      ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: translationSchema,
        },
      }),
      18000,
    );
  } catch (err: unknown) {
    const status = (err as { status?: number })?.status;
    const msg = (err as { message?: string })?.message || "";
    const shouldFallback =
      status === 503 ||
      status === 504 ||
      status === 500 ||
      status === 429 ||
      msg.includes("UNAVAILABLE") ||
      msg.includes("high demand") ||
      msg.includes("timed out");

    if (!shouldFallback) {
      throw err;
    }

    return await ai.models.generateContent({
      model: "gemini-3.1-flash-lite",
      contents,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        responseMimeType: "application/json",
        responseSchema: translationSchema,
      },
    });
  }
}

async function withRetry<T>(fn: () => Promise<T>, retries = 1): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const status = (err as { status?: number })?.status;
      const isTransient = status === 429 || status === 503 || status === 500;
      if (!isTransient || attempt === retries) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 400 * Math.pow(2, attempt)));
    }
  }
  throw lastError;
}

function extractReadableErrorMessage(rawMessage: string): string {
  try {
    const parsed = JSON.parse(rawMessage) as { error?: { message?: string } };
    if (parsed?.error?.message) {
      return parsed.error.message;
    }
  } catch {
    // Not JSON
  }
  return rawMessage;
}

function formatApiError(err: unknown): { status: number; message: string } {
  const errObj = err as { status?: number; message?: string };
  const rawMsg = errObj?.message || "Unexpected translation error.";
  const msg = extractReadableErrorMessage(rawMsg);
  const status = typeof errObj?.status === "number" && errObj.status >= 400 && errObj.status < 600 ? errObj.status : 500;
  if (msg.includes("API_KEY_INVALID") || status === 403 || status === 401) {
    return {
      status: 403,
      message: "Gemini API key is missing or invalid. Check Settings > Secrets.",
    };
  }
  if (status === 429 || msg.includes("RESOURCE_EXHAUSTED")) {
    return {
      status: 429,
      message: "Translation quota temporarily reached. Please wait a moment and try again.",
    };
  }
  if (status === 503 || msg.includes("high demand")) {
    return {
      status: 503,
      message: "Translation model is temporarily busy. Please tap Translate again.",
    };
  }
  return { status, message: msg };
}

function ensureApiKeyConfigured(res: express.Response): boolean {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: "GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.",
    });
    return false;
  }
  return true;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "15mb" }));

  app.use("/api", (req, res, next) => {
    const origin = req.headers.origin;
    const allowedMobileOrigins = new Set([
      "https://localhost",
      "http://localhost",
      "capacitor://localhost",
    ]);
    if (origin && allowedMobileOrigins.has(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
    }
    if (req.method === "OPTIONS") {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.post("/api/translate-text", async (req, res) => {
    if (!ensureApiKeyConfigured(res)) return;

    const { text, sourceLang = "auto", targetLang = "pao", tone = "natural" } = req.body ?? {};
    if (typeof text !== "string" || !text.trim()) {
      res.status(400).json({ error: "Please enter text to translate." });
      return;
    }
    if (targetLang !== "th" && targetLang !== "pao") {
      res.status(400).json({ error: "targetLang must be 'th' or 'pao'." });
      return;
    }

    const sourceHint =
      sourceLang === "th"
        ? "Source language is Thai."
        : sourceLang === "pao"
          ? "Source language is Pa'O."
          : "Auto-detect the source language (Thai, Pa'O, English, or Burmese).";

    try {
      const response = await generateTranslationWithFallback(
        `${sourceHint}\n\nTranslate the following text:\n"""\n${text.trim()}\n"""`,
        getSystemInstruction(targetLang, tone),
      );

      const parsed = parseJsonSafely<TranslationResult>(
        response.text,
        "Empty response received from translation model.",
      );
      res.json(parsed);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post("/api/translate-image", async (req, res) => {
    if (!ensureApiKeyConfigured(res)) return;

    const { imageBase64, mimeType = "image/jpeg", targetLang = "pao", tone = "natural" } = req.body ?? {};
    if (typeof imageBase64 !== "string" || !imageBase64.trim()) {
      res.status(400).json({ error: "An image is required for visual translation." });
      return;
    }
    if (targetLang !== "th" && targetLang !== "pao") {
      res.status(400).json({ error: "targetLang must be 'th' or 'pao'." });
      return;
    }

    const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, "");

    try {
      const response = await generateTranslationWithFallback(
        {
          parts: [
            {
              inlineData: {
                mimeType,
                data: cleanBase64,
              },
            },
            {
              text: `Examine this image carefully. Extract all visible text (signs, menus, labels, handwriting, or documents), place the exact extracted text into sourceText, detect its language, and translate it accurately into ${targetLang === "pao" ? "Pa'O" : "Thai"}. If no readable text is visible, explain that briefly in sourceText and culturalNote.`,
            },
          ],
        },
        getSystemInstruction(targetLang, tone),
      );

      const parsed = parseJsonSafely<TranslationResult>(
        response.text,
        "Could not extract or translate text from the image.",
      );
      res.json(parsed);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post("/api/translate-voice", async (req, res) => {
    if (!ensureApiKeyConfigured(res)) return;

    const {
      audioBase64,
      mimeType = "audio/webm",
      sourceLang = "auto",
      targetLang = "pao",
      tone = "natural",
    } = req.body ?? {};

    if (typeof audioBase64 !== "string" || !audioBase64.trim()) {
      res.status(400).json({ error: "Recorded audio is required." });
      return;
    }
    if (targetLang !== "th" && targetLang !== "pao") {
      res.status(400).json({ error: "targetLang must be 'th' or 'pao'." });
      return;
    }

    const cleanBase64 = audioBase64.replace(/^data:[^;]+;base64,/, "");
    const transcribeHint =
      sourceLang === "th"
        ? "Transcribe the spoken Thai audio verbatim. Output only the transcribed text with no extra commentary."
        : sourceLang === "pao"
          ? "Transcribe the spoken Pa'O audio accurately in Myanmar-Unicode Pa'O script. Output only the transcribed text with no extra commentary."
          : "Transcribe the spoken audio accurately in its original language (Thai, Pa'O, Burmese, or English). Output only the transcribed text with no extra commentary.";

    try {
      const transcribeResp = await withRetry(() =>
        ai.models.generateContent({
          model: "gemini-3.5-transcribe",
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: cleanBase64,
                },
              },
              { text: transcribeHint },
            ],
          },
        }),
      );

      const transcript = (transcribeResp.text ?? "").trim();
      if (!transcript) {
        res.status(422).json({
          error: "No speech was detected in the recording. Please speak closer to your microphone and try again.",
        });
        return;
      }

      const translateResp = await generateTranslationWithFallback(
        `Transcribed speech (${sourceLang === "auto" ? "auto-detected" : sourceLang}):\n"""\n${transcript}\n"""\nTranslate this transcribed speech accurately.`,
        getSystemInstruction(targetLang, tone),
      );

      const parsed = parseJsonSafely<TranslationResult>(
        translateResp.text,
        "Failed to translate transcribed speech.",
      );
      if (!parsed.sourceText?.trim()) {
        parsed.sourceText = transcript;
      }
      res.json(parsed);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post("/api/tts", async (req, res) => {
    if (!ensureApiKeyConfigured(res)) return;

    const { text, language = "th", phonetic = "" } = req.body ?? {};
    if (typeof text !== "string" || !text.trim()) {
      res.status(400).json({ error: "Text is required for speech playback." });
      return;
    }

    const spokenPrompt =
      language === "pao" && phonetic
        ? `Pronounce this Pa'O phrase clearly and naturally, guided by its phonetic reading (${phonetic}): ${text.trim()}`
        : text.trim();

    const style =
      language === "th"
        ? "Clear, natural native Thai speaker, warm conversational pace"
        : "Clear, gentle Southeast Asian Pa'O speaker, articulate syllable pacing";

    try {
      const response = await withRetry(() =>
        ttsAi.models.generateContent({
          model: "gemini-3.8-flash-lite-tts",
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: spokenPrompt,
                  speechMetadata: {
                    style,
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: "Kore" },
              },
            },
          },
        }),
      );

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: "Audio generation returned no playable speech data." });
        return;
      }

      res.json({
        audioBase64: base64Audio,
        mimeType: "audio/wav",
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Thai-PaO Translator server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
