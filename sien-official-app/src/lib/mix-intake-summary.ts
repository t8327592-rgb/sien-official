const MIX_VOCALISTS = {
  SOLO: "1人", COLLAB: "2人", GROUP: "3人以上", UNKNOWN: "未定", VARIES: "曲によって異なる",
} as const;
const MIX_EDITING = {
  YES: "あり", UNKNOWN: "わからない",
} as const;
type MixRequest = { mixVocalists: string; mixEditing: string };

export function mixRequestSummary(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return "";
  const { mixVocalists, mixEditing } = value as Partial<MixRequest>;
  const count = mixVocalists && Object.hasOwn(MIX_VOCALISTS, mixVocalists) ? MIX_VOCALISTS[mixVocalists as keyof typeof MIX_VOCALISTS] : "";
  const editing = mixEditing && Object.hasOwn(MIX_EDITING, mixEditing) ? MIX_EDITING[mixEditing as keyof typeof MIX_EDITING] : "";
  return [count && `歌唱人数 ${count}`, editing && `個別の調整 ${editing}`].filter(Boolean).join("／");
}
