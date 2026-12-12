import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowLeftRight,
  BookMarked,
  BookOpen,
  Camera,
  Check,
  ChevronDown,
  Clock,
  Copy,
  Download,
  Eraser,
  ExternalLink,
  Info,
  Loader2,
  Mail,
  Menu,
  MessageCircle,
  Mic,
  Monitor,
  Moon,
  RefreshCw,
  Share2,
  Smartphone,
  Sun,
  Trash2,
  Type as TypeIcon,
  X,
} from "lucide-react";
import { ImageCapturePanel } from "./components/ImageCapturePanel";
import { LanguageSelectModal } from "./components/LanguageSelectModal";
import { ThemeDisplayPicker } from "./components/ThemeDisplayPicker";
import { TranslationOutput } from "./components/TranslationOutput";
import { VoiceInputPanel } from "./components/VoiceInputPanel";
import { useAdMobBanner } from "./hooks/useAdMobBanner";
import { usePWAInstall } from "./hooks/usePWAInstall";
import { ThemeMode, useTheme } from "./hooks/useTheme";
import { apiUrl, postApiJson } from "./lib/api";
import {
  APK_DOWNLOAD_URL,
  APP_PUBLIC_URL,
  CONTACT_EMAIL,
  CONTACT_FACEBOOK_URL,
  canTriggerNativeOrWebShare,
  copyTextToClipboard,
  shareContent,
  shareViaMessenger,
} from "./lib/share";
import {
  CURRENT_APP_VERSION,
  IS_NATIVE_ANDROID,
  UpdateCheckResult,
  activateWaitingWebUpdate,
  checkForAppUpdate,
  formatApkSize,
  formatReleaseDate,
} from "./lib/updater";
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
const CACHE_STORAGE_KEY = "thaipao_cache_v1";

function getCachedTranslation(key: string): TranslationResult | null {
  try {
    const raw = localStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, TranslationResult>;
    return map[key] ?? null;
  } catch {
    return null;
  }
}

function saveCachedTranslation(key: string, value: TranslationResult) {
  try {
    const raw = localStorage.getItem(CACHE_STORAGE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, TranslationResult>) : {};
    const keys = Object.keys(map);
    if (keys.length >= 80 && !map[key]) {
      delete map[keys[0]];
    }
    map[key] = value;
    localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

type AppSection =
  | "translator"
  | "phrasebook"
  | "history"
  | "script"
  | "share"
  | "contact"
  | "about"
  | "update";

const MODE_TABS: {
  id: InputMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "text", label: "Text", icon: TypeIcon },
  { id: "image", label: "Image", icon: Camera },
  { id: "voice", label: "Voice", icon: Mic },
];

const PHRASE_CATEGORIES = ["All", "Greetings", "Market & Food", "Travel", "Courtesy"] as const;

const THEME_OPTIONS: {
  id: ThemeMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "light", label: "Light Mode", icon: Sun },
  { id: "dark", label: "Dark Mode", icon: Moon },
  { id: "system", label: "System Default", icon: Monitor },
];

