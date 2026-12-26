"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLang } from "@/lib/i18n";

const VIDEO_EXTENSIONS = /\.(mp4|webm|mov|avi)$/i;
const GIF_EXTENSION = /\.gif$/i;

export function isVideoUrl(url: string): boolean {
  return VIDEO_EXTENSIONS.test(url.split("?")[0]);
}

export function isGifUrl(url: string): boolean {
  return GIF_EXTENSION.test(url.split("?")[0]);
}

export function isMediaUrl(url: string): boolean {
  return isVideoUrl(url) || isGifUrl(url);
}

export interface NaturalSize {
  width: number;
  height: number;
}

interface MediaPreviewProps {
  src: string | null;
  alt: string;
  className?: string;
  videoClassName?: string;
  style?: React.CSSProperties;
  loop?: boolean;
  muted?: boolean;
  autoPlay?: boolean;
  playsInline?: boolean;
  preload?: "auto" | "metadata" | "none";
  loading?: "lazy" | "eager";
  onNaturalSize?: (size: NaturalSize) => void;
}

export function MediaPreview({
  src,
  alt,
  className,
  videoClassName,
  style,
  loop = true,
  muted = true,
  autoPlay = true,
  playsInline = true,
  preload = "metadata",
  loading = "lazy",
  onNaturalSize,
}: MediaPreviewProps): ReactNode {
  const { t } = useLang();
  const [failed, setFailed] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = video.current;
    if (!autoPlay || !el) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    const update = () => {
      if (visible && !reduced.matches) el.play().catch(() => {});
      else el.pause();
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    reduced.addEventListener("change", update);
    observer.observe(el);
    return () => {
      observer.disconnect();
      reduced.removeEventListener("change", update);
    };
  }, [autoPlay, src]);
  if (!src) return null;
  if (failed === src) return <span className="unavailable">{t("unavailable")}</span>;

  if (isVideoUrl(src)) {
    return (
      <video
        className={videoClassName ?? className}
        style={style}
        src={src}
        loop={loop}
        muted={muted}
        ref={video}
        onError={() => setFailed(src)}
        playsInline={playsInline}
        preload={preload}
        controls={false}
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          onNaturalSize?.({ width: v.videoWidth, height: v.videoHeight });
        }}
      />
    );
  }

  return (
    <img
      className={className}
      style={style}
      src={src}
      alt={alt}
      onError={() => setFailed(src)}
      loading={loading}
      onLoad={(e) => {
        const img = e.currentTarget;
        onNaturalSize?.({ width: img.naturalWidth, height: img.naturalHeight });
      }}
    />
  );
}
