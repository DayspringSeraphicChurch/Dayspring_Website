// Learning pathway: Foundational Class → Discipleship Class → Dayspring School of Ministry.
// Leave a fact's value empty to hide it on the page.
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
  /** The lessons / courses, in order, with a line on what each covers. */
  modules?: { title: string; text: string; tag?: string }[];
  modulesTitle?: string;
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
      { label: 'Duration', value: '12 weeks' },
      { label: 'When', value: 'Sundays, 7:45 – 9 AM' },
      { label: 'Cost', value: 'Free' },
    ],
    modulesTitle: 'The 10 lessons',
    modules: [
      { title: 'Knowing God and the necessity of salvation', text: 'What it really means to know God — not just facts about Him — why sin separates us from Him, why religion can’t save, and how Jesus restores the relationship.' },
      { title: 'Now that you are saved', text: 'What changed the day you believed: a new creation, a child of God, forgiven. Five assurances for new believers, and your next steps — the Word, prayer, baptism, the Holy Spirit and telling others.' },
      { title: 'In-Christ realities (1)', text: 'Your identity and your rights as a new creation: an heir of God, free from bondage, with authority in Christ — and the gifts of the Spirit.' },
      { title: 'In-Christ realities (2)', text: 'Your responsibilities as a believer, the assurance of salvation, and the ministry of the Holy Spirit — including how to receive the baptism of the Holy Spirit.' },
      { title: 'Spiritual growth', text: 'New birth happens in a moment; growth is a process. What helps you grow, how to keep a daily quiet time, building a prayer life, and the signs that you are growing.' },
      { title: 'Church culture (1)', text: 'How to choose a local church, what the church is and what it is for, and how authority works in the local assembly.' },
      { title: 'Church culture (2)', text: 'What Dayspring holds dear; honour, loyalty and unity in the church — and the danger of disloyalty; giving and receiving in the body of Christ.' },
      { title: 'Church culture (3)', text: 'Dayspring’s family values and the doctrine and practices of the C&S church that we keep — for those becoming members.', tag: 'Members' },
      { title: 'And He gave pastors', text: 'Who a pastor is, the role God gave pastors in the church, and how believers should relate with their pastors.' },
      { title: 'Spiritual stewardship', text: 'Serving God in and through the local church: finding your place, using your gifts and being faithful with what God has entrusted to you.' },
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
      { label: 'Duration', value: '' }, // to be announced
      { label: 'When', value: 'Details coming soon' },
      { label: 'Cost', value: 'Free' },
    ],
  },
  {
    slug: 'school-of-ministry',
    step: 3,
    title: 'Dayspring School of Ministry',
    short: 'Equipping workers and leaders for the work of ministry.',
    forWho: 'Workers, leaders and those sensing a call to serve.',
    intro: 'The Dayspring School of Ministry (our Bible and Ministry Training School) trains believers for service, in line with our mission to inspire, equip and impact believers for the fulfilment of the Great Commission. Pastor Sam Makanju is the lead instructor.',
    outcomes: [
      'A deeper grounding in Scripture and sound doctrine',
      'Ministry in the power of the Spirit',
      'Leadership, character and service in the local church',
      'Practical ministry and evangelism',
    ],
    facts: [
      { label: 'Who it’s for', value: 'Workers and emerging leaders' },
      { label: 'Starts', value: 'Friday 8 January 2027' },
      { label: 'When', value: 'Fridays 5 – 7 PM & Saturdays 10 AM – 12 noon' },
      { label: 'Cost', value: 'Free — admission by application' },
    ],
    modulesTitle: 'The 10 courses',
    modules: [
      { title: 'Old Testament & New Testament Survey', text: 'The whole story of the Bible, book by book — its history, themes and message, and how the Old and New Testaments fit together in Christ.' },
      { title: 'Systematic Theology', text: 'What the whole Bible teaches on the great doctrines: God, Christ, the Holy Spirit, man, sin, salvation, the Church and the last things.', tag: 'DSM 102' },
      { title: 'Hermeneutics & Homiletics', text: 'How to interpret Scripture rightly, and how to prepare and preach sermons that are faithful, clear and life-changing.' },
      { title: 'Pastoral Ministry, Christian Leadership & Church Administration', text: 'Shepherding people, leading with character and vision, and running the work of the church in order and excellence.' },
      { title: 'Church History', text: 'How the Church has grown from Pentecost to today — its movements, revivals and lessons — including the story of the C&S.' },
      { title: 'Evangelism & Mission', text: 'Sharing the gospel with confidence, winning souls and taking part in God’s mission to the nations.' },
      { title: 'Apologetics', text: 'Giving a clear, gracious answer for the hope within you, and responding to common questions and objections to the faith.' },
      { title: 'Spiritual Formation & Discipleship', text: 'Growing in Christ-likeness through spiritual disciplines, and making disciples who make disciples.' },
      { title: 'Understanding Callings, Assignments & Ministry Ethics', text: 'Discovering your calling and assignment, and serving with integrity, accountability and godly conduct.' },
      { title: 'Understanding the Anointing', text: 'The work of the Holy Spirit in a minister’s life: what the anointing is, how it grows, and how to steward it faithfully.' },
    ],
  },
];
/** The courses as written here, before any changes saved in Admin → Page content. */
export const courseDefaults: Course[] = JSON.parse(JSON.stringify(courses));


