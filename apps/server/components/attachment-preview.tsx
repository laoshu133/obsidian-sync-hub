"use client";

import { useEffect, useState } from "react";

export function AttachmentPreview({ url, path }: { url: string; path: string }) {
  const [actualSize, setActualSize] = useState(false);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => { setActualSize(false); setSize(null); setError(false); }, [url]);
  if (/\.(mp4|webm|mov|m4v|ogv)$/i.test(path)) return <div className="grid flex-1 place-items-center p-6"><video className="max-h-full max-w-full" src={url} controls playsInline /></div>;
  if (/\.(mp3|wav|ogg|m4a|flac|aac)$/i.test(path)) return <div className="grid flex-1 place-items-center p-6"><audio className="w-full max-w-xl" src={url} controls /></div>;
  if (/\.pdf$/i.test(path)) return <iframe className="h-full min-h-0 flex-1 border-0 bg-white" src={url} title={path} />;
  if (error) return <p className="p-6 text-sm text-muted-foreground">Could not load this attachment.</p>;
  return <div className={`flex min-h-0 flex-1 flex-col items-center justify-center gap-3 overflow-auto p-6 ${actualSize ? "items-start" : ""}`}>
    <img className={actualSize ? "max-w-none" : "max-h-full max-w-full object-contain"} src={url} alt={path} onClick={() => setActualSize(!actualSize)} onLoad={(event) => setSize({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })} onError={() => setError(true)} />
    {size && <span className="text-xs text-muted-foreground">{size.width} × {size.height} px · {actualSize ? "Fit to window" : "Actual size"}</span>}
  </div>;
}
