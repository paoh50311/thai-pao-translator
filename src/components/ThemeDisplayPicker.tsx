import React from "react";
import { Monitor, Sun, Moon } from "lucide-react";
import { ThemeMode } from "../hooks/useTheme";

interface ThemeDisplayPickerProps {
  currentTheme: ThemeMode;
  onSelectTheme: (mode: ThemeMode) => void;
  showBrightnessBar?: boolean;
}

export function ThemeDisplayPicker({
  currentTheme,
  onSelectTheme,
  showBrightnessBar = true,
}: ThemeDisplayPickerProps) {
  return (
    <div className="space-y-4">
      {/* Light / Dark Phone Mockups card matching user's Android display settings */}
      <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm">
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          {/* Light Mode Mockup */}
          <button
            type="button"
            onClick={() => onSelectTheme("light")}
            className="group flex flex-col items-center text-center focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-xl p-1 transition-transform active:scale-[0.98]"
          >
            {/* Phone Illustration - Light */}
            <div
              className={`w-28 sm:w-32 h-44 sm:h-48 rounded-[22px] p-2 flex flex-col justify-between shadow-md transition-all duration-200 border-2 ${
                currentTheme === "light"
                  ? "border-emerald-500 ring-2 ring-emerald-500/20"
                  : "border-slate-300/80 dark:border-slate-700 opacity-90 group-hover:border-slate-400"
              }`}
              style={{
                background: "linear-gradient(180deg, #60a5fa 0%, #38bdf8 35%, #67e8f9 70%, #a7f3d0 100%)",
              }}
            >
              {/* Top phone widgets */}
              <div className="space-y-1.5 pt-1">
                <div className="grid grid-cols-2 gap-1.5">
                  <div className="h-6 rounded-lg bg-white/80 backdrop-blur-sm p-1 flex flex-col justify-center">
                    <div className="w-8 h-1 rounded-full bg-slate-400/60" />
                  </div>
                  <div className="h-6 rounded-lg bg-white/80 backdrop-blur-sm p-1 flex flex-col justify-center">
                    <div className="w-6 h-1 rounded-full bg-slate-400/60" />
                  </div>
                </div>
                <div className="flex gap-1 justify-center py-0.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-white/70" />
                  <div className="w-2.5 h-2.5 rounded-full bg-white/70" />
                  <div className="w-2.5 h-2.5 rounded-full bg-white/70" />
                  <div className="w-2.5 h-2.5 rounded-full bg-white/70" />
                  <div className="w-2.5 h-2.5 rounded-full bg-white/70" />
                </div>
              </div>

              {/* Bottom phone cards */}
              <div className="space-y-1.5 pb-1">
                <div className="h-4 rounded-md bg-white/80 backdrop-blur-sm" />
                <div className="h-7 rounded-lg bg-white/75 backdrop-blur-sm" />
                <div className="h-7 rounded-lg bg-white/75 backdrop-blur-sm" />
              </div>
            </div>

            {/* Label & Radio */}
            <span
              className={`mt-2.5 text-xs sm:text-sm font-medium transition-colors ${
                currentTheme === "light"
                  ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              Light mode
            </span>

            {/* Radio indicator */}
            <div
              className={`mt-1.5 w-5 h-5 rounded-full flex items-center justify-center transition-all ${
                currentTheme === "light"
                  ? "border-[2.5px] border-emerald-500 bg-white dark:bg-slate-900"
                  : "border-2 border-slate-400/70 dark:border-slate-600"
              }`}
            >
              {currentTheme === "light" && (
                <div className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              )}
            </div>
          </button>

          {/* Dark Mode Mockup */}
          <button
            type="button"
            onClick={() => onSelectTheme("dark")}
            className="group flex flex-col items-center text-center focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-xl p-1 transition-transform active:scale-[0.98]"
          >
            {/* Phone Illustration - Dark */}
            <div
              className={`w-28 sm:w-32 h-44 sm:h-48 rounded-[22px] p-2 flex flex-col justify-between shadow-md transition-all duration-200 border-2 ${
                currentTheme === "dark"
                  ? "border-emerald-500 ring-2 ring-emerald-500/20"
                  : "border-slate-300/80 dark:border-slate-700 opacity-90 group-hover:border-slate-400"
              }`}
              style={{
                background: "linear-gradient(180deg, #1e3a5f 0%, #0e7490 40%, #0d9488 75%, #059669 100%)",
              }}
            >
              {/* Top phone widgets */}
              <div className="space-y-1.5 pt-1">
                <div className="grid grid-cols-2 gap-1.5">
                  <div className="h-6 rounded-lg bg-slate-900/80 backdrop-blur-sm p-1 flex flex-col justify-center">
                    <div className="w-8 h-1 rounded-full bg-slate-300/70" />
                  </div>
                  <div className="h-6 rounded-lg bg-slate-900/80 backdrop-blur-sm p-1 flex flex-col justify-center">
                    <div className="w-6 h-1 rounded-full bg-slate-300/70" />
                  </div>
                </div>
                <div className="flex gap-1 justify-center py-0.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-slate-900/70" />
                  <div className="w-2.5 h-2.5 rounded-full bg-slate-900/70" />
                  <div className="w-2.5 h-2.5 rounded-full bg-slate-900/70" />
                  <div className="w-2.5 h-2.5 rounded-full bg-slate-900/70" />
                  <div className="w-2.5 h-2.5 rounded-full bg-slate-900/70" />
                </div>
              </div>

              {/* Bottom phone cards */}
              <div className="space-y-1.5 pb-1">
                <div className="h-4 rounded-md bg-slate-900/80 backdrop-blur-sm" />
                <div className="h-7 rounded-lg bg-slate-900/80 backdrop-blur-sm" />
                <div className="h-7 rounded-lg bg-slate-900/80 backdrop-blur-sm" />
              </div>
            </div>

            {/* Label & Radio */}
            <span
              className={`mt-2.5 text-xs sm:text-sm font-medium transition-colors ${
                currentTheme === "dark"
                  ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              Dark mode
            </span>

            {/* Radio indicator */}
            <div
              className={`mt-1.5 w-5 h-5 rounded-full flex items-center justify-center transition-all ${
                currentTheme === "dark"
                  ? "border-[2.5px] border-emerald-500 bg-white dark:bg-slate-900"
                  : "border-2 border-slate-400/70 dark:border-slate-600"
              }`}
            >
              {currentTheme === "dark" && (
                <div className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              )}
            </div>
          </button>
        </div>

        {/* System Default Option Row */}
        <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => onSelectTheme("system")}
            className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between text-left transition-colors ${
              currentTheme === "system"
                ? "bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700"
                : "bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            <div className="flex items-center gap-2.5">
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                  currentTheme === "system"
                    ? "bg-emerald-500 text-white"
                    : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300"
                }`}
              >
                <Monitor className="w-4 h-4" />
              </div>
              <div>
                <span
                  className={`block text-xs sm:text-sm font-medium ${
                    currentTheme === "system"
                      ? "text-emerald-700 dark:text-emerald-300 font-semibold"
                      : "text-slate-800 dark:text-slate-200"
                  }`}
                >
                  System Default
                </span>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                  စနစ်၏ မူလသတ်မှတ်ချက်အတိုင်း အလိုအလျောက်လိုက်နာမည်
                </span>
              </div>
            </div>

            <div
              className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                currentTheme === "system"
                  ? "border-[2.5px] border-emerald-500 bg-white dark:bg-slate-900"
                  : "border-2 border-slate-400/70 dark:border-slate-600"
              }`}
            >
              {currentTheme === "system" && (
                <div className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              )}
            </div>
          </button>
        </div>
      </div>

      {/* Brightness / Vivid Green Bar from Screenshot */}
      {showBrightnessBar && (
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            <span>Display Accent / အလင်းအမှောင်</span>
            <span className="text-[11px] font-mono-tabular text-emerald-600 dark:text-emerald-400">100%</span>
          </div>
          <div className="relative h-10 w-full rounded-full bg-emerald-500 flex items-center px-3.5 shadow-inner shadow-emerald-700/20">
            <Sun className="w-5 h-5 text-white animate-pulse" />
            <div className="ml-2.5 h-1.5 flex-1 rounded-full bg-white/40" />
          </div>
        </div>
      )}
    </div>
  );
}
