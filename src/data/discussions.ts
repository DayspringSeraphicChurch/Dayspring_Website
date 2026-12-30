// Sermon discussion guides (Elevation "sermon-discussions" style), for clusters,
// small groups and personal study. Key = YouTube video ID of the sermon.
// Every field except `summary` is optional; empty sections are simply not shown.
export interface Discussion {
  /** true = a sample/placeholder guide awaiting the pastor's notes: shows a banner, hidden from search engines. */
  draft?: boolean;
  summary: string[];
  /** scripture: the one passage the preacher used for that point; '' = looked for, none used. */
  highlights?: { point: string; detail?: string; scripture?: string }[];
  quotes?: string[];
  scriptures?: string[];
  starter?: string;
  highlightQuestions?: string[];
  additionalQuestions?: string[];
  prayerPrompt?: string;
  prayer?: string;
  additional?: { label: string; href: string }[];
}

import { sermonMeta } from './remote';

// Guides written by hand, keyed by video id. Real notes only: anything here is public.
const local: Record<string, Discussion> = {};

// Guides published from the admin tool win over the ones written in this file.
export const discussions: Record<string, Discussion> = {
  ...local,
  ...Object.fromEntries(Object.values(sermonMeta).filter((m) => m.discussion?.summary?.length).map((m) => [m.video_id, m.discussion!])),
};
