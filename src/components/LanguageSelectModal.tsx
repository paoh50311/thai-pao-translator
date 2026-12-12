import React from "react";
import { Check, X, Globe } from "lucide-react";
import { LangCode } from "../types/translator";

export interface LanguageOption {
  code: LangCode;
  name: string;
  native: string;
  subtext: string;
  badge: string;
}

export const AVAILABLE_LANGUAGES: LanguageOption[] = [
  {
    code: "th",
    name: "Thai",
    native: "ภาษาไทย",
    subtext: "Central Thai (มาตรฐาน)",
    badge: "ไทย",
  },
  {
    code: "pao",
    name: "Pa'O",
    native: "ပအိုဝ်ႏ",
    subtext: "Southern / Taunggyi Standard",
    badge: "ပအိုဝ်ႏ",
  },
  {
    code: "my",
    name: "Myanmar",
    native: "မြန်မာဘာသာ",
    subtext: "Standard Burmese Unicode",
    badge: "မြန်မာ",
  },
  {
    code: "shn",
    name: "Shan",
    native: "လိၵ်ႈတႆး",
    subtext: "Tai Yai Shan Unicode",
    badge: "တႆး",
  },
];

interface LanguageSelectModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetType: "source" | "target";
  selectedCode: LangCode;
  otherCode: LangCode;
  onSelect: (code: LangCode) => void;
}

export function LanguageSelectModal({
  isOpen,
  onClose,
  targetType,
  selectedCode,
  otherCode,
  onSelect,
}: LanguageSelectModalProps) {
  if (!isOpen) return null;

  const title =
    targetType === "source"
      ? "မူလ ဘာသာစကား ရွေးပါ (From)"
      : "ဘာသာပြန်မည့် ဘာသာစကား (To)";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Globe className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">
                {title}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Thai · Pa'O · Myanmar · Shan
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Language Options List */}
        <div className="p-3 space-y-2 overflow-y-auto">
          {AVAILABLE_LANGUAGES.map((lang) => {
            const isSelected = selectedCode === lang.code;
            const isOther = otherCode === lang.code;

            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => {
                  onSelect(lang.code);
                  onClose();
                }}
                className={`w-full p-3 rounded-xl flex items-center justify-between text-left transition-all ${
                  isSelected
                    ? "bg-emerald-50 dark:bg-emerald-950/50 border-2 border-emerald-500 shadow-sm"
                    : "bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`px-2 py-1 rounded-md text-xs font-bold uppercase tracking-wider ${
                      isSelected
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {lang.badge}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {lang.native}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        ({lang.name})
                      </span>
                    </div>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {lang.subtext}
                      {isOther && " · (Currently set on other side)"}
                    </span>
                  </div>
                </div>

                {isSelected && (
                  <div className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
