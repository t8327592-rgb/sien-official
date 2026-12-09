type CutupDuration = { name: string; seconds: number };

export function isCutupDuration(seconds: unknown): seconds is number {
  return typeof seconds === "number" && Number.isInteger(seconds) && seconds >= 1 && seconds <= 3600;
}

export function readCutupDurations(value: unknown): CutupDuration[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is CutupDuration => entry && typeof entry === "object" &&
    typeof entry.name === "string" && entry.name.includes("カットアップ") && isCutupDuration(entry.seconds));
}
