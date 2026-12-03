// The parts of the admin area, and who can be given each one.
// Owners ("Full access") see everything; everyone else sees only the sections ticked for them.

export type SectionId = 'live' | 'sermons' | 'pastors_desk' | 'testimonies' | 'learning' | 'treasury' | 'attendance' | 'followup';

export const sections: { id: SectionId; title: string; unit: string; text: string }[] = [
  { id: 'live', title: 'Live & prayer', unit: 'Media', text: 'Live chat and alerts, weekly prayer points, Travailing Prayer excerpts.' },
  { id: 'sermons', title: 'Sermons & audio', unit: 'Media', text: 'Audio library and sermon discussion guides.' },
  { id: 'pastors_desk', title: 'Pastor’s Desk', unit: 'Media', text: 'Write and publish letters.' },
  { id: 'testimonies', title: 'Testimonies', unit: 'Media', text: 'Review and publish testimonies.' },
  { id: 'learning', title: 'E-learning', unit: 'Education', text: 'Foundational Class and School of Ministry: students, lessons, quizzes.' },
  { id: 'treasury', title: 'Treasury', unit: 'Treasury', text: 'Record tithes, offerings and other income; giving reports.' },
  { id: 'attendance', title: 'Attendance', unit: 'Protocol', text: 'Record how many came to each service; attendance reports.' },
  { id: 'followup', title: 'Follow-up', unit: 'Follow-up / Welfare', text: 'First timers and new converts: calls, visits and progress.' },
];

/** Ready-made sets for common units, so adding a person is one tap. */
export const presets: { name: string; sections: SectionId[] }[] = [
  { name: 'Media', sections: ['live', 'sermons', 'pastors_desk', 'testimonies'] },
  { name: 'Treasury', sections: ['treasury'] },
  { name: 'Protocol', sections: ['attendance'] },
  { name: 'Follow-up', sections: ['followup'] },
  { name: 'Protocol + Follow-up', sections: ['attendance', 'followup'] },
  { name: 'Education', sections: ['learning'] },
];

export const branchOptions = [
  { id: 'laibuga', name: 'Laibuga House' },
  { id: 'oke-aro', name: 'Oke-Aro' },
] as const;
export type BranchId = (typeof branchOptions)[number]['id'];
export const branchName = (id: string) => branchOptions.find((b) => b.id === id)?.name ?? id;

export const serviceOptions = [
  { id: 'sunday', name: 'Victory Service (Sunday)', day: 0 },
  { id: 'tuesday', name: 'Prayer Meeting (Tuesday)', day: 2 },
  { id: 'thursday', name: 'Bible Study (Thursday)', day: 4 },
  { id: 'special', name: 'Special service / programme', day: -1 },
  { id: 'other', name: 'Other', day: -1 },
] as const;
export const serviceName = (id: string, extra = '') =>
  (id === 'special' || id === 'other') && extra ? extra : (serviceOptions.find((s) => s.id === id)?.name.replace(/ \(.*\)$/, '') ?? id);

export const givingCategories = [
  { id: 'tithe', name: 'Tithe' },
  { id: 'offering', name: 'Offering' },
  { id: 'thanksgiving', name: 'Thanksgiving' },
  { id: 'seed', name: 'Seed / Special seed' },
  { id: 'building', name: 'Building / Project' },
  { id: 'pledge', name: 'Pledge redemption' },
  { id: 'welfare', name: 'Welfare' },
  { id: 'special', name: 'Special offering' },
  { id: 'other', name: 'Other' },
] as const;
export const categoryName = (id: string) => givingCategories.find((c) => c.id === id)?.name ?? id;
