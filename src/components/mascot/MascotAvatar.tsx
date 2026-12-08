import type { MascotCharacterId } from "@/types/finance";
import { MASCOT_META, type MascotMood } from "./mascotEngine";

interface MascotAvatarProps {
  character: MascotCharacterId;
  mood: MascotMood;
  size?: number;
  className?: string;
}

export function MascotAvatar({
  character,
  mood,
  size = 68,
  className = "",
}: MascotAvatarProps) {
  const moodAnimClass =
    mood === "happy" || mood === "investor"
      ? "mascot-mood-happy"
      : mood === "angry"
        ? "mascot-mood-angry"
        : mood === "worried"
          ? "mascot-mood-worried"
          : "mascot-mood-calm";

  const pose =
    mood === "angry"
      ? "angry"
      : mood === "happy" || mood === "investor"
        ? "happy"
        : "calm";

  const meta = MASCOT_META[character];
  const src = `/mascots/${character}-${pose}.png`;

  return (
    <img
      src={src}
      alt={`${meta.name} — ${meta.role}`}
      width={size}
      height={size}
      draggable={false}
      style={{ width: size, height: size }}
      className={`${moodAnimClass} shrink-0 select-none object-contain ${className}`}
    />
  );
}
