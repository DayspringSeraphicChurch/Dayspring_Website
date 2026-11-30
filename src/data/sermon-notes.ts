// Extra details per YouTube video that YouTube itself doesn't hold.
// Key = YouTube video ID. Everything is optional.
export interface SermonNote {
  speaker?: string;
  /** Short summary shown under the video (2–4 sentences). */
  summary?: string;
  /** Override the title parsed from YouTube. */
  title?: string;
  /** Hide this video from the sermon library (e.g. a broken or duplicate stream). */
  hide?: boolean;
}

export const sermonNotes: Record<string, SermonNote> = {
  // Example:
  // r38fQY3laA8: { speaker: 'Pastor Sam Makanju', summary: '...' },
};
