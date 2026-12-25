"use client";
import React, { useEffect, useState } from "react";
import { removeImageBackground } from "@/utils/removeImageBg";

interface Props {
  src: string;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
  removeBg?: boolean;
  onError?: React.ReactEventHandler<HTMLImageElement>;
}

export default function PlayerPhoto({
  src,
  alt,
  className,
  style,
  removeBg = true,
  onError,
}: Props) {
  const [displaySrc, setDisplaySrc] = useState<string>(src);

  useEffect(() => {
    setDisplaySrc(src);
    if (!removeBg || !src || src.startsWith("data:image/svg+xml")) return;

    let cancelled = false;
    removeImageBackground(src).then((processed) => {
      if (!cancelled && processed) {
        setDisplaySrc(processed);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [src, removeBg]);

  return (
    <img
      src={displaySrc}
      alt={alt}
      className={className}
      style={style}
      onError={onError}
    />
  );
}
