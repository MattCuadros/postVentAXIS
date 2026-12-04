"use client";

import { useMediaSrc } from "@/components/tickets/media-thumb";
import { cn } from "@/lib/cn";

export function initials(name: string): string {
  return name.split(" ").filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}

/** Foto de perfil redonda, o las iniciales si no hay foto (o mientras carga). */
export function UserAvatar({ name, avatarUrl, size = 40, className }: { name: string; avatarUrl?: string | null; size?: number; className?: string }) {
  const src = useMediaSrc(avatarUrl ?? "");
  const style = { width: size, height: size, fontSize: Math.round(size * 0.36) };
  if (avatarUrl && src) {
    // eslint-disable-next-line @next/next/no-img-element -- URL firmada temporal o data URL local
    return <img src={src} alt="" style={style} className={cn("shrink-0 rounded-full object-cover", className)} />;
  }
  return (
    <span aria-hidden style={style} className={cn("flex shrink-0 items-center justify-center rounded-full bg-accent-soft font-bold text-accent", className)}>
      {initials(name)}
    </span>
  );
}
