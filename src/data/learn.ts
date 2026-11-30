// Learning pathway: Foundational Class → Discipleship Class → Dayspring School of Ministry.
// Fill in the details marked TODO (duration, day/time, start date) as the church confirms them.
export interface Course {
  slug: string;
  step: number;
  title: string;
  short: string;
  forWho: string;
  intro: string;
  outcomes: string[];
  /** Shown as facts on the page; leave a value empty to hide it. */
  facts: { label: string; value: string }[];
}

export const courses: Course[] = [
  {
    slug: 'foundational-class',
    step: 1,
    title: 'Foundational Class',
    short: 'Start here: the basics of the Christian faith and life at Dayspring.',
    forWho: 'New believers, new members, and anyone who wants a firm foundation.',
    intro: 'The Foundational Class lays the groundwork for your walk with God. You learn what it means to be born again, what we believe as a church, and how to grow, serve and belong at Dayspring.',
    outcomes: [
      'Understand salvation and assurance in Christ',
      'Know what Dayspring believes and why',
      'Build daily habits of prayer and Bible study',
      'Find your place in the church family',
    ],
    facts: [
      { label: 'Who it’s for', value: 'New believers and new members' },
      { label: 'Duration', value: '' }, // TODO
      { label: 'When', value: '' }, // TODO
      { label: 'Cost', value: 'Free' },
    ],
  },
  {
    slug: 'discipleship-class',
    step: 2,
    title: 'Discipleship Class',
    short: 'Grow deeper in the Word, prayer and Christ-like character.',
    forWho: 'Members who have completed the Foundational Class.',
    intro: 'The Discipleship Class helps you go deeper: studying the Word for yourself, a strong prayer life, walking in the Spirit, and becoming a disciple who makes disciples.',
    outcomes: [
      'Study and apply the Bible for yourself',
      'Grow in prayer and in the life of the Spirit',
      'Develop Christ-like character',
      'Learn to share your faith and disciple others',
    ],
    facts: [
      { label: 'Who it’s for', value: 'Foundational Class graduates' },
      { label: 'Duration', value: '' }, // TODO
      { label: 'When', value: '' }, // TODO
      { label: 'Cost', value: 'Free' },
    ],
  },
  {
    slug: 'school-of-ministry',
    step: 3,
    title: 'Dayspring School of Ministry',
    short: 'Equipping workers and leaders for the work of ministry.',
    forWho: 'Workers, leaders and those sensing a call to serve.',
    intro: 'The Dayspring School of Ministry trains believers for service, in line with our mission to inspire, equip and impact believers for the fulfilment of the Great Commission.',
    outcomes: [
      'A deeper grounding in Scripture and sound doctrine',
      'Ministry in the power of the Spirit',
      'Leadership, character and service in the local church',
      'Practical ministry and evangelism',
    ],
    facts: [
      { label: 'Who it’s for', value: 'Workers and emerging leaders' },
      { label: 'Duration', value: '' }, // TODO
      { label: 'When', value: '' }, // TODO
      { label: 'Admission', value: '' }, // TODO
    ],
  },
];
