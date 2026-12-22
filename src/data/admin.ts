// The parts of the admin area, and who can be given each one.
// Owners ("Full access") see everything; everyone else sees only the sections ticked for them.

export type SectionId = 'live' | 'sermons' | 'pastors_desk' | 'devotionals' | 'testimonies' | 'learn_fc' | 'learn_dc' | 'learn_som' | 'treasury' | 'attendance' | 'followup' | 'learning' | 'finance' | 'approve' | 'requests' | 'vision' | 'announcements' | 'settings' | 'content' | 'forms' | 'events';

export const sections: { id: SectionId; title: string; unit: string; text: string }[] = [
  { id: 'live', title: 'Live & prayer', unit: 'Media', text: 'Live chat and alerts, weekly prayer points, NMNM prayer excerpts.' },
  { id: 'sermons', title: 'Sermons & audio', unit: 'Media', text: 'Audio library and sermon discussion guides.' },
  { id: 'pastors_desk', title: 'Pastor’s Desk', unit: 'Media', text: 'Write and publish letters.' },
  { id: 'devotionals', title: 'Daily Devotional', unit: 'Media', text: 'Schedule daily devotionals and moderate readers’ responses.' },
  { id: 'testimonies', title: 'Testimonies', unit: 'Media', text: 'Review and publish testimonies.' },
  { id: 'announcements', title: 'Announcements', unit: 'Media', text: 'Paste the weekly announcements; the AI sorts them into sections for the Announcements page.' },
  { id: 'learn_fc', title: 'Foundational Class', unit: 'Education', text: 'Applications, students, lessons, quizzes and assignments for this class only.' },
  { id: 'learn_dc', title: 'Discipleship Class', unit: 'Education', text: 'Applications, students, lessons, quizzes and assignments for this class only.' },
  { id: 'learn_som', title: 'School of Ministry', unit: 'Education', text: 'Applications, students, courses, quizzes and assignments for the school only.' },
  { id: 'treasury', title: 'Treasury (service income)', unit: 'Treasury', text: 'Record tithes, offerings and thanksgiving at each service; giving reports.' },
  { id: 'finance', title: 'Finance office', unit: 'Treasury', text: 'All church money: bank accounts, spending, paying approved requests, budgets, payroll, statements.' },
  { id: 'approve', title: 'Approve spending', unit: 'Pastorate', text: 'For the Pastor: approve or decline department requests; see finance overview and statements.' },
  { id: 'requests', title: 'Ask for money', unit: 'Everyone', text: 'Ask for money for a department and account for it with receipts. Everyone on the team has this.' },
  { id: 'attendance', title: 'Attendance', unit: 'Protocol', text: 'Record how many came to each service; attendance reports.' },
  { id: 'followup', title: 'Follow-up', unit: 'Follow-up / Welfare', text: 'First timers and new converts: calls, visits and progress.' },
  { id: 'vision', title: 'Vision 2030', unit: 'Pastorate', text: 'Update progress on the seven Vision 2030 goals and post milestones on the public page.' },
  { id: 'events', title: 'Special events', unit: 'Media', text: 'Add, edit or hide special events: dates, flyer, theme, speakers, programme, registration and giving.' },
  { id: 'forms', title: 'All forms (oversight)', unit: 'Full access', text: 'See and manage EVERY form and its answers. Not needed to make forms: everyone on the team can build their own forms and see only theirs and ones shared with them.' },
  { id: 'content', title: 'Page content', unit: 'Media', text: 'Edit the words, lists, photos and sections on the website’s pages (homepage, What to Expect, Mission & Vision, footer…). Changes show within a minute.' },
  { id: 'settings', title: 'Site settings', unit: 'Media', text: 'Church details, service times, branches and map pins, the New-here bar, giving accounts, search & sharing (SEO) and location. Changes show within a minute.' },
];

/** Telegram alerts a team member can choose to get (as well as the money-request alerts that follow
 * their sections). Saved per person in Team & access; needs their Telegram ID. */
