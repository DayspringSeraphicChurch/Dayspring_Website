// Sermon discussion guides (Elevation "sermon-discussions" style), for home cells,
// small groups and personal study. Key = YouTube video ID of the sermon.
// Every field except `summary` is optional; empty sections are simply not shown.
export interface Discussion {
  /** true = a sample/placeholder guide awaiting the pastor's notes: shows a banner, hidden from search engines. */
  draft?: boolean;
  summary: string[];
  highlights?: { point: string; detail?: string }[];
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

const local: Record<string, Discussion> = {
  // SAMPLE ONLY — shows how a guide looks. Replace with the pastor's notes for this sermon.
  wx8LQXTrqbM: {
    draft: true,
    summary: [
      'God has not left His children to guess their way through life. Scripture promises that those who belong to Him are led by His Spirit, and that He speaks to His sheep.',
      'This guide walks through the ways God leads: through His Word, through the inward witness of the Spirit, through godly counsel and through peace, and the posture of heart that keeps us able to follow.',
    ],
    highlights: [
      { point: 'Being led is a mark of sonship.', detail: 'Romans 8:14 ties being led by the Spirit to being sons of God. Guidance is not for a special few; it is the normal life of every believer.' },
      { point: 'The Word is the first and final test.', detail: 'Any leading that contradicts Scripture is not from God. The more of the Word we carry, the clearer His voice becomes.' },
      { point: 'Trust comes before direction.', detail: 'Proverbs 3:5–6 puts trusting and acknowledging Him before the promise that He will direct our paths.' },
      { point: 'Peace is a guide.', detail: 'Colossians 3:15 asks us to let the peace of Christ rule, like an umpire, in our hearts.' },
    ],
    scriptures: ['Romans 8:14', 'John 10:27', 'Proverbs 3:5–6', 'Psalm 32:8', 'Isaiah 30:21', 'Colossians 3:15', 'Psalm 119:105'],
    starter: 'Think of a decision you made recently. How did you decide what to do?',
    highlightQuestions: [
      'Romans 8:14 links being led by the Spirit with being a child of God. How does that change the way you think about guidance?',
      'Why must every leading be tested against Scripture? Share a time when knowing the Word kept you from a wrong turn.',
      'What does it look like, practically, to acknowledge God "in all your ways" (Proverbs 3:6)?',
      'How can you tell the difference between God’s peace and simply feeling comfortable?',
    ],
    additionalQuestions: [
      'What habits make it easier for you to hear God? What makes it harder?',
      'Is there a decision in front of you right now that you want to bring to God this week?',
    ],
    prayerPrompt: 'Take a moment to bring any decision you are facing before God, and ask for a heart that is quick to follow.',
    prayer: 'Father, thank You that I am Your child and that You lead Your children. Open my ears to Your voice and my eyes to Your Word. Where I have leaned on my own understanding, I lay it down. Order my steps, let Your peace rule in my heart, and give me the grace to obey quickly. In Jesus’ name, Amen.',
  },
};

// Guides published from the admin tool win over the ones written in this file.
export const discussions: Record<string, Discussion> = {
  ...local,
  ...Object.fromEntries(Object.values(sermonMeta).filter((m) => m.discussion?.summary?.length).map((m) => [m.video_id, m.discussion!])),
};
