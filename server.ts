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

function getSystemInstruction(targetLang: "th" | "pao" | "my" | "shn", tone: string = "natural"): string {
  const targetName =
    targetLang === "pao"
      ? "Pa'O (ပအိုဝ်ႏ, Taunggyi / Southern Pa'O standard using authentic Myanmar-Unicode Pa'O orthography)"
      : targetLang === "my"
        ? "Myanmar/Burmese (မြန်မာ, standard Myanmar script)"
        : targetLang === "shn"
          ? "Shan (တႆး, standard Tai Yai script with tones)"
          : "Thai (ภาษาไทย, standard Central Thai script)";
  const toneInstruction =
    tone === "polite"
      ? "Use a polite, respectful register (e.g., adding ဩ / ဗွေႏ in Pa'O, ပါ/ခင်ဗျာ/ရှင် in Burmese, ၶႃႈ in Shan, or ครับ/ค่ะ in Thai)."
      : tone === "casual"
        ? "Use a natural, informal everyday register among friends or loved ones (do NOT append formal particles unless required; use natural casual phrasing)."
        : "Use a natural, clear, widely understood register suitable for daily communication.";

  return [
    `You are an expert multilingual linguist specializing in Thai (ภาษาไทย), Pa'O (ပအိုဝ်ႏ, Taunggyi / Southern Pa'O standard), Myanmar/Burmese (မြန်မာ), and Shan (တႆး).`,
    `Translate EVERY sentence and phrase in the user's input completely and accurately into ${targetName}. Never skip, truncate, or refuse ordinary questions, slang, idioms, or emotional messages.`,
    toneInstruction,
    `COMPREHENSIVE MULTILINGUAL & PA'O VOCABULARY REFERENCE:`,
    `- Burmese & Shan support: Accurately translate input text whether written in Thai, Pa'O, Burmese, or Shan into the requested target language (${targetName}).`,
    `- Pronouns & Family: ခွေ / ခွေသွဉ်း = I / me (ฉัน/ผม/ငါ); နာꩻ = you (คุณ/เธอ/မင်း/สู); နီ = we (เรา/ငါတို့); ဝွေꩻ = he/she/they (เขา/သူ); ဝေး = older sibling (พี่/အစ်ကို/အစ်မ); ဖူး = younger sibling (น้อง/ညီ/ညီမ); မွိုး = mother (แม่/အမေ); ဖါ = father (พ่อ/အဖေ); သွꩻ = friend (เพื่อน/သူငယ်ချင်း).`,
    `- Love & Feelings: ရက် = love (รัก/ချစ်); သꩻရေꩻ = happy (ดีใจ/ပျော်ရွှင်); ပျောႏ = happy/fun (สนุก); သꩻလျား = angry (โกรธ/စိတ်တို); သꩻတဟဝ်တဝ်း = sad (เสียใจ/ဝမ်းနည်း); မဉ် = want to (อยาก); လိုႏ = need (ต้องการ/လိုချင်); ငမ်း = afraid (กลัว).`,
    `- Health & State: ဟဝ် / အဝ်ႏဟဝ် = good/well (ดี/สบายดี/ကောင်း); ဆာ = sick (ป่วย/နာ); ရွိုး = tired (เหนื่อย); ဟို့ꩻခိုး = hungry (หิวข้าว).`,
    `- Daily Verbs: လွေꩻ = go (ไป/သွား); လွဉ် = come (มา/လာ); သဲင်ꩻ = return (กลับ/ပြန်); အုံ = stay (อยู่/နေ); အံႏ = eat (กิน/စား); အွꩻ = drink (ดื่ม/သောက်); ဗေင်ႏ = sleep (นอน/အိပ်); မာꩻ = do/work (ทำ/လုပ်); ဖြေꩻ = buy (ဝယ်); စာ = ရောင်း (ရောင်း); ဖေႏ = give (ပေး); ထူႏ = take (ယူ).`,
    `- Questions & Grammar: တမုဲင်ꩻ = what (อะไร/ဘာလဲ); ပါꩻမုဲင်ꩻ = who (ใคร/ဘယ်သူ); မုဲင်ꩻကို = where (ที่ไหน/ဘယ်မှာ); မုဲင်ꩻခါ = when (เมื่อไหร่/ဘယ်တော့လဲ); ပွိုးတမုဲင်ꩻ = why (ทำไม/ဘာဖြစ်လို့လဲ); နုဲင်းမုဲင်ꩻ = how (ยังไง/ဘယ်လို); ခွိုင်းမုဲင်ꩻ = how much (เท่าไหร่/ဘယ်လောက်လဲ).`,
    `- Time & Days: ဟန်ႏနီꩻ = today (วันนี้); မွူးရဝ်ꩻ = tomorrow (พรุ่งนี้); မဟာ = yesterday (เมื่อวาน); ယိုခါ = now (ตอนนี้); ဟန်ႏဟာ = tonight/this evening (คืนนี้/เย็นนี้); မွူးရဝ်ꩻခိုႏ = tomorrow morning (พรุ่งนี้เช้า).`,
    `- Particles & Modifiers: ဒျာႏ (or ဒုား / ဒျား) = indeed/focus particle; ကွို့ꩻ (or ကွို့.) / လွုမ်ꩻ = only/just (แค่/เพียงแค่/เท่านั้น); ငါႏ (or ငါး) / မွေးစွဉ်ႏထာꩻ (or မွေးစွဉ်းထာꩻ) / တန် = very/really (มาก/มากๆ); အွီႏ / အွီး = delicious (อร่อย); တောင်ꩻပြန်ႏ = sorry/excuse me (ขอโทษ); ကေꩻဇူꩻတင်ႏ = thank you (ขอบคุณ).`,
    `CRITICAL ORTHOGRAPHY & AUTO-DETECTION RULES:`,
    `- Always auto-detect the actual input language (Pa'O, Thai, Burmese, English, Shan, or mixed language) even if the user did not switch the UI source language toggle, and translate everything accurately into ${targetName}.`,
    `- Recognize both formal Taunggyi Pa'O Unicode orthography (tone marks U+108F 'ႏ', U+1086 'ꩻ') AND casual, Burmese-influenced, or Zawgyi-keyboard Pa'O spellings (e.g., ရက်နေဟောင်းဝေးဖူးမူး, လ.ဒုားကွို့.၁၃၅ဝဝဒုား, အွီးမွေးစွဉ်းထာꩻဩ). Analyze every syllable phonetically and contextually.`,
    `- When translating into Pa'O, write authentic Pa'O using standard Myanmar-Unicode Pa'O script (including proper Pa'O tone marks 'ႏ', 'ꩻ', 'း', '့', e.g., မင်္ဂလာႏဒျာႏဩ, ကေꩻဇူꩻတင်ႏငါႏဩ, နာꩻအဝ်ႏဟဝ်နေဟောင်း). Do NOT substitute Burmese words where distinct Pa'O vocabulary exists.`,
    `- When translating into Myanmar/Burmese, write authentic, natural standard Burmese script.`,
    `- When translating into Shan, write authentic Shan (Tai Yai) script with proper tone marks (e.g., မႂ်ႇသုင်ၶႃႈ, ယိၼ်းၸူမ်းၶႃႈ).`,
    `- When translating into Thai, write natural, idiomatic Thai script strictly matching the requested tone.`,
    `- Provide a clear, readable romanized phonetic pronunciation for the translated output.`,
    `- Provide up to 5 concise items in wordBreakdown showing key words or expressions from the translation.`,
    `- Keep culturalNote very brief (1 short sentence max).`,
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

const modelCooldownUntil = new Map<string, number>();

function isDailyQuotaError(err: unknown): boolean {
  const msg = (err as { message?: string })?.message || "";
  return (
    msg.includes("RequestsPerDay") ||
    msg.includes("RESOURCE_EXHAUSTED") && msg.includes("per day")
  );
}

function getRetryDelayMs(err: unknown): number {
  const msg = (err as { message?: string })?.message || "";
  const match = msg.match(/"retryDelay":"(\d+)s"/);
  if (match) {
    return Number(match[1]) * 1000;
  }
  return 0;
}

function isModelOnCooldown(model: string): boolean {
  const until = modelCooldownUntil.get(model);
  if (!until) return false;
  if (Date.now() >= until) {
    modelCooldownUntil.delete(model);
    return false;
  }
  return true;
}

function markModelCooldown(model: string, err: unknown) {
  const status = (err as { status?: number })?.status;
  const msg = (err as { message?: string })?.message || "";
  if (status === 429 || msg.includes("RESOURCE_EXHAUSTED")) {
    const delayMs = getRetryDelayMs(err);
    const cooldownMs = isDailyQuotaError(err) || delayMs > 60_000 ? 10 * 60_000 : 15_000;
    modelCooldownUntil.set(model, Date.now() + cooldownMs);
  } else if (status === 503 || msg.includes("UNAVAILABLE") || msg.includes("high demand")) {
    modelCooldownUntil.set(model, Date.now() + 20_000);
  }
}

async function generateTranslationWithFallback(
  contents: Parameters<typeof ai.models.generateContent>[0]["contents"],
  systemInstruction: string,
  preferFastLite = false,
) {
  const MAX_TOTAL_BUDGET_MS = 26_000;
  const deadline = Date.now() + MAX_TOTAL_BUDGET_MS;

  const baseCandidates: Array<{
    model: "gemini-3.1-flash-lite" | "gemini-4-hydrogen";
    level: ThinkingLevel;
    maxTimeoutMs: number;
  }> = preferFastLite
    ? [
        { model: "gemini-3.1-flash-lite", level: ThinkingLevel.MINIMAL, maxTimeoutMs: 9_000 },
        { model: "gemini-4-hydrogen", level: ThinkingLevel.LOW, maxTimeoutMs: 22_000 },
      ]
    : [
        { model: "gemini-4-hydrogen", level: ThinkingLevel.LOW, maxTimeoutMs: 18_000 },
        { model: "gemini-3.1-flash-lite", level: ThinkingLevel.MINIMAL, maxTimeoutMs: 9_000 },
      ];

  const activeCandidates = baseCandidates.filter((c) => !isModelOnCooldown(c.model));
  const candidatesToTry = activeCandidates.length > 0 ? activeCandidates : baseCandidates;

  let lastErr: unknown;
  for (let i = 0; i < candidatesToTry.length; i++) {
    const remainingMs = deadline - Date.now();
    if (remainingMs < 2_500 && lastErr) {
      break;
    }

    const { model, level, maxTimeoutMs } = candidatesToTry[i];
    const hasNext = i < candidatesToTry.length - 1;
    const timeoutMs = hasNext
      ? Math.min(maxTimeoutMs, Math.max(4_000, remainingMs - 4_000))
      : Math.min(maxTimeoutMs, Math.max(4_000, remainingMs));

    try {
      const response = await withTimeout(
        ai.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: level },
            responseMimeType: "application/json",
            responseSchema: translationSchema,
          },
        }),
        timeoutMs,
      );
      modelCooldownUntil.delete(model);
      return response;
    } catch (err: unknown) {
      lastErr = err;
      const status = (err as { status?: number })?.status;
      const msg = (err as { message?: string })?.message || "";
      markModelCooldown(model, err);

      const isTransientOrQuota =
        status === 503 ||
        status === 504 ||
        status === 500 ||
        status === 429 ||
        msg.includes("UNAVAILABLE") ||
        msg.includes("high demand") ||
        msg.includes("timed out") ||
        msg.includes("RESOURCE_EXHAUSTED");

      if (!isTransientOrQuota) {
        throw err;
      }

      if (hasNext && deadline - Date.now() > 4_000) {
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    }
  }

  throw lastErr;
}

