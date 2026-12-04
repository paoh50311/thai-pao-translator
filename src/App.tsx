import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight,
  Camera,
  Check,
  Copy,
  Download,
  Eraser,
  Loader2,
  Mail,
  MessageCircle,
  Mic,
  Share2,
  Trash2,
  Type as TypeIcon,
} from "lucide-react";
import { ImageCapturePanel } from "./components/ImageCapturePanel";
import { TranslationOutput } from "./components/TranslationOutput";
import { VoiceInputPanel } from "./components/VoiceInputPanel";
import { postApiJson } from "./lib/api";
import {
  APK_DOWNLOAD_URL,
  APP_PUBLIC_URL,
  CONTACT_EMAIL,
  canTriggerNativeOrWebShare,
  copyTextToClipboard,
  shareContent,
  shareViaMessenger,
} from "./lib/share";
import { PHRASEBOOK_ENTRIES, SCRIPT_REFERENCE } from "./data/phrasebook";
import {
  HistoryItem,
  InputMode,
  LangCode,
  PhraseEntry,
  ToneMode,
  TranslationResult,
} from "./types/translator";

const HISTORY_STORAGE_KEY = "thaipao_history_v1";

const MODE_TABS: { id: InputMode; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "text", label: "Text", icon: TypeIcon },
  { id: "image", label: "Image", icon: Camera },
  { id: "voice", label: "Voice", icon: Mic },
];

const PHRASE_CATEGORIES = ["All", "Greetings", "Market & Food", "Travel", "Courtesy"] as const;

