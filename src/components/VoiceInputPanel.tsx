import React, { useEffect, useRef, useState } from "react";
import { Loader2, Mic, Square, Upload } from "lucide-react";
import { LangCode } from "../types/translator";

interface VoiceInputPanelProps {
  sourceLang: LangCode | "auto";
  targetLang: LangCode;
  isLoading: boolean;
  onTranslateVoice: (audioBase64: string, mimeType: string) => void;
}

const BAR_COUNT = 20;

export const VoiceInputPanel: React.FC<VoiceInputPanelProps> = ({
  sourceLang,
  targetLang,
  isLoading,
  onTranslateVoice,
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [levels, setLevels] = useState<number[]>(() => Array(BAR_COUNT).fill(0.18));

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioFileRef = useRef<HTMLInputElement | null>(null);

  const cleanupRecordingResources = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setLevels(Array(BAR_COUNT).fill(0.18));
  };

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
      cleanupRecordingResources();
    };
  }, []);

  const startRecording = async () => {
    setMicError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMicError("Microphone recording is not supported in this browser. You can upload an audio clip instead.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const preferredTypes = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];
      const supportedMime = preferredTypes.find((type) => MediaRecorder.isTypeSupported(type)) || "";
      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const finalMime = (recorder.mimeType || "audio/webm").split(";")[0];
        const blob = new Blob(chunksRef.current, { type: finalMime });
        cleanupRecordingResources();

        if (blob.size < 256) {
          setMicError("Recording was too short. Hold and speak for at least one second.");
          return;
        }

        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === "string") {
            onTranslateVoice(reader.result, finalMime);
          }
        };
        reader.readAsDataURL(blob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start(200);
      setIsRecording(true);
      setElapsedSec(0);

      timerRef.current = window.setInterval(() => {
        setElapsedSec((prev) => prev + 1);
      }, 1000);

      const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioContextClass) {
        const audioCtx = new AudioContextClass();
        audioCtxRef.current = audioCtx;
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        const updateMeter = () => {
          analyser.getByteFrequencyData(dataArray);
          const nextLevels: number[] = [];
          for (let i = 0; i < BAR_COUNT; i++) {
            const idx = Math.min(dataArray.length - 1, Math.floor((i / BAR_COUNT) * dataArray.length));
            const normalized = Math.max(0.16, Math.min(1, dataArray[idx] / 190));
            nextLevels.push(normalized);
          }
          setLevels(nextLevels);
          rafRef.current = requestAnimationFrame(updateMeter);
        };
        rafRef.current = requestAnimationFrame(updateMeter);
      }
    } catch {
      cleanupRecordingResources();
      setIsRecording(false);
      setMicError(
        "Microphone permission was denied or no microphone was detected. Allow microphone access or upload an audio file."
      );
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const handleAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMicError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        onTranslateVoice(reader.result, file.type || "audio/mp3");
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const formatDuration = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  };

  const speakingLanguageLabel =
    sourceLang === "th"
      ? "Thai (ไทย)"
      : sourceLang === "pao"
        ? "Pa'O (ပအိုဝ်ႏ)"
        : sourceLang === "my"
          ? "Myanmar (မြန်မာ)"
          : sourceLang === "shn"
            ? "Shan (တႆး)"
            : "Thai, Pa'O, Myanmar, or Shan";

  const targetLanguageLabel =
    targetLang === "th"
      ? "Thai (ไทย)"
      : targetLang === "pao"
        ? "Pa'O (ပအိုဝ်ႏ)"
        : targetLang === "my"
          ? "Myanmar (မြန်မာ)"
          : "Shan (တႆး)";

  return (
    <div className="flex flex-col h-full justify-between gap-3">
      <input
        ref={audioFileRef}
        type="file"
        accept="audio/*"
        onChange={handleAudioUpload}
        className="hidden"
        aria-label="Upload audio clip to translate"
      />

      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/50 min-h-[170px] p-4 flex flex-col items-center justify-center text-center gap-4">
        <div className="flex items-end justify-center gap-1.5 h-12 w-full max-w-xs" aria-hidden="true">
          {levels.map((level, index) => (
            <div
              key={index}
              className={`w-2 rounded-sm transition-transform duration-75 origin-bottom ${
                isRecording ? "bg-emerald-600 dark:bg-emerald-400" : "bg-slate-300 dark:bg-slate-600"
              }`}
              style={{
                height: "100%",
                transform: `scaleY(${level})`,
              }}
            />
          ))}
        </div>

        <div className="space-y-1">
          <div className="text-base font-semibold font-mono-tabular text-slate-900 dark:text-slate-100">
            {isRecording ? `Recording · ${formatDuration(elapsedSec)}` : isLoading ? "Transcribing & translating..." : "Ready for voice input"}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs leading-relaxed">
            Speak in {speakingLanguageLabel} to translate into {targetLanguageLabel}.
          </p>
        </div>
      </div>

      {micError && (
        <p className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2">
          {micError}
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {isRecording ? (
          <button
            type="button"
            onClick={stopRecording}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
          >
            <Square className="w-4 h-4 fill-current" />
            <span>Stop &amp; translate</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={startRecording}
            disabled={isLoading}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] disabled:opacity-50 text-white text-sm font-bold transition-all shadow-md shadow-emerald-600/25 whitespace-nowrap shrink-0 flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Processing...</span>
              </>
            ) : (
              <>
                <Mic className="w-4 h-4" />
                <span>Start speaking</span>
              </>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={() => audioFileRef.current?.click()}
          disabled={isRecording || isLoading}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 text-sm font-medium transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
        >
          <Upload className="w-4 h-4" />
          <span>Upload audio</span>
        </button>
      </div>
    </div>
  );
};
