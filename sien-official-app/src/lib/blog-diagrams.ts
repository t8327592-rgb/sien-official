type Tone = "lead" | "double" | "harmony" | "neutral";
type Clip = readonly [start: number, end: number, tone?: Tone, waveformSeed?: number];
type Track = { label: string; tone?: Tone; clips: readonly Clip[] };
type Session = { title: string; tracks: readonly Track[] };

export type BlogDiagramData =
  | { kind: "tracks"; title: string; sessions: readonly Session[]; timeAxis?: boolean }
  | { kind: "list" | "flow"; title: string; steps: readonly { label: string; detail: string }[] };

// Positions are proportions of a shared timeline, not durations or pricing thresholds.
export const blogDiagrams = {
  "split-tracks": {
    kind: "tracks", title: "分割録音と別トラックの違い", timeAxis: true,
    sessions: [
      { title: "同じメインを分けて録音", tracks: [
        { label: "メイン", tone: "lead", clips: [[.01, .22], [.25, .44], [.48, .64], [.68, .98]] },
      ] },
      { title: "ダブル・ハモリを別録り", tracks: [
        { label: "メイン", tone: "lead", clips: [[.01, .65], [.69, .98]] },
        { label: "ダブル", tone: "double", clips: [[.10, .35], [.58, .97]] },
        { label: "ハモリ", tone: "harmony", clips: [[.36, .54], [.70, .92]] },
      ] },
    ],
  },
  "vocal-overlap": {
    kind: "tracks", title: "どこで、どれだけ重なる？", timeAxis: true,
    sessions: [
      { title: "サビの一部だけ重なる", tracks: [
        { label: "メイン", tone: "lead", clips: [[.02, .97]] },
        { label: "ダブル", tone: "double", clips: [[.46, .56]] },
      ] },
      { title: "曲中のあちこちで重なる", tracks: [
        { label: "メイン", tone: "lead", clips: [[.02, .97]] },
        { label: "ダブル", tone: "double", clips: [[.13, .31], [.47, .65], [.74, .94]] },
      ] },
    ],
  },
  "take-comping": {
    kind: "tracks", title: "コンピングって何？",
    sessions: [
      { title: "オレンジと青の箇所を使う", tracks: [
        { label: "テイク1", clips: [[.03, .33, "lead", 12], [.36, .61], [.65, .97, "lead", 32]] },
        { label: "テイク2", clips: [[.03, .33], [.36, .61, "double", 23], [.65, .97]] },
      ] },
      { title: "選んだ箇所を1本につなぐ", tracks: [
        { label: "編集後", clips: [[.03, .33, "lead", 12], [.33, .58, "double", 23], [.58, .90, "lead", 32]] },
      ] },
    ],
  },
  "mix-reference": {
    kind: "list", title: "参考曲の伝え方",
    steps: [
      { label: "曲名・URL", detail: "参考にしている曲" },
      { label: "好きな箇所", detail: "サビやタイムスタンプ" },
      { label: "近づけたい音", detail: "広がり・声の質感など" },
    ],
  },
  "mix-estimate": {
    kind: "flow", title: "MIXの見積もりの流れ",
    steps: [
      { label: "音源を聴く", detail: "必要な作業を確認" },
      { label: "見積もりを案内", detail: "作業内容と料金" },
      { label: "内容を確認", detail: "合意してから着手" },
    ],
  },
} as const satisfies Record<string, BlogDiagramData>;

export type BlogDiagramPreset = keyof typeof blogDiagrams;

export function isBlogDiagramPreset(value: unknown): value is BlogDiagramPreset {
  return typeof value === "string" && Object.hasOwn(blogDiagrams, value);
}