export default function App() {
  const [activeSection, setActiveSection] = useState<AppSection>("translator");
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const [mode, setMode] = useState<InputMode>("text");
  const [sourceLang, setSourceLang] = useState<LangCode>("th");
  const [targetLang, setTargetLang] = useState<LangCode>("pao");
  const [selectingLangFor, setSelectingLangFor] = useState<"source" | "target" | null>(null);
  const [tone, setTone] = useState<ToneMode>("polite");

  const [sourceText, setSourceText] = useState("");
  const [result, setResult] = useState<TranslationResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [apkCopied, setApkCopied] = useState(false);
  const [emailCopied, setEmailCopied] = useState(false);
  const [facebookCopied, setFacebookCopied] = useState(false);
  const [showIOSInstallGuide, setShowIOSInstallGuide] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);

  const { theme, setTheme } = useTheme();
  const { isInstallable, isInstalled, isIOS, install: installPWA } = usePWAInstall();
  const { isBannerReserved } = useAdMobBanner();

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

  useEffect(() => {
    fetch(apiUrl("/api/health")).catch(() => {});
    if (IS_NATIVE_ANDROID) {
      checkForAppUpdate(false)
        .then((res) => setUpdateInfo(res))
        .catch(() => {});
    }
  }, []);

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

  const handleChooseLanguage = (chosen: LangCode) => {
    if (selectingLangFor === "source") {
      if (chosen === targetLang) {
        setTargetLang(sourceLang);
      }
      setSourceLang(chosen);
    } else if (selectingLangFor === "target") {
      if (chosen === sourceLang) {
        setSourceLang(targetLang);
      }
      setTargetLang(chosen);
    }
    setSelectingLangFor(null);
    setError(null);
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

    const localCacheKey = `${tgtLang}:${selectedTone}:${trimmed}`;
    const localCached = getCachedTranslation(localCacheKey);
    if (localCached) {
      setError(null);
      setResult(localCached);
      recordHistory("text", localCached, srcLang, tgtLang, selectedTone);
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
      saveCachedTranslation(localCacheKey, typed);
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
      recordHistory("voice", typed, sourceLang, targetLang === "th" ? "th" : "pao", tone);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to translate voice recording.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectPhrase = (phrase: PhraseEntry) => {
    const inputVal = sourceLang === "th" ? phrase.thai : phrase.pao;
    setActiveSection("translator");
    setMode("text");
    setSourceText(inputVal);
    setError(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
    runTextTranslation(inputVal, sourceLang, targetLang, tone);
  };

  const handleUseExtractedAsSource = (extractedText: string) => {
    setActiveSection("translator");
    setMode("text");
    setSourceText(extractedText);
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  };

  const handleRestoreHistory = (item: HistoryItem) => {
    setActiveSection("translator");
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

  const handleCopyFacebook = async () => {
    const ok = await copyTextToClipboard(CONTACT_FACEBOOK_URL);
    if (ok) {
      setFacebookCopied(true);
      window.setTimeout(() => setFacebookCopied(false), 2000);
    }
  };

  const runUpdateCheck = async (forceFresh = true) => {
    setIsCheckingUpdate(true);
    setUpdateError(null);
    try {
      const res = await checkForAppUpdate(forceFresh);
      setUpdateInfo(res);
    } catch {
      setUpdateError(
        "Update စစ်ဆေး၍မရသေးပါ။ အင်တာနက်လိုင်း စစ်ပြီး ပြန်စမ်းကြည့်ပါ။"
      );
    } finally {
      setIsCheckingUpdate(false);
    }
  };

  const navigateSection = (section: AppSection) => {
    setActiveSection(section);
    setIsMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (section === "update") {
      runUpdateCheck(true);
    }
  };

  const getQuickSamples = (code: LangCode) => {
    switch (code) {
      case "th":
        return [
          { label: "Greeting", text: "สวัสดีครับ สบายดีไหม" },
          { label: "Price", text: "อันนี้ราคาเท่าไหร่ครับ" },
          { label: "Directions", text: "ไปตลาดทางไหนครับ" },
          { label: "Thank you", text: "ขอบคุณมากครับ" },
        ];
      case "pao":
        return [
          { label: "Greeting", text: "မင်္ဂလာႏဒျာႏဩ နာꩻအဝ်ႏဟဝ်နေဟောင်း" },
          { label: "Price", text: "ယိုတဗာႏနဝ်ꩻ ငိုꩻခွိုင်းမုဲင်ꩻဟောင်း" },
          { label: "Water", text: "ကွီထီအွꩻတကောက်ꩻမွိုင်ဩ" },
          { label: "Thank you", text: "ကေꩻဇူꩻတင်ႏငါႏဩ" },
        ];
      case "my":
        return [
          { label: "Greeting", text: "မင်္ဂလာပါ နေကောင်းလားခင်ဗျာ" },
          { label: "Price", text: "ဒါ ဘယ်လောက်လဲခင်ဗျာ" },
          { label: "Directions", text: "စျေး ဘယ်ဘက်သွားရမလဲ" },
          { label: "Thank you", text: "ကျေးဇူးအများကြီးတင်ပါတယ်" },
        ];
      case "shn":
        return [
          { label: "Greeting", text: "မႂ်ႇသုင်ၶႃႈ ယူႇလီယူႇႁႃႉ" },
          { label: "Price", text: "ဢၼ်ၼႆႉ ၵႃႈႁိုဝ်ၶႃႈ" },
          { label: "Market", text: "ၵႂႃႇၵၢတ်ႇ တၢင်းလႂ်ၶႃႈ" },
          { label: "Thank you", text: "ယိၼ်းၸူမ်းၶႃႈ" },
        ];
    }
  };

  const getPlaceholder = (code: LangCode) => {
    switch (code) {
      case "th":
        return "พิมพ์ข้อความภาษาไทยที่นี่...";
      case "pao":
        return "တဲမ်းသော့ꩻပအိုဝ်ႏငဝ်းယိုကို...";
      case "my":
        return "မြန်မာစာ ရိုက်ထည့်ပါ...";
      case "shn":
        return "တႅမ်ႈလိၵ်ႈတႆး တီႈၼႆႈ...";
    }
  };

  const getScriptClass = (code: LangCode) => {
    switch (code) {
      case "th":
        return "script-thai";
      case "pao":
        return "script-pao";
      case "my":
        return "script-burmese";
      case "shn":
        return "script-shan";
    }
  };

  const quickSamples = getQuickSamples(sourceLang);

  const filteredPhrases =
    phraseFilter === "All"
      ? PHRASEBOOK_ENTRIES
      : PHRASEBOOK_ENTRIES.filter((item) => item.category === phraseFilter);

  const getLangName = (code: LangCode) => {
    switch (code) {
      case "th":
        return "Thai · ไทย";
      case "pao":
        return "Pa'O · ပအိုဝ်ႏ";
      case "my":
        return "Myanmar · မြန်မာ";
      case "shn":
        return "Shan · တႆး";
    }
  };

  const sourceLabel = getLangName(sourceLang);
  const targetLabel = getLangName(targetLang);

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F9] dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      <header className="sticky top-0 z-30 h-13 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-lg mx-auto h-full px-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setIsMenuOpen(true)}
              aria-label="Open menu"
              className="relative min-h-[40px] min-w-[40px] rounded-xl border border-emerald-500/30 dark:border-emerald-500/40 bg-white dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-slate-700 text-emerald-600 dark:text-emerald-400 flex items-center justify-center transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-600"
            >
              <Menu className="w-5 h-5" />
              {updateInfo?.hasUpdate && (
                <span
                  aria-label="Update available"
                  className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-800"
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => navigateSection("translator")}
              className="text-left whitespace-nowrap shrink-0"
            >
              <span className="text-base font-extrabold tracking-tight text-emerald-600 dark:text-emerald-400 font-display">
                Thai-PaO
              </span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setActiveSection("translator");
                setMode("voice");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all shadow-sm shadow-emerald-600/25 whitespace-nowrap shrink-0 flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>Voice</span>
            </button>
          </div>
        </div>
      </header>

      {isMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label="App Menu"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            onClick={() => setIsMenuOpen(false)}
          />
          <aside className="relative z-10 w-[86%] max-w-xs h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between overflow-y-auto shadow-xl">
            <div className="p-4 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h2 className="text-base font-extrabold text-emerald-600 dark:text-emerald-400 font-display">
                    Thai-PaO Menu
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                    ไทย ↔ ပအိုဝ်ႏ · မြန်မာ · တႆး{CURRENT_APP_VERSION ? ` · v${CURRENT_APP_VERSION}` : " Translator"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMenuOpen(false)}
                  aria-label="Close menu"
                  className="min-h-[38px] min-w-[38px] rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1.5">
                <p className="px-1 text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Navigation
                </p>
                <nav className="space-y-1">
                  {(
                    [
                      { id: "translator", label: "Translator", icon: TypeIcon },
                      { id: "phrasebook", label: "Essential Phrasebook", icon: BookOpen },
                      {
                        id: "history",
                        label: `Recent History (${history.length})`,
                        icon: Clock,
                      },
                      { id: "script", label: "Script Guide", icon: BookMarked },
                      { id: "share", label: "Download & Share", icon: Share2 },
                      { id: "update", label: "Check for Updates", icon: RefreshCw },
                      { id: "contact", label: "Contact Us", icon: Mail },
                      { id: "about", label: "About Us", icon: Info },
                    ] as const
                  ).map((item) => {
                    const Icon = item.icon;
                    const active = activeSection === item.id;
                    const showNew = item.id === "update" && Boolean(updateInfo?.hasUpdate);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigateSection(item.id)}
                        className={`w-full min-h-[42px] px-3 py-2 rounded-xl text-sm font-semibold flex items-center justify-between gap-2 transition-colors whitespace-nowrap ${
                          active
                            ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 shadow-sm"
                            : "text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50/60 dark:hover:bg-slate-800"
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {showNew && (
                          <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-emerald-600 text-white shrink-0">
                            New
                          </span>
                        )}
                      </button>
                    );
                  })}
                </nav>
              </div>

              <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <p className="px-1 text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Display & Theme (အလင်းအမှောင်)
                </p>
                <ThemeDisplayPicker
                  currentTheme={theme}
                  onSelectTheme={setTheme}
                  showBrightnessBar={false}
                />
              </div>
            </div>

            <div className="p-4 admob-drawer-safe-bottom border-t border-slate-100 dark:border-slate-800 space-y-2">
              <a
                href={APK_DOWNLOAD_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-md shadow-emerald-600/25 whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>Download Android APK</span>
              </a>
              <a
                href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Thai-PaO Translator")}`}
                className="block text-center text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 truncate"
              >
                {CONTACT_EMAIL}
              </a>
            </div>
          </aside>
        </div>
      )}

      <main className="flex-1 w-full max-w-lg mx-auto px-3 pt-3 admob-safe-bottom space-y-3">
        {activeSection === "translator" && (
          <section id="translator" className="space-y-3">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-2.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setSelectingLangFor("source")}
                  aria-label="Select source language"
                  className="flex-1 min-w-0 px-2.5 sm:px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 hover:border-emerald-500 dark:hover:border-emerald-400 transition-colors flex items-center justify-between gap-1 group text-left shadow-sm"
                >
                  <div className="min-w-0">
                    <span className="block text-[10px] uppercase font-bold text-emerald-600 dark:text-emerald-400">
                      From (မူလ)
                    </span>
                    <span className="block text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate group-hover:text-emerald-600 dark:group-hover:text-emerald-400">
                      {sourceLabel}
                    </span>
                  </div>
                  <ChevronDown className="w-4 h-4 text-emerald-600 dark:text-emerald-400 group-hover:scale-110 transition-transform shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={handleSwapLanguages}
                  aria-label="Swap source and target languages"
                  className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-slate-700 text-emerald-600 dark:text-emerald-400 hover:border-emerald-400 transition-colors shrink-0 shadow-sm"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setSelectingLangFor("target")}
                  aria-label="Select target language"
                  className="flex-1 min-w-0 px-2.5 sm:px-3 py-2 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 hover:border-emerald-500 transition-colors flex items-center justify-between gap-1 group text-left shadow-sm"
                >
                  <div className="min-w-0">
                    <span className="block text-[10px] uppercase font-bold text-emerald-700 dark:text-emerald-400">
                      To (ဘာသာပြန်)
                    </span>
                    <span className="block text-xs sm:text-sm font-bold text-emerald-900 dark:text-emerald-200 truncate group-hover:text-emerald-600">
                      {targetLabel}
                    </span>
                  </div>
                  <ChevronDown className="w-4 h-4 text-emerald-600 dark:text-emerald-400 group-hover:scale-110 transition-transform shrink-0" />
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div
                  role="tablist"
                  aria-label="Translation input mode"
                  className="grid grid-cols-3 flex-1 items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl"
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
                        className={`min-h-[36px] px-2 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5 focus-visible:outline-2 focus-visible:outline-emerald-600 ${
                          active
                            ? "bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-sm border border-emerald-500/20"
                            : "text-slate-600 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 font-semibold"
                        }`}
                      >
                        <Icon className={`w-3.5 h-3.5 ${active ? "text-emerald-600 dark:text-emerald-400" : ""}`} />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-0.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl shrink-0">
                  {(["polite", "natural", "casual"] as ToneMode[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTone(t)}
                      className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-[11px] font-bold capitalize transition-all whitespace-nowrap shrink-0 ${
                        tone === t
                          ? "bg-emerald-600 text-white shadow-sm shadow-emerald-600/30"
                          : "text-slate-600 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 font-semibold"
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-4">
              {mode === "text" && (
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      Enter {sourceLabel.split(" · ")[0]} text
                    </span>
                    <div className="flex items-center gap-2.5">
                      <span className="text-[11px] font-mono-tabular text-slate-400 dark:text-slate-500">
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
                          className="text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 flex items-center gap-1 whitespace-nowrap shrink-0"
                        >
                          <Eraser className="w-3.5 h-3.5" />
                          <span>Clear</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="led-input-wrapper">
                    <div className="led-input-glow" aria-hidden="true">
                      <div className="led-spinner" />
                    </div>
                    <div className="led-input-border">
                      <div className="led-spinner" aria-hidden="true" />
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
                        placeholder={getPlaceholder(sourceLang)}
                        rows={4}
                        aria-label="Source text to translate"
                        className={`led-input-inner block w-full min-h-[112px] resize-none bg-white dark:bg-slate-950 p-3.5 text-base sm:text-lg text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none ${getScriptClass(
                          sourceLang
                        )}`}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 mr-0.5">
                      Quick:
                    </span>
                    {quickSamples.map((sample) => (
                      <button
                        key={sample.label}
                        type="button"
                        onClick={() => {
                          setSourceText(sample.text);
                          runTextTranslation(sample.text);
                        }}
                        className="min-h-[32px] px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-slate-700 hover:text-emerald-700 dark:hover:text-emerald-300 text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
                      >
                        {sample.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => runTextTranslation(sourceText)}
                    disabled={isLoading || !sourceText.trim()}
                    className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] disabled:opacity-50 text-white text-sm font-bold tracking-wide transition-all shadow-md shadow-emerald-600/25 whitespace-nowrap shrink-0 flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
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

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleShareApp}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share</span>
                </button>

                <a
                  href="https://www.messenger.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleShareAppMessenger}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-blue-200 dark:border-blue-800/70 bg-blue-50/70 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Messenger</span>
                </a>

                <a
                  href={APK_DOWNLOAD_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                  <span>Download APK</span>
                </a>

                <a
                  href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Thai-PaO Translator")}`}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
                >
                  <Mail className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                  <span>Email</span>
                </a>
              </div>

              {shareFeedback && (
                <p className="w-full text-[11px] text-teal-800 dark:text-teal-300 px-1">
                  {shareFeedback}
                </p>
              )}
            </div>
          </section>
        )}

        {activeSection === "phrasebook" && (
          <section id="phrasebook" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => navigateSection("translator")}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
              <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                Essential Phrasebook
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl">
              {PHRASE_CATEGORIES.map((category) => (
                <button
                  key={category}
                  type="button"
                  onClick={() => setPhraseFilter(category)}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    phraseFilter === category
                      ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                  }`}
                >
                  {category}
                </button>
              ))}
            </div>

            <div className="space-y-2.5">
              {filteredPhrases.map((phrase) => (
                <button
                  key={phrase.id}
                  type="button"
                  onClick={() => handleSelectPhrase(phrase)}
                  className="w-full text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-700/60 rounded-xl p-3.5 transition-colors flex flex-col gap-2.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {phrase.english}
                    </span>
                    <span>{phrase.category}</span>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 script-thai">
                        {phrase.thai}
                      </p>
                      <p className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                        {phrase.thaiPhonetic}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm font-medium text-teal-800 dark:text-teal-300 script-pao">
                        {phrase.pao}
                      </p>
                      <p className="text-[11px] font-mono-tabular text-teal-700 dark:text-teal-400">
                        {phrase.paoPhonetic}
                      </p>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {activeSection === "history" && (
          <section id="history" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => navigateSection("translator")}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
              <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                Recent History
              </h2>
              {history.length > 0 && (
                <button
                  type="button"
                  onClick={() => setHistory([])}
                  className="min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-rose-600 dark:text-rose-400 flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              )}
            </div>

            {history.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                No translations recorded yet.
              </div>
            ) : (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
                {history.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleRestoreHistory(item)}
                    className="w-full text-left px-3.5 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors space-y-1"
                  >
                    <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="capitalize font-medium text-slate-700 dark:text-slate-300">
                        {item.mode}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {item.sourceLang === "th" ? "Thai" : "Pa'O"} →{" "}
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
                    <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                      {item.result.sourceText}
                    </p>
                    <p
                      className={`text-sm font-semibold text-teal-800 dark:text-teal-300 truncate ${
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
        )}

        {activeSection === "script" && (
          <section id="script-guide" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => navigateSection("translator")}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
              <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                Script Guide
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {SCRIPT_REFERENCE.map((item) => (
                <div
                  key={item.name}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-col justify-between gap-2.5"
                >
                  <div className="space-y-1.5">
                    <div className="text-2xl font-semibold text-teal-700 dark:text-teal-400 script-pao">
                      {item.symbol}
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {item.name}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {item.role}
                    </p>
                  </div>
                  <p className="text-xs font-medium text-slate-800 dark:text-slate-200 pt-2 border-t border-slate-100 dark:border-slate-800 script-pao">
                    {item.example}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {activeSection === "share" && (
          <section id="contact" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => navigateSection("translator")}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
              <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                Download &amp; Share
              </h2>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col gap-3.5">
              <div className="grid grid-cols-2 gap-2.5">
                <a
                  href={APK_DOWNLOAD_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  <span>Download APK</span>
                </a>

                <button
                  type="button"
                  onClick={handleShareApp}
                  className="min-h-[44px] px-3 py-2 rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/60 text-teal-900 dark:text-teal-200 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Share App</span>
                </button>

                <a
                  href="https://www.messenger.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleShareAppMessenger}
                  className="min-h-[44px] px-3 py-2 rounded-xl border border-blue-200 dark:border-blue-800/70 bg-blue-50/70 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Messenger</span>
                </a>

                <a
                  href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Thai-PaO Translator")}`}
                  className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2"
                >
                  <Mail className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                  <span>Send Email</span>
                </a>
              </div>

              {shareFeedback && (
                <p className="text-xs text-teal-800 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 rounded-lg px-3 py-2">
                  {shareFeedback}
                </p>
              )}

              {showIOSInstallGuide && !isInstalled && (
                <div className="text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 space-y-1">
                  <p className="font-semibold text-slate-900 dark:text-white">
                    Install on iPhone / iPad
                  </p>
                  <p>
                    Tap the <strong>Share</strong> button in Safari toolbar, then tap{" "}
                    <strong>Add to Home Screen</strong>.
                  </p>
                </div>
              )}

              {!isInstalled && (isInstallable || isIOS) && (
                <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl bg-teal-50/60 dark:bg-teal-950/40 border border-teal-200/80 dark:border-teal-800/70 px-3 py-2.5 text-xs">
                  <span className="text-teal-950 dark:text-teal-200 font-medium">
                    APK မလိုဘဲ ၁ ချက်တည်းထည့်သုံးနိုင်ပါသည်။
                  </span>
                  {isInstallable ? (
                    <button
                      type="button"
                      onClick={installPWA}
                      className="min-h-[36px] px-3 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      <span>Install Web App</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowIOSInstallGuide((prev) => !prev)}
                      className="min-h-[36px] px-3 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      <span>iPhone Install</span>
                    </button>
                  )}
                </div>
              )}

              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 p-3 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                <p className="font-semibold text-slate-900 dark:text-white">
                  Android ဖုန်းထဲ APK သွင်းနည်း
                </p>
                <ol className="list-decimal list-inside space-y-1 leading-relaxed">
                  <li>
                    Messenger မှဖွင့်ပါက <strong>⋮ → Open in Chrome</strong> ဖြင့် ဖွင့်ဒေါင်းပါ။
                  </li>
                  <li>
                    <strong>Allow from this source</strong> မေးလာလျှင် ဖွင့်ပေးပါ။
                  </li>
                  <li>
                    <strong>Play Protect</strong> ပေါ်လာလျှင် <strong>More details → Install anyway</strong> နှိပ်ပါ။
                  </li>
                </ol>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-500 dark:text-slate-400 truncate">
                  APK Link
                </span>
                <button
                  type="button"
                  onClick={handleCopyApkLink}
                  className="min-h-[36px] px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium whitespace-nowrap shrink-0 flex items-center gap-1.5"
                >
                  {apkCopied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                      <span className="text-teal-700 dark:text-teal-400">APK link copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy APK link</span>
                    </>
                  )}
                </button>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                <a
                  href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Thai-PaO Translator")}`}
                  className="font-mono-tabular font-medium text-teal-800 dark:text-teal-300 hover:underline truncate"
                >
                  {CONTACT_EMAIL}
                </a>
                <button
                  type="button"
                  onClick={handleCopyEmail}
                  className="min-h-[36px] px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium whitespace-nowrap shrink-0 flex items-center gap-1.5"
                >
                  {emailCopied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                      <span className="text-teal-700 dark:text-teal-400">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy email</span>
                    </>
                  )}
                </button>
              </div>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                <a
                  href={CONTACT_FACEBOOK_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-blue-700 dark:text-blue-400 hover:underline flex items-center gap-1.5 truncate"
                >
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Facebook</span>
                </a>
                <button
                  type="button"
                  onClick={handleCopyFacebook}
                  className="min-h-[36px] px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium whitespace-nowrap shrink-0 flex items-center gap-1.5"
                >
                  {facebookCopied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                      <span className="text-teal-700 dark:text-teal-400">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy link</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </section>
        )}

        {activeSection === "contact" && (
          <section id="contact-us" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => navigateSection("translator")}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
              <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                Contact Us
              </h2>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3.5">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Facebook
                </p>
                <a
                  href={CONTACT_FACEBOOK_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] text-white text-sm font-semibold transition-colors flex items-center justify-between gap-2"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <svg
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      className="w-4 h-4 shrink-0"
                      aria-hidden="true"
                    >
                      <path d="M22 12.06C22 6.5 17.52 2 12 2S2 6.5 2 12.06c0 5.02 3.66 9.18 8.44 9.94v-7.03H7.9v-2.91h2.54V9.84c0-2.52 1.49-3.91 3.78-3.91 1.09 0 2.24.2 2.24.2v2.47h-1.26c-1.24 0-1.63.78-1.63 1.57v1.89h2.78l-.44 2.91h-2.34V22c4.78-.76 8.44-4.92 8.44-9.94Z" />
                    </svg>
                    <span className="truncate">Open Facebook</span>
                  </span>
                  <ExternalLink className="w-4 h-4 shrink-0 opacity-90" />
                </a>
                <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 px-3 py-2 text-xs">
                  <a
                    href={CONTACT_FACEBOOK_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono-tabular text-blue-700 dark:text-blue-400 hover:underline truncate"
                  >
                    {CONTACT_FACEBOOK_URL}
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyFacebook}
                    className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium whitespace-nowrap shrink-0 flex items-center gap-1.5"
                  >
                    {facebookCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                        <span className="text-teal-700 dark:text-teal-400">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Email
                </p>
                <a
                  href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Thai-PaO Translator")}`}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold transition-colors flex items-center justify-between gap-2"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Mail className="w-4 h-4 shrink-0" />
                    <span className="truncate">Send Email</span>
                  </span>
                  <ExternalLink className="w-4 h-4 shrink-0 opacity-90" />
                </a>
                <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 px-3 py-2 text-xs">
                  <a
                    href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Thai-PaO Translator")}`}
                    className="font-mono-tabular text-teal-800 dark:text-teal-300 hover:underline truncate"
                  >
                    {CONTACT_EMAIL}
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyEmail}
                    className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium whitespace-nowrap shrink-0 flex items-center gap-1.5"
                  >
                    {emailCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                        <span className="text-teal-700 dark:text-teal-400">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        {activeSection === "about" && (
          <section id="about-us" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => navigateSection("translator")}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
              <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                About Us
              </h2>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex items-center gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/70 flex items-center justify-center text-teal-700 dark:text-teal-400 shrink-0">
                  <Info className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white font-display truncate">
                    Thai-PaO Translator
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    ไทย ↔ ပအိုဝ်ႏ
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-teal-50/50 dark:bg-teal-950/30 border border-teal-100 dark:border-teal-900/60 p-4">
                <p className="script-pao text-sm sm:text-base text-slate-800 dark:text-slate-100 break-words">
                  ကားကအဝ်ႏမင်္ဂလာႏဒျာႏသြ ယိုနဝ်ꩻခွေသွဥ်း(ခွန်းအေးထွန်း)ထွင်ႏလွေꩻဖေႏလိုꩻကတွိုႏလွဥ်စဒါႏထုဲင်ႏသားအတာႏတလꩻဒါႏတဝ်းဒွိုန်းထုဲင်ႏငဝ်းငွါသားဖုံႏနဝ်ꩻမꩻဖေႏနေးကသေနာႏယိုꩻယိုꩻနဝ်ꩻခွေသွဥ်းထွင်ႏသနယ်သြ ကားကအဝ်ႏကေꩻဇူꩻတင်ႏငါႏသြ
                </p>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Developer</span>
                  <span className="script-pao font-semibold text-slate-900 dark:text-white">
                    ခွန်းအေးထွန်း
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <a
                    href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Thai-PaO Translator")}`}
                    className="font-mono-tabular font-medium text-teal-800 dark:text-teal-300 hover:underline truncate"
                  >
                    {CONTACT_EMAIL}
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyEmail}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium whitespace-nowrap shrink-0 flex items-center gap-1.5"
                  >
                    {emailCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                        <span className="text-teal-700 dark:text-teal-400">Copied</span>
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
            </div>
          </section>
        )}

        {activeSection === "update" && (
          <section id="app-update" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => navigateSection("translator")}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
              <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                App Update
              </h2>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex items-start gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                    updateInfo?.hasUpdate
                      ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400"
                      : "bg-teal-50 dark:bg-teal-950/60 border-teal-200/80 dark:border-teal-800/70 text-teal-700 dark:text-teal-400"
                  }`}
                >
                  {isCheckingUpdate ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : updateInfo?.isUpToDate ? (
                    <Check className="w-5 h-5" />
                  ) : (
                    <RefreshCw className="w-5 h-5" />
                  )}
                </div>
                <div className="min-w-0 space-y-0.5">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    {isCheckingUpdate
                      ? "ဗားရှင်းအသစ် စစ်ဆေးနေပါသည်..."
                      : updateInfo?.hasUpdate
                        ? "ဗားရှင်းအသစ် ရရှိနိုင်ပါပြီ"
                        : updateInfo?.isUpToDate
                          ? "နောက်ဆုံးဗားရှင်း ဖြစ်နေပါပြီ"
                          : "Thai-PaO App Update"}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isCheckingUpdate
                      ? "GitHub Releases မှ နောက်ဆုံးဗားရှင်းကို စစ်နေပါသည်။"
                      : updateInfo?.hasUpdate
                        ? "အဟောင်းဖျက်စရာမလိုဘဲ APK အသစ်ကို ဒေါင်းပြီး ထပ်သွင်းနိုင်ပါသည်။"
                        : updateInfo?.isUpToDate
                          ? "လက်ရှိသုံးနေသော App သည် နောက်ဆုံးထွက်ဗားရှင်း ဖြစ်ပါသည်။"
                          : IS_NATIVE_ANDROID
                            ? "နောက်ဆုံးထွက် APK ကို တိုက်ရိုက်ဒေါင်းပြီး Update လုပ်နိုင်ပါသည်။"
                            : "Web App သည် အလိုအလျောက် Update ဖြစ်ပြီး Android APK ကိုလည်း ဒေါင်းနိုင်ပါသည်။"}
                  </p>
                </div>
              </div>

              {updateError && (
                <p className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl px-3 py-2.5">
                  {updateError}
                </p>
              )}

              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 divide-y divide-slate-200/70 dark:divide-slate-700/70 text-xs">
                <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">လက်ရှိဗားရှင်း</span>
                  <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                    {CURRENT_APP_VERSION
                      ? `v${CURRENT_APP_VERSION}`
                      : IS_NATIVE_ANDROID
                        ? "Installed APK"
                        : "Web App"}
                  </span>
                </div>
                <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">နောက်ဆုံးဗားရှင်း</span>
                  <span className="font-mono-tabular font-semibold text-teal-800 dark:text-teal-300">
                    {isCheckingUpdate
                      ? "..."
                      : updateInfo?.latest.versionName
                        ? `v${updateInfo.latest.versionName}`
                        : "Latest Release"}
                  </span>
                </div>
                {formatApkSize(updateInfo?.latest.apkSizeBytes) && (
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">APK ဖိုင်ဆိုက်</span>
                    <span className="font-mono-tabular font-medium text-slate-700 dark:text-slate-200">
                      {formatApkSize(updateInfo?.latest.apkSizeBytes)}
                    </span>
                  </div>
                )}
                {formatReleaseDate(updateInfo?.latest.publishedAt) && (
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">နောက်ဆုံးထွက်ချိန်</span>
                    <span className="font-mono-tabular text-slate-700 dark:text-slate-200 text-right">
                      {formatReleaseDate(updateInfo?.latest.publishedAt)}
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                {!IS_NATIVE_ANDROID && updateInfo?.webUpdateWaiting && (
                  <button
                    type="button"
                    onClick={activateWaitingWebUpdate}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Update Web App Now</span>
                  </button>
                )}

                <a
                  href={updateInfo?.latest.apkUrl || APK_DOWNLOAD_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors flex items-center justify-center gap-2 ${
                    IS_NATIVE_ANDROID && updateInfo?.hasUpdate
                      ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                      : "bg-teal-700 hover:bg-teal-800 text-white"
                  }`}
                >
                  <Download className="w-4 h-4" />
                  <span>
                    {IS_NATIVE_ANDROID && updateInfo?.hasUpdate
                      ? updateInfo.latest.versionName
                        ? `Update Now (v${updateInfo.latest.versionName})`
                        : "Update Now (Download APK)"
                      : "Download Latest APK"}
                  </span>
                </a>

                <button
                  type="button"
                  onClick={() => runUpdateCheck(true)}
                  disabled={isCheckingUpdate}
                  className="w-full min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-semibold transition-colors flex items-center justify-center gap-2"
                >
                  <RefreshCw className={`w-4 h-4 ${isCheckingUpdate ? "animate-spin" : ""}`} />
                  <span>{isCheckingUpdate ? "Checking..." : "Check Again"}</span>
                </button>
              </div>

              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 p-3 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                <p className="font-semibold text-slate-900 dark:text-white">
                  အဟောင်းမဖျက်ဘဲ Update လုပ်နည်း
                </p>
                <ol className="list-decimal list-inside space-y-1 leading-relaxed">
                  <li>အပေါ်က <strong>Update / Download APK</strong> ခလုတ်ကို နှိပ်ဒေါင်းပါ။</li>
                  <li>ဒေါင်းပြီးဖိုင်ကို ဖွင့်၍ <strong>Update</strong> နှိပ်ပါ (History မပျက်ပါ)။</li>
                  <li>
                    တကယ်လို့ <strong>App not installed</strong> ပေါ်ပါက အဟောင်းကို ၁ ကြိမ်ဖျက်ပြီး ပြန်သွင်းပေးပါ။
                  </li>
                </ol>
              </div>
            </div>
          </section>
        )}
      </main>
      {isBannerReserved && (
        <div
          aria-hidden="true"
          className="admob-banner-backdrop fixed inset-x-0 bottom-0 z-20 pointer-events-none bg-[#F6F8F9]/95 dark:bg-slate-950/95 border-t border-slate-200/80 dark:border-slate-800/80 backdrop-blur-sm"
        />
      )}

      <LanguageSelectModal
        isOpen={selectingLangFor !== null}
        onClose={() => setSelectingLangFor(null)}
        targetType={selectingLangFor ?? "source"}
        selectedCode={selectingLangFor === "source" ? sourceLang : targetLang}
        otherCode={selectingLangFor === "source" ? targetLang : sourceLang}
        onSelect={handleChooseLanguage}
      />
    </div>
  );
}
