import React, { useEffect, useRef, useState } from "react";
import { Camera, ImagePlus, Loader2, RefreshCw, Upload, X } from "lucide-react";
import { LangCode } from "../types/translator";

interface ImageCapturePanelProps {
  targetLang: LangCode;
  isLoading: boolean;
  onTranslateImage: (imageBase64: string, mimeType: string) => void;
}

export const ImageCapturePanel: React.FC<ImageCapturePanelProps> = ({
  targetLang,
  isLoading,
  onTranslateImage,
}) => {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>("image/jpeg");
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mobileCameraInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setIsCameraOpen(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const handleOpenCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      mobileCameraInputRef.current?.click();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      setIsCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError(
        "Camera access was unavailable or denied. You can choose an image file or use your device camera picker below."
      );
      mobileCameraInputRef.current?.click();
    }
  };

  const handleSnapPhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const canvas = document.createElement("canvas");
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL("image/jpeg", 0.88);
    setPreviewUrl(dataUrl);
    setMimeType("image/jpeg");
    stopCamera();
  };

  const readFileAsImage = (file: File) => {
    if (!file.type.startsWith("image/")) {
      setCameraError("Please select a valid PNG, JPG, or WebP image file.");
      return;
    }
    setCameraError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setPreviewUrl(reader.result);
        setMimeType(file.type || "image/jpeg");
      }
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      readFileAsImage(file);
    }
    e.target.value = "";
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      readFileAsImage(file);
    }
  };

  const clearImage = () => {
    setPreviewUrl(null);
    setCameraError(null);
  };

  return (
    <div className="flex flex-col h-full justify-between gap-3">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
        aria-label="Choose image from device"
      />
      <input
        ref={mobileCameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileChange}
        className="hidden"
        aria-label="Capture photo with camera"
      />

      {isCameraOpen ? (
        <div className="relative rounded-xl overflow-hidden bg-slate-950 border border-slate-200 dark:border-slate-700 min-h-[200px] flex items-center justify-center">
          <video
            ref={videoRef}
            playsInline
            muted
            className="w-full h-[220px] object-cover"
          />
          <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/80 via-black/40 to-transparent flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={stopCamera}
              className="min-h-[42px] px-3.5 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-white"
            >
              <X className="w-4 h-4" />
              <span>Cancel</span>
            </button>
            <button
              type="button"
              onClick={handleSnapPhoto}
              className="min-h-[42px] px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-white"
            >
              <Camera className="w-4 h-4" />
              <span>Capture Photo</span>
            </button>
          </div>
        </div>
      ) : previewUrl ? (
        <div className="relative rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 min-h-[200px] flex items-center justify-center">
          <img
            src={previewUrl}
            alt="Selected document or sign to translate"
            referrerPolicy="no-referrer"
            className="w-full max-h-[240px] object-contain"
          />
          <button
            type="button"
            onClick={clearImage}
            aria-label="Remove selected image"
            className="absolute top-2.5 right-2.5 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-slate-900/75 hover:bg-slate-900 text-white transition-colors focus-visible:outline-2 focus-visible:outline-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`rounded-xl border-2 border-dashed transition-colors min-h-[170px] p-4 flex flex-col items-center justify-center text-center gap-2.5 ${
            isDragging
              ? "border-teal-600 bg-teal-50/60 dark:bg-teal-950/30"
              : "border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 hover:border-slate-400 dark:hover:border-slate-600"
          }`}
        >
          <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-teal-700 dark:text-teal-400">
            <ImagePlus className="w-5 h-5" />
          </div>
          <div className="space-y-1 max-w-xs">
            <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
              Capture or upload a sign, menu, or page
            </p>
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Translates Thai, Pa&apos;O, Burmese, or English text into{" "}
              {targetLang === "pao" ? "Pa'O (ပအိုဝ်ႏ)" : "Thai (ไทย)"}.
            </p>
          </div>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-teal-700"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Browse image</span>
          </button>
        </div>
      )}

      {cameraError && (
        <p className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2">
          {cameraError}
        </p>
      )}

      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={handleOpenCamera}
          disabled={isLoading}
          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white disabled:opacity-50 text-white dark:text-slate-900 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          <Camera className="w-4 h-4" />
          <span>Take photo</span>
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isLoading}
          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
        >
          <ImagePlus className="w-4 h-4" />
          <span>Choose image</span>
        </button>

        {previewUrl && (
          <button
            type="button"
            onClick={() => onTranslateImage(previewUrl, mimeType)}
            disabled={isLoading}
            className="col-span-2 min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Reading image...</span>
              </>
            ) : (
              <>
                <RefreshCw className="w-4 h-4" />
                <span>Translate image</span>
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
};
