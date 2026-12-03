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
    <div className="flex flex-col h-full justify-between gap-4">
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
        <div className="relative rounded-xl overflow-hidden bg-slate-950 border border-slate-200 min-h-[260px] flex items-center justify-center">
          <video
            ref={videoRef}
            playsInline
            muted
            className="w-full h-[280px] object-cover"
          />
          <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/80 via-black/40 to-transparent flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={stopCamera}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-white"
            >
              <X className="w-4 h-4" />
              <span>Cancel</span>
            </button>
            <button
              type="button"
              onClick={handleSnapPhoto}
              className="min-h-[44px] px-5 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-white"
            >
              <Camera className="w-4 h-4" />
              <span>Capture Photo</span>
            </button>
          </div>
        </div>
      ) : previewUrl ? (
        <div className="relative rounded-xl overflow-hidden bg-slate-100 border border-slate-200 min-h-[260px] flex items-center justify-center">
          <img
            src={previewUrl}
            alt="Selected document or sign to translate"
            referrerPolicy="no-referrer"
            className="w-full max-h-[300px] object-contain"
          />
          <button
            type="button"
            onClick={clearImage}
            aria-label="Remove selected image"
            className="absolute top-3 right-3 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-slate-900/75 hover:bg-slate-900 text-white transition-colors focus-visible:outline-2 focus-visible:outline-white"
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
          className={`rounded-xl border-2 border-dashed transition-colors min-h-[240px] p-6 flex flex-col items-center justify-center text-center gap-3 ${
            isDragging
              ? "border-teal-600 bg-teal-50/60"
              : "border-slate-300 bg-slate-50/70 hover:border-slate-400"
          }`}
        >
          <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-teal-700">
            <ImagePlus className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-sm">
            <p className="text-sm font-semibold text-slate-900">
              Capture or upload a sign, menu, or printed page
            </p>
            <p className="text-xs text-slate-500 leading-relaxed">
              Extracts Thai, Pa&apos;O, Burmese, or English text and translates it into{" "}
              {targetLang === "pao" ? "Pa'O (ပအိုဝ်ႏ)" : "Thai (ไทย)"}.
            </p>
          </div>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="mt-1 min-h-[40px] px-4 py-2 rounded-lg text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-teal-700"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Drop image here or browse</span>
          </button>
        </div>
      )}

      {cameraError && (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          {cameraError}
        </p>
      )}

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
        <button
          type="button"
          onClick={handleOpenCamera}
          disabled={isLoading}
          className="flex-1 min-h-[44px] px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          <Camera className="w-4 h-4" />
          <span>Take photo</span>
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isLoading}
          className="flex-1 min-h-[44px] px-4 py-2.5 rounded-lg bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 border border-slate-300 text-sm font-medium transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
        >
          <ImagePlus className="w-4 h-4" />
          <span>Choose image</span>
        </button>

        {previewUrl && (
          <button
            type="button"
            onClick={() => onTranslateImage(previewUrl, mimeType)}
            disabled={isLoading}
            className="flex-1 min-h-[44px] px-5 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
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