/**
 * Dayspring School of Ministry — details for its own pages (/learn/school-of-ministry/).
 * Anything left empty is simply not shown. Course codes follow the class list (Systematic Theology = DSM 102).
 */
export const som = {
  name: 'Dayspring School of Ministry',
  alsoKnownAs: 'Bible and Ministry Training School',
  admissionsOpen: true,
  session: 'January 2027 intake',
  duration: '', // e.g. '6 months'
  study: {
    physical: { title: 'In person', where: 'Laibuga House, Ilesha Garage, Akure', when: 'Fridays 5 – 7 PM & Saturdays 10 AM – 12 noon', fee: 'Free' }, // when: e.g. 'Saturdays, 9AM – 12PM'; fee: e.g. 'Free'
    online: { title: 'Online', where: 'In the Dayspring student portal', when: 'At your own pace', fee: 'Free' },
  },
  // Tuition is free; admission is by application against these requirements.
  requirements: [
    'Be born again, with a clear testimony of salvation',
    'Be an active member or worker in Dayspring (or a recognised local church)',
    'Have completed the Dayspring Foundational Class, or its equivalent',
    'Have a recommendation from your pastor or head of unit',
    'Pass a short entrance interview with the faculty',
    'Commit to attending at least 80% of classes and completing all assignments and exams',
  ] as string[],
  codes: ['DSM 101', 'DSM 102', 'DSM 103', 'DSM 104', 'DSM 105', 'DSM 106', 'DSM 107', 'DSM 108', 'DSM 109', 'DSM 110'],
  faculty: [
    { name: 'Pastor Sam Makanju', role: 'Lead Instructor', photo: 'sam' as 'sam' | 'tife', bio: 'Founder and Lead Pastor of Dayspring Seraphic Church and convener of Camp Nehemiah — devoted to sound Bible teaching and to training believers for the work of ministry.' },
    { name: 'Pastor ’Tife Makanju', role: 'Instructor', photo: 'tife' as 'sam' | 'tife', bio: 'Associate Pastor of Dayspring Seraphic Church — teaching and nurturing believers to grow and serve faithfully in the work of ministry.' },
  ],
  /** Class meetings. First class: the first Friday after New Year's Day (change if the start date differs). */
  startDate: '2027-01-08',
  classes: [
    { day: 5, label: 'Friday', start: '17:00', mins: 120, time: '5 – 7 PM' },
    { day: 6, label: 'Saturday', start: '10:00', mins: 120, time: '10 AM – 12 noon' },
  ],
  whatsapp: 'Hello Dayspring, I would like to know about the next intake of the School of Ministry.',
};
/** The School of Ministry as written here, before changes saved in Admin → Page content. */
export const somDefaults: typeof som = JSON.parse(JSON.stringify(som));

