import type { ReactNode } from "react";
import { blogDiagrams, type BlogDiagramData, type BlogDiagramPreset } from "@/lib/blog-diagrams";
import styles from "./blog-diagram.module.css";

// Draw a repeatable silhouette for an illustrative clip, without embedding text or audio.
function waveform(seed: number, span: number) {
  const samples = Math.max(40, Math.round(320 * span));
  const upper: string[] = [];
  const lower: string[] = [];
  let noise = seed + 1;
  for (let i = 0; i <= samples; i++) {
    noise = (noise * 1664525 + 1013904223) >>> 0;
    const progress = i / samples;
    const edge = Math.min(1, progress * 18, (1 - progress) * 15);
    const phrase = Math.abs(Math.sin(progress * (6 + samples / 12) + seed));
    const amplitude = 0.17 + 0.83 * phrase ** 1.4;
    const peak = edge * amplitude * (0.18 + 0.82 * (noise / 4294967296));
    const x = (100 * progress).toFixed(2);
    upper.push(`${x},${(12 - peak * 11).toFixed(1)}`);
    lower.push(`${x},${(12 + peak * 9).toFixed(1)}`);
  }
  return `M${upper.join(" L")} L${lower.reverse().join(" L")} Z`;
}

function Timeline({ diagram }: { diagram: Extract<BlogDiagramData, { kind: "tracks" }> }) {
  return (
    <div className={styles.timeline}>
      {diagram.sessions.map((session, groupIndex) => (
        <div className={styles.session} key={session.title}>
          <p className={styles.subtitle}>{session.title}</p>
          {session.tracks.map((track, trackIndex) => (
            <div key={track.label} className={styles.track}>
              <span className={styles.trackName}>{track.label}</span>
              <div className={styles.lane} aria-hidden="true">
                {track.clips.map(([start, end, tone, seed], index) => (
                  <div className={styles.clip} data-tone={tone ?? track.tone ?? "neutral"} key={start}
                    style={{ insetInlineStart: `${start * 100}%`, width: `${(end - start) * 100}%` }}>
                    <svg viewBox="0 0 100 24" preserveAspectRatio="none" focusable="false">
                      <path d={waveform(seed ?? groupIndex * 23 + trackIndex * 7 + index * 3, end - start)} />
                    </svg>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ))}
      {diagram.timeAxis && <p className={styles.axis} aria-hidden="true">時間 <span /></p>}
    </div>
  );
}

function Steps({ diagram }: { diagram: Extract<BlogDiagramData, { kind: "list" | "flow" }> }) {
  const List = diagram.kind === "flow" ? "ol" : "ul";
  return (
    <List role="list" className={styles.steps}>
      {diagram.steps.map(({ label, detail }, index) => (
        <li key={label}>
          {diagram.kind === "flow" && <span className={styles.stepNumber} aria-hidden="true">{index + 1}</span>}
          <span className={styles.stepText}>
            <strong>{label}</strong>
            <span>{detail}</span>
          </span>
        </li>
      ))}
    </List>
  );
}

export function BlogDiagram({ preset, description, children, id }: {
  preset: BlogDiagramPreset; description?: string; children?: ReactNode; id?: string;
}) {
  const diagram = blogDiagrams[preset];
  return (
    <figure id={id} className={styles.figure} aria-label={diagram.title} data-blog-diagram={preset}>
      <div className={styles.card}>
        <p className={styles.title}>{diagram.title}</p>
        {description && <span className="sr-only">{description}</span>}
        {diagram.kind === "tracks" ? <Timeline diagram={diagram} /> : <Steps diagram={diagram} />}
      </div>
      {children}
    </figure>
  );
}