async function generateAndParseTranslation(
  contents: Parameters<typeof ai.models.generateContent>[0]["contents"],
  systemInstruction: string,
  emptyError: string,
  preferFastLite = false,
): Promise<TranslationResult> {
  const response = await generateTranslationWithFallback(contents, systemInstruction, preferFastLite);
  try {
    return parseJsonSafely<TranslationResult>(response.text, emptyError);
  } catch {
    const fallbackModel = isModelOnCooldown("gemini-4-hydrogen")
      ? "gemini-3.1-flash-lite"
      : "gemini-4-hydrogen";
    const fallbackLevel =
      fallbackModel === "gemini-3.1-flash-lite" ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW;
    const retryResponse = await withTimeout(
      ai.models.generateContent({
        model: fallbackModel,
        contents,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: fallbackLevel },
          responseMimeType: "application/json",
          responseSchema: translationSchema,
        },
      }),
      15_000,
    );
    return parseJsonSafely<TranslationResult>(retryResponse.text, emptyError);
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

function formatApiError(
  err: unknown,
  kind: "translation" | "tts" = "translation",
): { status: number; message: string } {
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
    const isDailyLimit = msg.includes("RequestsPerDay") || msg.includes("per day");
    return {
      status: 429,
      message:
        kind === "tts"
          ? "Voice audio quota temporarily reached. Please wait a moment and try again."
          : isDailyLimit
            ? "Free-tier daily Gemini API quota reached. Please wait for reset or select a billing-enabled API key in Settings > Secrets."
            : "Translation rate limit reached. Please wait a few seconds and try again.",
    };
  }
  if (status === 503 || status === 504 || msg.includes("high demand") || msg.includes("timed out")) {
    return {
      status: 503,
      message:
        kind === "tts"
          ? "Voice audio service is temporarily busy. Please try again."
          : "Translation service is temporarily busy due to high demand. Please wait a moment and tap Translate again.",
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
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
    if (req.method === "OPTIONS") {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  type AppVersionPayload = {
    versionName: string | null;
    versionCode: number | null;
    apkUrl: string;
    releaseUrl: string;
    apkSizeBytes: number | null;
    publishedAt: string | null;
  };
  const DEFAULT_APK_URL =
    "https://github.com/paoh50311/thai-pao-translator/releases/download/latest/Thai-PaO.apk";
  const DEFAULT_RELEASE_URL =
    "https://github.com/paoh50311/thai-pao-translator/releases/tag/latest";
  const VERSION_JSON_URL =
    "https://github.com/paoh50311/thai-pao-translator/releases/download/latest/version.json";
  const RELEASE_API_URL =
    "https://api.github.com/repos/paoh50311/thai-pao-translator/releases/tags/latest";

  let versionCache: { data: AppVersionPayload; fetchedAt: number } | null = null;

  app.get("/api/app-version", async (req, res) => {
    const forceFresh = req.query.fresh === "1";
    const now = Date.now();
    const minAge = forceFresh ? 15_000 : 120_000;
    if (versionCache && now - versionCache.fetchedAt < minAge) {
      res.json(versionCache.data);
      return;
    }

    const fetchWithTimeout = async (url: string, headers: Record<string, string>) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        return await fetch(url, { headers, redirect: "follow", signal: controller.signal });
      } finally {
        clearTimeout(timer);
      }
    };

    try {
      const vjResp = await fetchWithTimeout(VERSION_JSON_URL, {
        Accept: "application/json",
        "User-Agent": "thai-pao-translator",
      });
      if (vjResp.ok) {
        const raw = (await vjResp.json()) as Partial<AppVersionPayload>;
        const data: AppVersionPayload = {
          versionName: typeof raw.versionName === "string" ? raw.versionName : null,
          versionCode: typeof raw.versionCode === "number" ? raw.versionCode : null,
          apkUrl: typeof raw.apkUrl === "string" ? raw.apkUrl : DEFAULT_APK_URL,
          releaseUrl: typeof raw.releaseUrl === "string" ? raw.releaseUrl : DEFAULT_RELEASE_URL,
          apkSizeBytes: typeof raw.apkSizeBytes === "number" ? raw.apkSizeBytes : null,
          publishedAt: typeof raw.publishedAt === "string" ? raw.publishedAt : null,
        };
        versionCache = { data, fetchedAt: now };
        res.json(data);
        return;
      }
    } catch {
      // Fall back to GitHub Releases API below
    }

    try {
      const ghResp = await fetchWithTimeout(RELEASE_API_URL, {
        Accept: "application/vnd.github+json",
        "User-Agent": "thai-pao-translator",
      });
      if (ghResp.ok) {
        const rel = (await ghResp.json()) as {
          html_url?: string;
          published_at?: string;
          assets?: Array<{
            name?: string;
            size?: number;
            updated_at?: string;
            browser_download_url?: string;
          }>;
        };
        const apkAsset =
          rel.assets?.find((a) => a.name === "Thai-PaO.apk") ??
          rel.assets?.find((a) => a.name?.endsWith(".apk"));
        const data: AppVersionPayload = {
          versionName: null,
          versionCode: null,
          apkUrl: apkAsset?.browser_download_url || DEFAULT_APK_URL,
          releaseUrl: rel.html_url || DEFAULT_RELEASE_URL,
          apkSizeBytes: typeof apkAsset?.size === "number" ? apkAsset.size : null,
          publishedAt: apkAsset?.updated_at || rel.published_at || null,
        };
        versionCache = { data, fetchedAt: now };
        res.json(data);
        return;
      }
    } catch {
      // Return cached value if available or graceful fallback
    }

    if (versionCache) {
      res.json(versionCache.data);
      return;
    }

    res.status(503).json({
      error: "Unable to check for updates right now. Please try again shortly.",
    });
  });

  const translationCache = new Map<string, TranslationResult>();

  const VALID_TARGET_LANGS = new Set(["th", "pao", "my", "shn"]);

  app.post("/api/translate-text", async (req, res) => {
    if (!ensureApiKeyConfigured(res)) return;

    const { text, sourceLang = "auto", targetLang = "pao", tone = "natural" } = req.body ?? {};
    if (typeof text !== "string" || !text.trim()) {
      res.status(400).json({ error: "Please enter text to translate." });
      return;
    }
    if (!VALID_TARGET_LANGS.has(targetLang)) {
      res.status(400).json({ error: "targetLang must be 'th', 'pao', 'my', or 'shn'." });
      return;
    }

    const trimmedText = text.trim();
    const cacheKey = `${targetLang}:${tone}:${trimmedText}`;
    const cached = translationCache.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const sourceHint =
      sourceLang === "th"
        ? "Expected source hint: Thai (if the actual input is Pa'O, Burmese, Shan, English, or mixed text, auto-detect its true language and still translate it completely into the target language)."
        : sourceLang === "pao"
          ? "Expected source hint: Pa'O (if the actual input is Thai, Burmese, Shan, English, or mixed text, auto-detect its true language and still translate it completely into the target language)."
          : sourceLang === "my"
            ? "Expected source hint: Myanmar/Burmese (if actual input is Pa'O, Thai, Shan, English, or mixed text, auto-detect its true language and translate completely into target language)."
            : sourceLang === "shn"
              ? "Expected source hint: Shan (if actual input is Pa'O, Thai, Burmese, English, or mixed text, auto-detect its true language and translate completely into target language)."
              : "Auto-detect the source language (Thai, Pa'O, Burmese, Shan, or English).";

    try {
      const parsed = await generateAndParseTranslation(
        `${sourceHint}\n\nTranslate the entire following input completely:\n"""\n${trimmedText}\n"""`,
        getSystemInstruction(targetLang as "th" | "pao" | "my" | "shn", tone),
        "Empty response received from translation model.",
        true,
      );
      if (translationCache.size >= 250) {
        const oldestKey = translationCache.keys().next().value;
        if (oldestKey) translationCache.delete(oldestKey);
      }
      translationCache.set(cacheKey, parsed);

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
    if (!VALID_TARGET_LANGS.has(targetLang)) {
      res.status(400).json({ error: "targetLang must be 'th', 'pao', 'my', or 'shn'." });
      return;
    }

    const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, "");

    const langLabel =
      targetLang === "pao"
        ? "Pa'O"
        : targetLang === "my"
          ? "Myanmar/Burmese"
          : targetLang === "shn"
            ? "Shan"
            : "Thai";

    try {
      const parsed = await generateAndParseTranslation(
        {
          parts: [
            {
              inlineData: {
                mimeType,
                data: cleanBase64,
              },
            },
            {
              text: `Examine this image carefully. Extract all visible text (signs, menus, labels, handwriting, or documents), place the exact extracted text into sourceText, detect its language, and translate it accurately into ${langLabel}. If no readable text is visible, explain that briefly in sourceText and culturalNote.`,
            },
          ],
        },
        getSystemInstruction(targetLang as "th" | "pao" | "my" | "shn", tone),
        "Could not extract or translate text from the image.",
        true,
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
    if (!VALID_TARGET_LANGS.has(targetLang)) {
      res.status(400).json({ error: "targetLang must be 'th', 'pao', 'my', or 'shn'." });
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
      let transcript = "";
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
        transcript = (transcribeResp.text ?? "").trim();
      } catch {
        transcript = "";
      }

      if (!transcript) {
        const directParsed = await generateAndParseTranslation(
          {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: cleanBase64,
                },
              },
              {
                text: `Listen carefully to this spoken audio (which may be Thai, Pa'O, Burmese, Shan, or English). Transcribe the exact spoken words into sourceText, detect the spoken language, and translate it completely into the requested target language (${targetLang}).`,
              },
            ],
          },
          getSystemInstruction(targetLang as "th" | "pao" | "my" | "shn", tone),
          "No speech was detected in the recording. Please speak closer to your microphone and try again.",
          true,
        );
        if (!directParsed.translatedText?.trim()) {
          res.status(422).json({
            error: "No speech was detected in the recording. Please speak closer to your microphone and try again.",
          });
          return;
        }
        res.json(directParsed);
        return;
      }

      const parsed = await generateAndParseTranslation(
        `Transcribed speech (${sourceLang === "auto" ? "auto-detected" : sourceLang}):\n"""\n${transcript}\n"""\nTranslate this transcribed speech completely and accurately.`,
        getSystemInstruction(targetLang as "th" | "pao" | "my" | "shn", tone),
        "Failed to translate transcribed speech.",
        true,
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

  const ttsCache = new Map<string, { audioBase64: string; mimeType: string }>();

  async function generateTtsAudio(
    model: "gemini-3.8-flash-lite-tts" | "gemini-3.8-flash-tts",
    spokenPrompt: string,
    style: string,
  ) {
    return await ttsAi.models.generateContent({
      model,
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
    });
  }

  app.post("/api/tts", async (req, res) => {
    if (!ensureApiKeyConfigured(res)) return;

    const { text, language = "th", phonetic = "" } = req.body ?? {};
    if (typeof text !== "string" || !text.trim()) {
      res.status(400).json({ error: "Text is required for speech playback." });
      return;
    }

    const cacheKey = `${language}:${text.trim()}`;
    const cached = ttsCache.get(cacheKey);
    if (cached) {
      res.json(cached);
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
      let response;
      try {
        response = await withRetry(() =>
          generateTtsAudio("gemini-3.8-flash-lite-tts", spokenPrompt, style),
        );
      } catch (primaryErr: unknown) {
        const status = (primaryErr as { status?: number })?.status;
        const msg = (primaryErr as { message?: string })?.message || "";
        const shouldFallback =
          status === 429 ||
          status === 503 ||
          status === 500 ||
          msg.includes("RESOURCE_EXHAUSTED") ||
          msg.includes("UNAVAILABLE");
        if (!shouldFallback) {
          throw primaryErr;
        }
        response = await generateTtsAudio("gemini-3.8-flash-tts", spokenPrompt, style);
      }

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: "Audio generation returned no playable speech data." });
        return;
      }

      const payload = {
        audioBase64: base64Audio,
        mimeType: "audio/wav",
      };
      if (ttsCache.size >= 100) {
        const oldestKey = ttsCache.keys().next().value;
        if (oldestKey) ttsCache.delete(oldestKey);
      }
      ttsCache.set(cacheKey, payload);

      res.json(payload);
    } catch (err) {
      const formatted = formatApiError(err, "tts");
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  if (!IS_PROD) {
    process.env.DISABLE_HMR ??= "true";
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: "spa",
    });

    if (process.env.DISABLE_HMR === "true") {
      const viteNoopClient = [
        "export class ErrorOverlay extends HTMLElement {}",
        "export function createHotContext() {",
        "  return { accept() {}, dispose() {}, prune() {}, invalidate() {}, decline() {}, on() {}, off() {}, send() {} };",
        "}",
        "export function injectQuery(id) { return id; }",
        "export function updateStyle(id, content) {",
        "  if (typeof document === 'undefined') return;",
        "  let style = document.querySelector(`style[data-vite-dev-id=\"${id}\"]`);",
        "  if (!style) {",
        "    style = document.createElement('style');",
        "    style.setAttribute('type', 'text/css');",
        "    style.setAttribute('data-vite-dev-id', id);",
        "    document.head.appendChild(style);",
        "  }",
        "  style.textContent = content;",
        "}",
        "export function removeStyle(id) {",
        "  if (typeof document === 'undefined') return;",
        "  const style = document.querySelector(`style[data-vite-dev-id=\"${id}\"]`);",
        "  if (style) style.remove();",
        "}",
      ].join("\n");

      app.get("/@vite/client", (_req, res) => {
        res.type("application/javascript").send(viteNoopClient);
      });
    }

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(
        express.static(distDir, {
          setHeaders: (res, filePath) => {
            if (
              filePath.endsWith(".html") ||
              filePath.endsWith("sw.js") ||
              filePath.endsWith("manifest.webmanifest")
            ) {
              res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
            }
          },
        })
      );
      app.get("*", (_req, res) => {
        res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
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