export default function App() {
  const [mode, setMode] = useState<InputMode>("text");
  const [sourceLang, setSourceLang] = useState<LangCode>("th");
  const [targetLang, setTargetLang] = useState<LangCode>("pao");
  const [tone, setTone] = useState<ToneMode>("polite");

  const [sourceText, setSourceText] = useState("");
  const [result, setResult] = useState<TranslationResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [apkCopied, setApkCopied] = useState(false);
  const [emailCopied, setEmailCopied] = useState(false);

  const [phraseFilter, setPhraseFilter] = useState<(typeof PHRASE_CATEGORIES)[number]>("All");
  const [history, setHistory] = useState<HistoryItem[]>(() => {
    try {
      const saved = localStorage.getItem(HISTORY_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as HistoryItem[]) : [];
    } catch {
      return [];
    }
  });

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history.slice(0, 12)));
    } catch {
      // Ignore storage quota errors
    }
  }, [history]);

  const recordHistory = (
    usedMode: InputMode,
    translation: TranslationResult,
    src: LangCode,
    tgt: LangCode,
    usedTone: ToneMode
  ) => {
    const entry: HistoryItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      mode: usedMode,
      sourceLang: src,
      targetLang: tgt,
      tone: usedTone,
      timestamp: Date.now(),
      result: translation,
    };
    setHistory((prev) => [entry, ...prev].slice(0, 12));
  };

  const handleSwapLanguages = () => {
    const nextSource = targetLang;
    const nextTarget = sourceLang;
    setSourceLang(nextSource);
    setTargetLang(nextTarget);
    setError(null);

    if (mode === "text" && result?.translatedText) {
      setSourceText(result.translatedText);
      setResult(null);
    }
  };

  const runTextTranslation = async (
    textToTranslate: string,
    srcLang: LangCode = sourceLang,
    tgtLang: LangCode = targetLang,
    selectedTone: ToneMode = tone
  ) => {
    const trimmed = textToTranslate.trim();
    if (!trimmed) {
      setError("Please enter text to translate.");
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const typed = await postApiJson<TranslationResult>(
        "/api/translate-text",
        {
          text: trimmed,
          sourceLang: srcLang,
          targetLang: tgtLang,
          tone: selectedTone,
        },
        "Translation request failed."
      );
      setResult(typed);
      recordHistory("text", typed, srcLang, tgtLang, selectedTone);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to complete translation.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleTranslateImage = async (imageBase64: string, mimeType: string) => {
    setIsLoading(true);
    setError(null);

    try {
      const typed = await postApiJson<TranslationResult>(
        "/api/translate-image",
        {
          imageBase64,
          mimeType,
          targetLang,
          tone,
        },
        "Image translation failed."
      );
      setResult(typed);
      recordHistory("image", typed, sourceLang, targetLang, tone);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to translate image.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleTranslateVoice = async (audioBase64: string, mimeType: string) => {
    setIsLoading(true);
    setError(null);

    try {
      const typed = await postApiJson<TranslationResult>(
        "/api/translate-voice",
        {
          audioBase64,
          mimeType,
          sourceLang,
          targetLang,
          tone,
        },
        "Voice translation failed."
      );
      setResult(typed);
      recordHistory("voice", typed, sourceLang, tgtLangOrFallback(targetLang), tone);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to translate voice recording.");
    } finally {
      setIsLoading(false);
    }
  };

  function tgtLangOrFallback(lang: LangCode): LangCode {
    return lang === "th" ? "th" : "pao";
  }

  const handleSelectPhrase = (phrase: PhraseEntry) => {
    const inputVal = sourceLang === "th" ? phrase.thai : phrase.pao;
    setMode("text");
    setSourceText(inputVal);
    setError(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
    runTextTranslation(inputVal, sourceLang, targetLang, tone);
  };

  const handleUseExtractedAsSource = (extractedText: string) => {
    setMode("text");
    setSourceText(extractedText);
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  };

  const handleRestoreHistory = (item: HistoryItem) => {
    setSourceLang(item.sourceLang);
    setTargetLang(item.targetLang);
    setTone(item.tone);
    setMode("text");
    setSourceText(item.result.sourceText);
    setResult(item.result);
    setError(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const getAppSharePayload = () => ({
    title: "Thai-PaO Translator (Android APK & Web)",
    text: `Thai-PaO (ไทย ↔ ပအိုဝ်ႏ) bidirectional translator for text, camera photos, and voice.\nDownload Android APK: ${APK_DOWNLOAD_URL}\nOpen Web App: ${APP_PUBLIC_URL}`,
    url: APK_DOWNLOAD_URL,
  });

  const handleShareApp = async () => {
    const payload = getAppSharePayload();
    const outcome = await shareContent({
      ...payload,
      dialogTitle: "Share Thai-PaO App & APK Download",
    });
    if (outcome === "copied") {
      setShareFeedback("App & APK download link copied to clipboard.");
      window.setTimeout(() => setShareFeedback(null), 2600);
    }
  };

  const handleShareAppMessenger = async (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (canTriggerNativeOrWebShare()) {
      e.preventDefault();
    }
    const payload = getAppSharePayload();
    const outcome = await shareViaMessenger(payload);
    if (outcome === "copied") {
      setShareFeedback("Copied APK & app link — paste it in Facebook Messenger.");
      window.setTimeout(() => setShareFeedback(null), 3200);
    }
  };

  const handleCopyApkLink = async () => {
    const ok = await copyTextToClipboard(APK_DOWNLOAD_URL);
    if (ok) {
      setApkCopied(true);
      window.setTimeout(() => setApkCopied(false), 2200);
    }
  };

  const handleCopyEmail = async () => {
    const ok = await copyTextToClipboard(CONTACT_EMAIL);
    if (ok) {
      setEmailCopied(true);
      window.setTimeout(() => setEmailCopied(false), 2000);
    }
  };

  const quickSamples =
    sourceLang === "th"
      ? [
          { label: "Greeting", text: "สวัสดีครับ สบายดีไหม" },
          { label: "Price", text: "อันนี้ราคาเท่าไหร่ครับ" },
          { label: "Directions", text: "ไปตลาดทางไหนครับ" },
          { label: "Thank you", text: "ขอบคุณมากครับ" },
        ]
      : [
          { label: "Greeting", text: "မင်္ဂလာႏဒျာႏဩ နာꩻအဝ်ႏဟဝ်နေဟောင်း" },
          { label: "Price", text: "ယိုတဗာႏနဝ်ꩻ ငိုꩻခွိုင်းမုဲင်ꩻဟောင်း" },
          { label: "Water", text: "ကွီထီအွꩻတကောက်ꩻမွိုင်ဩ" },
          { label: "Thank you", text: "ကေꩻဇူꩻတင်ႏငါႏဩ" },
        ];

  const filteredPhrases =
    phraseFilter === "All"
      ? PHRASEBOOK_ENTRIES
      : PHRASEBOOK_ENTRIES.filter((item) => item.category === phraseFilter);

  const sourceLabel = sourceLang === "th" ? "Thai · ภาษาไทย" : "Pa'O · ပအိုဝ်ႏ";
  const targetLabel = targetLang === "pao" ? "Pa'O · ပအိုဝ်ႏ" : "Thai · ภาษาไทย";

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F9] text-slate-900">
      <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          <a
            href="#translator"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 font-display"
          >
            Thai-PaO
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a
              href="#translator"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Translator
            </a>
            <a
              href="#phrasebook"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Phrasebook
            </a>
            <a
              href="#history"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              History
            </a>
            <a
              href="#script-guide"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Script Guide
            </a>
          </nav>

          <button
            type="button"
            onClick={() => {
              setMode("voice");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            <Mic className="w-3.5 h-3.5" />
            <span>Voice Translate</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-12">
        <section id="translator" className="space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-1.5 max-w-2xl">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
                Thai &amp; Pa&apos;O Language Translator
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                Translate seamlessly between Thai (ภาษาไทย) and Pa&apos;O (ပအိုဝ်ႏ) via text, camera photos, or spoken voice.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
              <a
                href={APK_DOWNLOAD_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-teal-700"
              >
                <Download className="w-3.5 h-3.5 text-teal-700" />
                <span>Download APK</span>
              </a>

              <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
                {(["polite", "natural", "casual"] as ToneMode[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTone(t)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-teal-700 ${
                      tone === t
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center justify-between sm:justify-start gap-2 sm:gap-3">
              <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-sm font-semibold text-slate-900 whitespace-nowrap shrink-0">
                {sourceLabel}
              </div>

              <button
                type="button"
                onClick={handleSwapLanguages}
                aria-label="Swap source and target languages"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-teal-700 transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-teal-700"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </button>

              <div className="px-3 py-2 rounded-lg bg-teal-50/70 border border-teal-200 text-sm font-semibold text-teal-900 whitespace-nowrap shrink-0">
                {targetLabel}
              </div>
            </div>

            <div
              role="tablist"
              aria-label="Translation input mode"
              className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl"
            >
              {MODE_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = mode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setMode(tab.id);
                      setError(null);
                    }}
                    className={`min-h-[40px] px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-teal-700 ${
                      active
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between min-h-[340px]">
              {mode === "text" && (
                <div className="flex flex-col h-full justify-between gap-4">
                  <div className="space-y-3 flex-1 flex flex-col">
                    <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
                      <span className="text-xs font-semibold text-slate-800">
                        Enter {sourceLang === "th" ? "Thai" : "Pa'O"} text
                      </span>
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-mono-tabular text-slate-400">
                          {sourceText.length} chars
                        </span>
                        {sourceText && (
                          <button
                            type="button"
                            onClick={() => {
                              setSourceText("");
                              setResult(null);
                              setError(null);
                            }}
                            className="text-xs font-medium text-slate-500 hover:text-slate-900 flex items-center gap-1 whitespace-nowrap shrink-0"
                          >
                            <Eraser className="w-3.5 h-3.5" />
                            <span>Clear</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <textarea
                      ref={textareaRef}
                      value={sourceText}
                      onChange={(e) => setSourceText(e.target.value)}
                      onKeyDown={(e) => {
                        if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                          e.preventDefault();
                          runTextTranslation(sourceText);
                        }
                      }}
                      placeholder={
                        sourceLang === "th"
                          ? "พิมพ์ข้อความภาษาไทยที่นี่... (เช่น สวัสดีครับ สบายดีไหม)"
                          : "တဲမ်းသော့ꩻပအိုဝ်ႏငဝ်းယိုကို... (ဥပမာႏ မင်္ဂလာႏဒျာႏဩ)"
                      }
                      rows={6}
                      aria-label="Source text to translate"
                      className={`w-full flex-1 min-h-[160px] resize-none rounded-xl border border-slate-200 bg-slate-50/50 p-4 text-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-teal-700 focus:outline-none transition-colors ${
                        sourceLang === "th" ? "script-thai" : "script-pao"
                      }`}
                    />

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="text-xs text-slate-500">Quick try:</span>
                      {quickSamples.map((sample) => (
                        <button
                          key={sample.label}
                          type="button"
                          onClick={() => {
                            setSourceText(sample.text);
                            runTextTranslation(sample.text);
                          }}
                          className="min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-700 transition-colors whitespace-nowrap shrink-0"
                        >
                          {sample.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => runTextTranslation(sourceText)}
                    disabled={isLoading || !sourceText.trim()}
                    className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Translating...</span>
                      </>
                    ) : (
                      <span>Translate</span>
                    )}
                  </button>
                </div>
              )}

              {mode === "image" && (
                <ImageCapturePanel
                  targetLang={targetLang}
                  isLoading={isLoading}
                  onTranslateImage={handleTranslateImage}
                />
              )}

              {mode === "voice" && (
                <VoiceInputPanel
                  sourceLang={sourceLang}
                  targetLang={targetLang}
                  isLoading={isLoading}
                  onTranslateVoice={handleTranslateVoice}
                />
              )}
            </div>

            <TranslationOutput
              targetLang={targetLang}
              result={result}
              isLoading={isLoading}
              error={error}
              onUseExtractedAsSource={handleUseExtractedAsSource}
            />
          </div>
        </section>

        <section id="phrasebook" className="pt-4 border-t border-slate-200 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-slate-900">Essential Phrasebook</h2>
              <p className="text-xs text-slate-500">
                Select any phrase to load it into the translator and hear pronunciation.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl self-start sm:self-auto">
              {PHRASE_CATEGORIES.map((category) => (
                <button
                  key={category}
                  type="button"
                  onClick={() => setPhraseFilter(category)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    phraseFilter === category
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {category}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredPhrases.map((phrase) => (
              <button
                key={phrase.id}
                type="button"
                onClick={() => handleSelectPhrase(phrase)}
                className="text-left bg-white border border-slate-200 hover:border-teal-700/60 rounded-xl p-4 sm:p-5 transition-colors flex flex-col gap-3 focus-visible:outline-2 focus-visible:outline-teal-700"
              >
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="font-medium text-slate-900">{phrase.english}</span>
                  <span>{phrase.category}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                  <div className="space-y-0.5">
                    <p className="text-base font-medium text-slate-900 script-thai">{phrase.thai}</p>
                    <p className="text-[11px] font-mono-tabular text-slate-500">{phrase.thaiPhonetic}</p>
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-base font-medium text-teal-900 script-pao">{phrase.pao}</p>
                    <p className="text-[11px] font-mono-tabular text-teal-700">{phrase.paoPhonetic}</p>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>

        <section id="history" className="pt-4 border-t border-slate-200 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-slate-900">Recent Translations</h2>
              <p className="text-xs text-slate-500">
                Saved locally in this browser for quick reference.
              </p>
            </div>
            {history.length > 0 && (
              <button
                type="button"
                onClick={() => setHistory([])}
                className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-600 hover:text-rose-700 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear history</span>
              </button>
            )}
          </div>

          {history.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 text-center text-sm text-slate-500">
              No translations recorded yet. Your text, image, and voice translations will appear here.
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
              {history.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleRestoreHistory(item)}
                  className="w-full text-left px-4 sm:px-5 py-3.5 hover:bg-slate-50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="capitalize font-medium text-slate-700">{item.mode}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {item.sourceLang === "th" ? "Thai" : "Pa'O"} to{" "}
                        {item.targetLang === "pao" ? "Pa'O" : "Thai"}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">
                        {new Date(item.timestamp).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700 truncate">{item.result.sourceText}</p>
                  </div>

                  <p
                    className={`text-base font-semibold text-teal-900 sm:text-right truncate max-w-md ${
                      item.targetLang === "pao" ? "script-pao" : "script-thai"
                    }`}
                  >
                    {item.result.translatedText}
                  </p>
                </button>
              ))}
            </div>
          )}
        </section>

        <section id="script-guide" className="pt-4 border-t border-slate-200 space-y-4">
          <div className="space-y-1">
            <h2 className="text-xl font-bold text-slate-900">Pa&apos;O &amp; Thai Script Reference</h2>
            <p className="text-xs text-slate-500">
              Key orthographic markers used in Pa&apos;O Myanmar-Unicode and Thai scripts.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {SCRIPT_REFERENCE.map((item) => (
              <div
                key={item.name}
                className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="text-2xl font-semibold text-teal-800 script-pao">
                    {item.symbol}
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900">{item.name}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.role}</p>
                </div>
                <p className="text-xs font-medium text-slate-800 pt-2 border-t border-slate-100 script-pao">
                  {item.example}
                </p>
              </div>
            ))}
          </div>
        </section>
        <section id="contact" className="pt-4 border-t border-slate-200 space-y-4">
          <div className="space-y-1">
            <h2 className="text-xl font-bold text-slate-900">Download, Share &amp; Contact</h2>
            <p className="text-xs text-slate-500">
              Download the Android APK, share the download link with others, or contact us with feedback.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <a
                href={APK_DOWNLOAD_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
              >
                <Download className="w-4 h-4" />
                <span>Download APK</span>
              </a>

              <button
                type="button"
                onClick={handleShareApp}
                className="min-h-[46px] px-4 py-2.5 rounded-xl border border-teal-200 bg-teal-50/70 hover:bg-teal-100/70 text-teal-900 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
              >
                <Share2 className="w-4 h-4" />
                <span>Share App</span>
              </button>

              <a
                href="https://www.messenger.com/"
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleShareAppMessenger}
                className="min-h-[46px] px-4 py-2.5 rounded-xl border border-blue-200 bg-blue-50/70 hover:bg-blue-100/70 text-blue-800 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-teal-700"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Facebook Messenger</span>
              </a>

              <a
                href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Thai-PaO Translator")}`}
                className="min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-teal-700"
              >
                <Mail className="w-4 h-4 text-teal-700" />
                <span>Send Email</span>
              </a>
            </div>

            {shareFeedback && (
              <p className="text-xs text-teal-800 bg-teal-50 border border-teal-200 rounded-lg px-3 py-2">
                {shareFeedback}
              </p>
            )}

            <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
              <div className="flex items-center gap-2 min-w-0">
                <Download className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="text-slate-500 shrink-0">Android APK Link:</span>
                <a
                  href={APK_DOWNLOAD_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono-tabular font-medium text-teal-800 hover:underline truncate"
                >
                  Thai-PaO-debug.apk
                </a>
              </div>

              <button
                type="button"
                onClick={handleCopyApkLink}
                className="self-start sm:self-auto min-h-[36px] px-3 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
              >
                {apkCopied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-teal-700" />
                    <span className="text-teal-700">APK link copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy APK link</span>
                  </>
                )}
              </button>
            </div>

            <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
              <div className="flex items-center gap-2 min-w-0">
                <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="text-slate-500 shrink-0">Contact Email:</span>
                <a
                  href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Thai-PaO Translator")}`}
                  className="font-mono-tabular font-medium text-teal-800 hover:underline truncate"
                >
                  {CONTACT_EMAIL}
                </a>
              </div>

              <button
                type="button"
                onClick={handleCopyEmail}
                className="self-start sm:self-auto min-h-[36px] px-3 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
              >
                {emailCopied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-teal-700" />
                    <span className="text-teal-700">Email copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy email</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <span>Thai-PaO Translator · ไทย ↔ ပအိုဝ်ႏ</span>
          <div className="flex items-center gap-4">
            <a
              href={APK_DOWNLOAD_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-teal-800 hover:underline underline-offset-2 font-medium whitespace-nowrap"
            >
              Download Android APK
            </a>
            <a
              href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Thai-PaO Translator")}`}
              className="text-slate-600 hover:text-teal-800 hover:underline underline-offset-2 font-mono-tabular"
            >
              {CONTACT_EMAIL}
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
