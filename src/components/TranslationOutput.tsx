import React, { useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { TextToSpeech } from "@capacitor-community/text-to-speech";
import { Check, Copy, Loader2, MessageCircle, Share2, Square, Volume2 } from "lucide-react";
import { postApiJson } from "../lib/api";
import {
  APP_PUBLIC_URL,
  canTriggerNativeOrWebShare,
  copyTextToClipboard,
  formatTranslationShareText,
  shareContent,
  shareViaMessenger,
} from "../lib/share";
import { LangCode, TranslationResult } from "../types/translator";

interface TranslationOutputProps {
  targetLang: LangCode;
  result: TranslationResult | null;
  isLoading: boolean;
  error: string | null;
  onUseExtractedAsSource?: (text: string) => void;
}

export const TranslationOutput: React.FC<TranslationOutputProps> = ({
  targetLang,
  result,
  isLoading,
  error,
  onUseExtractedAsSource,
}) => {
  const [copied, setCopied] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isFetchingAudio, setIsFetchingAudio] = useState(false);
  const [ttsError, setTtsError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setCopied(false);
    setShareNote(null);
    setTtsError(null);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    if (Capacitor.isNativePlatform()) {
      TextToSpeech.stop().catch(() => {});
    }
    setIsSpeaking(false);
  }, [result]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      if (Capacitor.isNativePlatform()) {
        TextToSpeech.stop().catch(() => {});
      }
    };
  }, []);

  const handleCopy = async () => {
    if (!result?.translatedText) return;
    const ok = await copyTextToClipboard(result.translatedText);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleShare = async () => {
    if (!result?.translatedText) return;
    const text = formatTranslationShareText(
      result.sourceText,
      result.translatedText,
      result.phonetic
    );
    const outcome = await shareContent({
      title: "Thai-PaO Translation",
      text,
      url: APP_PUBLIC_URL,
      dialogTitle: "Share translation",
    });
    if (outcome === "copied") {
      setShareNote("Translation copied to clipboard for sharing.");
      window.setTimeout(() => setShareNote(null), 2600);
    }
  };

  const handleMessengerClick = async (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!result?.translatedText) {
      e.preventDefault();
      return;
    }
    if (canTriggerNativeOrWebShare()) {
      e.preventDefault();
    }
    const text = formatTranslationShareText(
      result.sourceText,
      result.translatedText,
      result.phonetic
    );
    const outcome = await shareViaMessenger({
      title: "Thai-PaO Translation",
      text,
      url: APP_PUBLIC_URL,
    });
    if (outcome === "copied") {
      setShareNote("Copied translation — paste in Facebook Messenger.");
      window.setTimeout(() => setShareNote(null), 3200);
    }
  };

  const handleToggleSpeak = async () => {
    if (!result?.translatedText) return;

    if (isSpeaking) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      if (Capacitor.isNativePlatform()) {
        TextToSpeech.stop().catch(() => {});
      }
      setIsSpeaking(false);
      return;
    }

    setTtsError(null);
    setIsFetchingAudio(true);

    try {
      const data = await postApiJson<{ audioBase64: string; mimeType?: string }>(
        "/api/tts",
        {
          text: result.translatedText,
          language: targetLang,
          phonetic: result.phonetic,
        },
        "Unable to generate audio playback."
      );

      const audio = new Audio(`data:${data.mimeType || "audio/wav"};base64,${data.audioBase64}`);
      audioRef.current = audio;
      audio.onended = () => setIsSpeaking(false);
      audio.onerror = () => {
        setIsSpeaking(false);
        setTtsError("Audio playback failed on this device.");
      };
      await audio.play();
      setIsSpeaking(true);
    } catch (err) {
      if (targetLang === "th") {
        if (Capacitor.isNativePlatform()) {
          try {
            setIsFetchingAudio(false);
            setIsSpeaking(true);
            await TextToSpeech.speak({
              text: result.translatedText,
              lang: "th-TH",
              rate: 0.92,
              pitch: 1.0,
              volume: 1.0,
              category: "ambient",
            });
            setIsSpeaking(false);
            return;
          } catch {
            setIsSpeaking(false);
          }
        }

        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          try {
            window.speechSynthesis.cancel();
            const utterance = new SpeechSynthesisUtterance(result.translatedText);
            utterance.lang = "th-TH";
            utterance.rate = 0.92;
            utterance.onend = () => setIsSpeaking(false);
            utterance.onerror = () => {
              setIsSpeaking(false);
              setTtsError("Speech playback is temporarily unavailable.");
            };
            window.speechSynthesis.speak(utterance);
            setIsSpeaking(true);
            return;
          } catch {
            // Fall through to error message
          }
        }
      }
      const msg = err instanceof Error ? err.message : "Speech playback failed.";
      setTtsError(msg);
      setIsSpeaking(false);
    } finally {
      setIsFetchingAudio(false);
    }
  };

  const getTargetLabel = (lang: LangCode) => {
    switch (lang) {
      case "th":
        return "Thai · ภาษาไทย";
      case "pao":
        return "Pa'O · ပအိုဝ်ႏ";
      case "my":
        return "Myanmar · မြန်မာဘာသာ";
      case "shn":
        return "Shan · လိၵ်ႈတႆး";
    }
  };

  const targetLabel = getTargetLabel(targetLang);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col justify-between min-h-[190px]">
      <div className="space-y-3.5">
        <div className="flex flex-col gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-slate-900 dark:text-slate-100 font-semibold truncate">{targetLabel}</span>
              {result?.detectedLanguage && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">From {result.detectedLanguage}</span>
                </>
              )}
            </div>
          </div>

          {result && !isLoading && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleToggleSpeak}
                disabled={isFetchingAudio}
                className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-teal-700"
              >
                {isFetchingAudio ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : isSpeaking ? (
                  <Square className="w-3.5 h-3.5 fill-current text-teal-600 dark:text-teal-400" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
                <span>{isSpeaking ? "Stop" : "Listen"}</span>
              </button>

              <button
                type="button"
                onClick={handleCopy}
                className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-teal-700"
              >
                {copied ? (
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

              <button
                type="button"
                onClick={handleShare}
                className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-teal-700"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share</span>
              </button>

              <a
                href="https://www.messenger.com/"
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleMessengerClick}
                aria-label="Share translation via Facebook Messenger"
                className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-blue-200 dark:border-blue-800/70 bg-blue-50/70 dark:bg-blue-950/50 hover:bg-blue-100/70 dark:hover:bg-blue-900/50 text-blue-800 dark:text-blue-300 text-xs font-medium transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-teal-700"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Messenger</span>
              </a>
            </div>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 p-3.5 text-xs sm:text-sm text-rose-900 dark:text-rose-200"
          >
            {error}
          </div>
        )}

        {isLoading ? (
          <div className="py-6 space-y-3">
            <div className="flex items-center gap-2 text-sm font-medium text-teal-800 dark:text-teal-300">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Translating into {targetLang === "pao" ? "Pa'O" : "Thai"}...</span>
            </div>
            <div className="space-y-2">
              <div className="h-6 w-4/5 bg-slate-100 dark:bg-slate-800 rounded-md animate-pulse" />
              <div className="h-4 w-3/5 bg-slate-100 dark:bg-slate-800 rounded-md animate-pulse" />
              <div className="h-12 w-full bg-slate-50 dark:bg-slate-800/60 rounded-lg animate-pulse mt-3" />
            </div>
          </div>
        ) : result ? (
          <div className="space-y-4">
            {result.sourceText && (
              <div className="text-xs text-slate-500 dark:text-slate-400 flex items-baseline justify-between gap-2">
                <span className="truncate">
                  Source:{" "}
                  <strong className="font-medium text-slate-700 dark:text-slate-200">
                    {result.sourceText}
                  </strong>
                </span>
                {onUseExtractedAsSource && (
                  <button
                    type="button"
                    onClick={() => onUseExtractedAsSource(result.sourceText)}
                    className="text-teal-700 dark:text-teal-400 hover:text-teal-800 font-medium underline underline-offset-2 whitespace-nowrap shrink-0"
                  >
                    Edit text
                  </button>
                )}
              </div>
            )}

            <div className="space-y-2">
              <p
                className={`text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white break-words ${
                  targetLang === "pao" ? "script-pao" : "script-thai"
                }`}
              >
                {result.translatedText}
              </p>
              {result.phonetic && (
                <p className="text-xs sm:text-sm font-mono-tabular text-teal-800 dark:text-teal-200 bg-teal-50/70 dark:bg-teal-950/50 border border-teal-100 dark:border-teal-900 rounded-lg px-3 py-2">
                  {result.phonetic}
                </p>
              )}
            </div>

            {shareNote && (
              <p className="text-xs text-teal-800 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 rounded-lg px-3 py-2">
                {shareNote}
              </p>
            )}

            {ttsError && (
              <p className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2">
                {ttsError}
              </p>
            )}

            {result.wordBreakdown && result.wordBreakdown.length > 0 && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Word Breakdown
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {result.wordBreakdown.slice(0, 5).map((item, idx) => (
                    <div
                      key={`${item.source}-${idx}`}
                      className="rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 px-2.5 py-2 flex flex-col gap-0.5"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span
                          className={`text-sm font-semibold text-slate-900 dark:text-slate-100 ${
                            targetLang === "pao" ? "script-pao" : "script-thai"
                          }`}
                        >
                          {item.target}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {item.source}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono-tabular text-teal-800 dark:text-teal-300">
                        {item.phonetic}
                      </div>
                      {item.note && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                          {item.note}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="py-6 text-center space-y-1.5">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Translation will appear here
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto leading-relaxed">
              Type Thai or Pa&apos;O text above, snap a photo, or record voice speech to translate.
            </p>
          </div>
        )}
      </div>

      {result?.culturalNote && !isLoading && (
        <div className="mt-4 pt-2.5 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          <span className="font-semibold text-slate-800 dark:text-slate-100">Usage note: </span>
          {result.culturalNote}
        </div>
      )}
    </div>
  );
};