export const alertKinds = [
  { id: 'firsttimer', title: 'First timers', text: 'Each new first-timer card (Google Form), with their phone.' },
  { id: 'visit', title: 'Planned visits', text: 'Someone booked a visit on the website.' },
  { id: 'salvation', title: 'Salvation responses & souls won', text: 'Gave their life to Christ on the website, and Vision 2030 evangelism reports.' },
  { id: 'prayer', title: 'Prayer requests', text: 'New prayer requests from the website.' },
  { id: 'testimony', title: 'Testimonies', text: 'New testimonies waiting to be read.' },
  { id: 'class', title: 'Class registrations', text: 'Sign-ups for Foundational, Discipleship and School of Ministry.' },
  { id: 'book', title: 'Book orders', text: 'Orders for Power For Exploit.' },
  { id: 'forms', title: 'All form responses', text: 'Answers to EVERY form (when the form has alerts on). People always get alerts for their own forms and ones shared with them, without this.' },
  { id: 'audio', title: 'New audio & live replays', text: 'A new message or live replay is on the website, with a button to announce it on the church channel; and the 45-day replay reminders.' },
  { id: 'security', title: 'Security', text: 'Sign-ins from a new device, accounts locked after wrong passwords.' },
] as const;
export type AlertKind = (typeof alertKinds)[number]['id'];

/** Ready-made sets for common units, so adding a person is one tap. Each one ticks its admin sections
 * AND the Telegram alerts that go with that work (money-request alerts follow the sections anyway).
 * Several can be picked together: the person gets everything the picked roles have. */
export const presets: { name: string; sections: SectionId[]; alerts?: AlertKind[] }[] = [
  // Runs the admin side without Full access: everything except the finance office, approving spending
  // and Team & access (that page is Full access only).
  { name: 'Admin', sections: sections.map((x) => x.id).filter((id) => id !== 'finance' && id !== 'approve'), alerts: alertKinds.map((a) => a.id) },
  { name: 'Pastor’s Office', sections: ['attendance', 'pastors_desk', 'devotionals', 'followup', 'requests'], alerts: ['firsttimer', 'visit', 'salvation', 'prayer', 'testimony', 'class', 'book', 'forms'] },
  { name: 'Media', sections: ['live', 'sermons', 'pastors_desk', 'content', 'events'], alerts: ['prayer', 'audio'] },
  { name: 'Treasury', sections: ['treasury'], alerts: [] },
  { name: 'Finance office', sections: ['finance'], alerts: [] },
  { name: 'Pastor', sections: ['approve', 'vision', 'announcements'], alerts: ['salvation', 'prayer', 'testimony'] },
  { name: 'Department head', sections: ['requests'], alerts: [] },
  { name: 'Protocol', sections: ['attendance'], alerts: ['firsttimer'] },
  { name: 'Follow-up', sections: ['followup'], alerts: ['firsttimer', 'visit', 'salvation'] },
  { name: 'Protocol + Follow-up', sections: ['attendance', 'followup'], alerts: ['firsttimer', 'visit', 'salvation'] },
  { name: 'Foundational Class', sections: ['learn_fc'], alerts: ['class'] },
  { name: 'Discipleship Class', sections: ['learn_dc'], alerts: ['class'] },
  { name: 'School of Ministry', sections: ['learn_som'], alerts: ['class'] },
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

/** E-learning: which access section looks after each class. */
export const classSection: Record<string, SectionId> = { 'foundational-class': 'learn_fc', 'discipleship-class': 'learn_dc', 'school-of-ministry': 'learn_som' };
export const LEARN_SECTIONS: SectionId[] = ['learn_fc', 'learn_dc', 'learn_som'];

/** The church's units (Team & access suggestions; Finance uses the same names). */
export const churchUnits = [
  'Pastorate', 'Church office', 'Treasury', 'Finance office',
  'Sanitation', 'Decoration', 'Technical and Logistics', 'Media and Publicity', 'Creative Arts and Content Creation', 'Choir', 'Prayer',
  'Evangelism and Bible Study', 'Follow-up and Discipleship', 'Secretariat / Admin', 'Diaspora', 'Welfare and Pastoral', 'Children',
  'Elderly Care', 'Protocol', 'Oke-Aro Branch', 'Education / Classes',
];
