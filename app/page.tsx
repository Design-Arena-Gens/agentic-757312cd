"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import clsx from "clsx";

type Controls = {
  warmth: number;
  contrast: number;
  saturation: number;
  vibrance: number;
  fade: number;
  grain: number;
  vignette: number;
  letterbox: boolean;
  tint: number;
};

type NumericControlKey = Exclude<keyof Controls, "letterbox">;

const DEFAULT_CONTROLS: Controls = {
  warmth: 8,
  contrast: 18,
  saturation: 22,
  vibrance: 12,
  fade: 6,
  grain: 18,
  vignette: 18,
  letterbox: true,
  tint: -4
};

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export default function Page() {
  const [videoSrc, setVideoSrc] = useState<string | null>(null);
  const [controls, setControls] = useState<Controls>(DEFAULT_CONTROLS);
  const [isPlaying, setIsPlaying] = useState(false);
  const [showComparisons, setShowComparisons] = useState(true);
  const [statusMessage, setStatusMessage] = useState(
    "Drop a clip to unlock cinematic magic."
  );

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastFrameRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (videoSrc) {
        URL.revokeObjectURL(videoSrc);
      }
    };
  }, [videoSrc]);

  const filterFromControls = useCallback(
    (values: Controls) => {
      const warmth = clamp(values.warmth, -50, 50);
      const contrast = clamp(values.contrast, -50, 50);
      const saturation = clamp(values.saturation, -50, 50);
      const vibrance = clamp(values.vibrance, -50, 50);
      const fade = clamp(values.fade, -30, 30);
      const tint = clamp(values.tint, -30, 30);

      const contrastFactor = 1 + contrast / 100;
      const saturationFactor = 1 + saturation / 100;
      const vibranceFactor = 1 + vibrance / 120;
      const brightnessFactor = 1 + fade / 180;
      const warmthShift = warmth / 200;
      const tintShift = tint / 200;

      return {
        filter: [
          `brightness(${brightnessFactor.toFixed(3)})`,
          `contrast(${contrastFactor.toFixed(3)})`,
          `saturate(${saturationFactor.toFixed(3)})`,
          `hue-rotate(${(warmthShift * 30).toFixed(2)}deg)`
        ].join(" "),
        vibranceFactor,
        warmthShift,
        tintShift
      };
    },
    []
  );

  const renderFrame = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) {
      return;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx || video.readyState < 2) {
      return;
    }

    if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
    }

    const { filter, vibranceFactor, warmthShift, tintShift } =
      filterFromControls(controls);
    ctx.filter = filter;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = frame.data;
    const grainAmount = controls.grain / 2550;
    const vignetteStrength = controls.vignette / 140;

    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;
    const maxDistance = Math.sqrt(centerX ** 2 + centerY ** 2);

    for (let i = 0; i < data.length; i += 4) {
      const x = (i / 4) % canvas.width;
      const y = Math.floor(i / 4 / canvas.width);
      const distance = Math.sqrt(
        (x - centerX) * (x - centerX) + (y - centerY) * (y - centerY)
      );
      const vignette = 1 - vignetteStrength * (distance / maxDistance) ** 1.6;

      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];

      const average = (r + g + b) / 3;
      const vibrance =
        (Math.max(r, g, b) - average) / 255 * vibranceFactor + 1;

      data[i] = clamp(
        (r * vibrance + 255 * warmthShift) * vignette + 255 * tintShift * 0.2,
        0,
        255
      );
      data[i + 1] = clamp(
        (g * (1 + vibrance * 0.5) + 255 * tintShift) * vignette,
        0,
        255
      );
      data[i + 2] = clamp(
        (b * (1 + vibrance * 0.3) - 255 * warmthShift * 0.2 + 255 * tintShift) *
          vignette,
        0,
        255
      );

      const grain = (Math.random() - 0.5) * 255 * grainAmount;
      data[i] = clamp(data[i] + grain, 0, 255);
      data[i + 1] = clamp(data[i + 1] + grain, 0, 255);
      data[i + 2] = clamp(data[i + 2] + grain, 0, 255);
    }

    ctx.putImageData(frame, 0, 0);

    if (controls.letterbox) {
      const barHeight = canvas.height * 0.12;
      ctx.fillStyle = "rgba(0, 0, 0, 0.85)";
      ctx.fillRect(0, 0, canvas.width, barHeight);
      ctx.fillRect(0, canvas.height - barHeight, canvas.width, barHeight);
    }

    lastFrameRef.current = window.requestAnimationFrame(renderFrame);
  }, [controls, filterFromControls]);

  useEffect(() => {
    if (!isPlaying) {
      return;
    }
    lastFrameRef.current = window.requestAnimationFrame(renderFrame);
    return () => {
      if (lastFrameRef.current) {
        window.cancelAnimationFrame(lastFrameRef.current);
      }
    };
  }, [isPlaying, renderFrame]);

  const handleFile = useCallback((file: File) => {
    if (!file.type.startsWith("video/")) {
      setStatusMessage("Please drop a video file.");
      return;
    }
    const url = URL.createObjectURL(file);
    setVideoSrc((previous) => {
      if (previous) URL.revokeObjectURL(previous);
      return url;
    });
    setIsPlaying(false);
    setStatusMessage(`Loaded ${file.name}. Press play to preview the grade.`);
  }, []);

  const onDrop = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.stopPropagation();

      if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
        handleFile(event.dataTransfer.files[0]);
        event.dataTransfer.clearData();
      }
    },
    [handleFile]
  );

  const onFileInput = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      if (event.target.files && event.target.files.length > 0) {
        handleFile(event.target.files[0]);
      }
    },
    [handleFile]
  );

  const togglePlayback = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play();
      setIsPlaying(true);
    } else {
      video.pause();
      setIsPlaying(false);
    }
  }, []);

  const resetControls = useCallback(() => {
    setControls(DEFAULT_CONTROLS);
    setStatusMessage("Reset to cinematic baseline.");
  }, []);

  const captureFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = "cinematic-frame.png";
    link.click();
  }, []);

  const updateControl = useCallback(
    (key: keyof Controls, value: number | boolean) => {
      setControls((current) => ({
        ...current,
        [key]: value
      }));
    },
    []
  );

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-start overflow-hidden px-6 py-12">
      <div className="gradient-ring" />
      <div className="grain-overlay" />

      <header className="relative z-10 mb-10 max-w-5xl text-center">
        <p className="text-sm uppercase tracking-[0.4em] text-neutral-400">
          Micrograding Suite
        </p>
        <h1 className="mt-4 font-heading text-5xl tracking-tight text-white sm:text-6xl">
          Elevate Your Footage <span className="text-cinematic-gold">Instantly</span>
        </h1>
        <p className="mt-4 text-lg text-neutral-300">
          Upload your clip and experience restrained cinematic grading: gentle curves,
          tasteful grain, and precise letterboxing. Small changes, big feel.
        </p>
      </header>

      <section
        className={clsx(
          "relative z-10 grid w-full max-w-6xl gap-8 rounded-3xl border border-neutral-800/60 bg-neutral-950/80 p-8 shadow-cinematic backdrop-blur-xl",
          "lg:grid-cols-[3fr_2fr]"
        )}
      >
        <div
          onDrop={onDrop}
          onDragOver={(event) => {
            event.preventDefault();
            event.stopPropagation();
          }}
          className={clsx(
            "relative flex min-h-[460px] flex-col justify-between gap-6 overflow-hidden rounded-2xl border border-neutral-800/40 bg-neutral-900/30 p-6"
          )}
        >
          {!videoSrc && (
            <label
              htmlFor="video-input"
              className="relative flex flex-1 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-neutral-700/70 bg-neutral-900/30 transition hover:border-cinematic-gold/70 hover:bg-neutral-900/60"
            >
              <input
                id="video-input"
                type="file"
                accept="video/*"
                className="hidden"
                onChange={onFileInput}
              />
              <div className="flex flex-col items-center gap-3 px-6 text-center">
                <div className="rounded-full bg-neutral-800/80 p-4">
                  <svg
                    viewBox="0 0 24 24"
                    className="h-10 w-10 text-neutral-400"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path
                      fill="currentColor"
                      d="M17 4h-1V2h-2v2H10V2H8v2H7a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3V7a3 3 0 0 0-3-3ZM7 6h10a1 1 0 0 1 1 1v3H6V7a1 1 0 0 1 1-1Zm10 14H7a1 1 0 0 1-1-1v-7h12v7a1 1 0 0 1-1 1Z"
                    />
                  </svg>
                </div>
                <p className="text-lg font-medium text-white">
                  Drop your footage
                </p>
                <p className="max-w-sm text-sm text-neutral-400">
                  Pro-tip: 24p clips with subtle motion respond beautifully to this grade.
                </p>
              </div>
            </label>
          )}

          {videoSrc && (
            <div className="flex flex-1 flex-col gap-4">
              <div className="relative flex flex-1 items-center justify-center overflow-hidden rounded-xl border border-neutral-800/40 bg-black">
                <video
                  ref={videoRef}
                  src={videoSrc}
                  className={clsx(
                    "h-full w-full object-contain opacity-50 transition",
                    showComparisons ? "md:w-1/2" : "hidden"
                  )}
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  controls={false}
                  loop
                  muted
                  playsInline
                />
                <canvas
                  ref={canvasRef}
                  className={clsx(
                    "absolute inset-0 h-full w-full object-contain transition",
                    showComparisons ? "md:left-1/2 md:w-1/2" : "w-full"
                  )}
                />
                {!showComparisons && controls.letterbox && (
                  <>
                    <div className="absolute top-0 h-16 w-full bg-gradient-to-b from-black/90 to-transparent" />
                    <div className="absolute bottom-0 h-16 w-full bg-gradient-to-t from-black/90 to-transparent" />
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  onClick={togglePlayback}
                  className="inline-flex items-center gap-2 rounded-full bg-cinematic-gold px-4 py-2 text-sm font-semibold text-black transition hover:bg-[#d4a167]"
                >
                  {isPlaying ? "Pause" : "Play"} Cinematic Preview
                </button>
                <div className="flex flex-wrap items-center gap-2 text-sm text-neutral-400">
                  <button
                    onClick={() => setShowComparisons((value) => !value)}
                    className="rounded-full border border-neutral-700/60 px-3 py-1.5 text-neutral-200 transition hover:border-cinematic-gold/70 hover:text-white"
                  >
                    {showComparisons ? "Solo Masterpiece" : "Split View"}
                  </button>
                  <button
                    onClick={captureFrame}
                    className="rounded-full border border-neutral-700/60 px-3 py-1.5 text-neutral-200 transition hover:border-cinematic-gold/70 hover:text-white"
                  >
                    Capture Frame
                  </button>
                  <button
                    onClick={resetControls}
                    className="rounded-full border border-neutral-700/60 px-3 py-1.5 text-neutral-200 transition hover:border-cinematic-gold/70 hover:text-white"
                  >
                    Reset Grade
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="rounded-xl border border-neutral-800/50 bg-neutral-900/40 px-4 py-3 text-sm text-neutral-300">
            {statusMessage}
          </div>
        </div>

        <aside className="relative flex flex-col gap-6 rounded-2xl border border-neutral-800/40 bg-neutral-900/30 p-6">
          <h2 className="font-heading text-2xl text-neutral-50">
            Cinematic Micro Adjustments
          </h2>
          <p className="text-sm text-neutral-400">
            Nuanced refinements emulate filmic color science. Slide subtly to preserve the natural charm of your footage while adding polish.
          </p>

          <div className="space-y-5">
            {(
              [
                ["warmth", "Amber Push"],
                ["contrast", "Shadow Contrast"],
                ["saturation", "Color Depth"],
                ["vibrance", "Skin Vibrance"],
                ["fade", "Analog Fade"],
                ["tint", "Green-Magenta Trim"]
              ] as Array<[NumericControlKey, string]>
            ).map(([key, label]) => (
              <div key={key} className="space-y-2">
                <div className="flex items-center justify-between text-xs uppercase tracking-[0.3em] text-neutral-500">
                  <span>{label}</span>
                  <span className="font-semibold text-neutral-200">
                    {controls[key].toFixed(0)}
                  </span>
                </div>
                <input
                  type="range"
                  min={-40}
                  max={40}
                  value={controls[key]}
                  onChange={(event) =>
                    updateControl(key, Number.parseFloat(event.target.value))
                  }
                  className="w-full accent-cinematic-gold"
                />
              </div>
            ))}

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs uppercase tracking-[0.3em] text-neutral-500">
                <span>Texture Grain</span>
                <span className="font-semibold text-neutral-200">
                  {controls.grain.toFixed(0)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={40}
                value={controls.grain}
                onChange={(event) =>
                  updateControl("grain", Number.parseFloat(event.target.value))
                }
                className="w-full accent-cinematic-gold"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs uppercase tracking-[0.3em] text-neutral-500">
                <span>Vignette Wrap</span>
                <span className="font-semibold text-neutral-200">
                  {controls.vignette.toFixed(0)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={40}
                value={controls.vignette}
                onChange={(event) =>
                  updateControl(
                    "vignette",
                    Number.parseFloat(event.target.value)
                  )
                }
                className="w-full accent-cinematic-gold"
              />
            </div>

            <label className="flex items-center justify-between rounded-xl border border-neutral-800/50 bg-neutral-900/50 px-4 py-3 text-sm text-neutral-200">
              <span className="uppercase tracking-[0.4em] text-neutral-500">
                Letterbox
              </span>
              <input
                type="checkbox"
                checked={controls.letterbox}
                onChange={(event) => updateControl("letterbox", event.target.checked)}
                className="h-4 w-4 accent-cinematic-gold"
              />
            </label>
          </div>

          <div className="rounded-xl border border-neutral-800/40 bg-neutral-900/40 p-4 text-xs text-neutral-400">
            <p className="font-semibold uppercase tracking-[0.3em] text-neutral-500">
              Pro Tip
            </p>
            <p className="mt-3">
              For true cinematic rhythm, pair these color tweaks with 24fps playback
              and slight motion blur. Subtle adjustments keep your story authentic while elevating polish.
            </p>
          </div>
        </aside>
      </section>
    </main>
  );
}
