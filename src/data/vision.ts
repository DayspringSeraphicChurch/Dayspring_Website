// Vision 2030 — the goals God gave Dayspring, and the prayer manual "Praying the Vision into Reality"
// (Pastor Sam Makanju). Progress numbers live in the database (Admin → Vision 2030); targets live here.

export const vision = {
  deadline: '2030-12-31',
  verse: { text: 'Write the vision, and make it plain upon tables, that he may run that readeth it. For the vision is yet for an appointed time, but at the end it shall speak, and not lie.', ref: 'Habakkuk 2:2–3' },
  network: {
    name: 'Dayspring Global Intercessory Network',
    when: 'Every day, 9:00 – 9:30 PM (WAT)',
    start: '21:00',
    mins: 30,
    whatsapp: 'https://chat.whatsapp.com/CHJ1T0JpDl1Fmsle1cML8o',
    call: [
      'When God makes His vision known, He stirs the hearts of men and women to labour together until His purposes are established on earth. This is a call to everyone with a heart for prayer.',
      'Join the Dayspring Global Intercessory Network — a community of believers committed to standing in the place of prayer for Dayspring Seraphic Church, towards Vision 2030.',
      'You do not have to be a church member to be part of this assignment. If you have a burden to pray, a desire to see God’s will done, and a willingness to stand in the place of intercession, this call is for you.',
    ],
    welcome: 'Members are encouraged to keep a consistent personal prayer life and to engage regularly with the prayer focus shared in the group. Pray with us, and pray for us, as we seek God’s direction, grace, growth and impact in the years ahead.',
  },
  book: { title: 'Praying the Vision into Reality', subtitle: 'A Strategic Prayer Manual for Kingdom Advancement', author: 'Sam Makanju', pdf: '/vision-2030/praying-the-vision-into-reality.pdf' },
};

export type GoalKey = 'souls' | 'churched' | 'ministers' | 'aged' | 'students' | 'branches' | 'auditorium';

export interface Goal {
  key: GoalKey;
  target: number;
  /** The public page shows a goal's progress only once it reaches one of these (lowest first, ending with the target). */
  milestones: number[];
  /** "souls won into the kingdom of God" — reads after the number. */
  label: string;
  short: string;
  /** From the Vision 2030 banner. */
  line: string;
  color: string;
  ink: string;
  help: { text: string; href: string };
}

export const goals: Goal[] = [
  { key: 'souls', target: 10000, milestones: [100, 500, 1000, 2500, 5000, 7500, 10000], label: 'souls won', short: 'Souls won', line: 'Winning 10,000 souls into the kingdom of God.', color: '#f4f1ea', ink: '#141218', help: { text: 'Join an outreach', href: '/events/' } },
  { key: 'churched', target: 1000, milestones: [50, 100, 250, 500, 750, 1000], label: 'believers churched', short: 'Churched', line: 'Discipling and planting 1,000 believers in our local churches.', color: '#e0313b', ink: '#fff', help: { text: 'Foundational Class', href: '/learn/foundational-class/' } },
  { key: 'aged', target: 100, milestones: [10, 25, 50, 75, 100], label: 'aged cared for', short: 'Aged welfared', line: 'Providing welfare support for 100 aged and indigent individuals.', color: '#e2a54b', ink: '#141218', help: { text: 'Give to welfare', href: '/give/' } },
  { key: 'students', target: 100, milestones: [10, 25, 50, 75, 100], label: 'children schooled', short: 'Schooled', line: 'Providing quality education for 100 children.', color: '#2f9a55', ink: '#fff', help: { text: 'Sponsor a child', href: '/give/' } },
  { key: 'ministers', target: 100, milestones: [10, 25, 50, 75, 100], label: 'ministers raised', short: 'Ministers raised', line: 'Raising 100 gospel ministers.', color: '#b3263a', ink: '#fff', help: { text: 'School of Ministry', href: '/learn/school-of-ministry/' } },
  { key: 'branches', target: 10, milestones: [1, 3, 5, 10], label: 'branches planted', short: 'Branches', line: 'Planting 10 church branches within and outside Nigeria.', color: '#2a62c9', ink: '#fff', help: { text: 'Pray for new branches', href: '#prayer' } },
  { key: 'auditorium', target: 1, milestones: [1], label: 'auditorium built', short: 'Auditorium', line: 'Constructing one 1,000-capacity church auditorium in Akure City.', color: '#25213a', ink: '#fff', help: { text: 'Give to the building', href: '/give/' } },
];

/** The highest milestone a goal has reached, or 0 if it hasn't reached one yet. */
export const milestoneReached = (g: Goal, now: number) => g.milestones.filter((m) => now >= m).pop() ?? 0;

export interface PrayerFocus { key: 'general' | GoalKey; title: string; intro?: string; points: { text: string; refs: string }[] }

const close = [
  { text: 'We pray that everyone who labours for the fulfilment of this vision will be remembered for good by the Lord.', refs: 'Nehemiah 13:14, 22 & 31' },
  { text: 'We pray that God will do exceedingly above what we ask in this prayer, according to the power at work in Dayspring Seraphic Church.', refs: 'Ephesians 3:20–21' },
];

export const prayers: PrayerFocus[] = [
  {
    key: 'general',
    title: 'General prayer focus for Vision 2030',
    points: [
      { text: 'We give thanks for this vision given from heaven, to the end that this commission is preserved.', refs: 'Proverbs 29:18, Philippians 1:6, Deuteronomy 29:29' },
      { text: 'We pray that this vision is written and made plain on the hearts of men, that they may run with it.', refs: 'Habakkuk 2:2' },
      { text: 'We pray that our minds are illuminated and immersed in faith, to the end that we will not limit the fulfilment of this vision in our minds.', refs: 'Ephesians 1:18–19' },
      { text: 'We pray that this vision will speak, and will speak on time.', refs: 'Habakkuk 2:3' },
      { text: 'We pray that we will not be disobedient to this heavenly vision, and that we are engraced by the Lord to pursue its fulfilment.', refs: 'Acts 26:19' },
      { text: 'We pray that the hearts of men are knitted to this vision, and that God will give Dayspring more men committed to it, with willing hearts, ready to be sent.', refs: 'Matthew 9:37–38, Isaiah 6:8' },
      { text: 'We pray that the hearts of men are opened by the Lord to the gospel through us, and that the covering over their hearts is removed as the light of the gospel goes out from our lips.', refs: 'Acts 16:14, 2 Corinthians 4:4' },
      { text: 'We pray that everyone committed to this vision is strengthened by God’s Spirit and driven by God’s love.', refs: 'Ephesians 3:16–20' },
      { text: 'That utterance is given to every one of us as we preach the gospel to sinners.', refs: '1 Corinthians 1:5, Ephesians 6:19, Colossians 4:3' },
      { text: 'That the gifts of the Spirit are distributed as God’s witness to this vision as we minister, so that everyone who listens is convicted, saved and discipled.', refs: 'Hebrews 2:4, 1 Corinthians 12:7' },
      { text: 'We pray that the Lord orders our steps to those who need our ministry, and orders their steps to us.', refs: '1 Thessalonians 3:11, Acts 16:9–10' },
      { text: 'We pray that the Lord supernaturally directs our paths in everything, knowingly and unknowingly, to the end that this vision is fulfilled.', refs: 'Romans 8:28, Psalm 32:8, Psalm 25:4–5' },
      { text: 'We pray that the Lord supplies all the resources needed to accomplish the vision.', refs: 'Philippians 4:19, 2 Corinthians 9:8' },
      { text: 'We pray that the Lord gives our Lead Pastor timely divine strategy and wisdom to accomplish this vision.', refs: 'James 1:5, Isaiah 30:21, Ephesians 1:17–18' },
      { text: 'We pray against every satanic plot designed to counter and hinder this vision; we take authority and resist all his schemes, wiles and distractions.', refs: 'James 4:7, 1 Peter 5:8–9' },
      { text: 'We pray that every member of Dayspring is grounded in love and united in fulfilling this vision, with no division or offence among us.', refs: '1 Corinthians 1:10, Philippians 1:9–10' },
      { text: 'We pray that the Lord makes all things work together for the furtherance of His work and the fulfilment of this vision.', refs: 'Philippians 1:12, Romans 8:28' },
      { text: 'We pray that doors into territories are opened to our ministry, and that men are supernaturally endeared to us.', refs: 'Romans 15:31, Philippians 1:13' },
      { text: 'We ask the Lord to keep giving us assurance as we take steps towards fulfilling this vision.', refs: 'Acts 18:9' },
      { text: 'We pray that through this vision, Dayspring Seraphic Church experiences the increase of God.', refs: 'Acts 6:7, Colossians 2:19' },
      ...close,
    ],
  },
  {
    key: 'souls',
    title: '10,000 souls to be won',
    points: [
      { text: 'We pray for an influx of labourers for the harvest of souls across nations.', refs: 'Matthew 9:37, Luke 10:2' },
      { text: 'We pray that God gives every member of Dayspring a fresh burden for soul winning daily.', refs: 'Acts 17:16, 1 Thessalonians 3:1' },
      { text: 'We pray that the word of God has free course with everyone who listens to us.', refs: '2 Thessalonians 3:1' },
      { text: 'We pray that God bears witness to the gospel with signs, wonders, miracles and gifts of the Holy Ghost.', refs: 'Hebrews 2:4' },
      { text: 'We pray that the hearts of men are opened to our message.', refs: 'Acts 16:14' },
      { text: 'We pray that the Lord orders our steps to meet those ordained to salvation.', refs: 'Acts 8:29' },
      { text: 'We pray that through our message and ministry, men are added daily to the kingdom of God.', refs: 'Acts 2:41 & 47' },
      { text: 'We pray for supernatural utterance and boldness for every member of Dayspring Seraphic Church.', refs: 'Acts 4:31, Ephesians 6:19, Colossians 4:3' },
      ...close,
    ],
  },
  {
    key: 'churched',
    title: '1,000 souls to be churched',
    points: [
      { text: 'We pray that our ministry finds acceptance among men wherever we are located.', refs: 'Romans 15:31' },
      { text: 'We pray that the presence of God becomes tangible and draws all who come in contact with our materials — tracts, fliers, books — and our message.', refs: 'Acts 19:11–12' },
      { text: 'We pray that we obtain favour before men, and that the Lord adds to the church daily.', refs: 'Acts 2:47' },
      { text: 'We pray for men with hearts that will take initiative towards expansion.', refs: '2 Kings 6:1–2' },
      { text: 'We pray that those who come in contact with us are moved by the Spirit to continue with us in doctrine, fellowship and prayer.', refs: 'Acts 2:42' },
      { text: 'We pray against anything that could cause division and offence among us; that we will be sincere and without offence as we do ministry.', refs: 'Philippians 1:10' },
      { text: 'We pray that those who cause division will find no place among us, will be easily marked out, and will not creep into our system.', refs: 'Romans 16:17, Jude 1:4, 2 Corinthians 6:3' },
      { text: 'We pray against reproach, slander and evil speaking that could keep people from being planted in our churches.', refs: 'Romans 3:8, 1 Timothy 5:14' },
      { text: 'We pray for our leaders, that God gives them wisdom to lead the church to greater heights.', refs: 'James 1:5, 1 Kings 4:29' },
      { text: 'We pray that nothing and no one dies, physically or spiritually, in our midst.', refs: 'Psalm 118:17' },
      { text: 'We pray that the Lord keeps bringing men and women of marriageable age to meet one another in the church, that none will lack their mate.', refs: 'Isaiah 34:15–16' },
      { text: 'We pray that our children’s ministry keeps growing as our expectant mothers give birth safely.', refs: '1 Timothy 2:15' },
      { text: 'We pray that no one will be barren, spiritually or physically, in our midst.', refs: 'Exodus 23:26, 2 Peter 1:8' },
      ...close,
    ],
  },
  {
    key: 'ministers',
    title: '100 ministers to be raised',
    points: [
      { text: 'We pray for divine wisdom and understanding to set up a reputable Bible school.', refs: 'Proverbs 24:3–4' },
      { text: 'We pray for the gift of men to labour with us in setting up the Bible school.', refs: '1 Chronicles 12:22' },
      { text: 'We pray that the Lord supernaturally links people to us to learn from us.', refs: 'Acts 8:29, Acts 10:1–7' },
      { text: 'We pray that the Lord supernaturally links us to resourceful people who will commit to us favourably.', refs: 'Isaiah 60:10, Psalm 18:44, Isaiah 49:23' },
      { text: 'We pray that the birds of the air carry good news of our Bible and ministry training school to the nations of the earth.', refs: 'Ecclesiastes 10:20' },
      { text: 'We pray for the supply of the Spirit for the forging of men in this school of ministry.', refs: 'Philippians 1:19' },
      ...close,
    ],
  },
  {
    key: 'aged',
    title: '100 aged to be welfared',
    points: [
      { text: 'We pray that through us, men and women in their old age find Christ and live for Him with unfeigned faith.', refs: '2 Timothy 1:5' },
      { text: 'We pray that financial resources are available for this ministry to the aged.', refs: 'Philippians 4:19' },
      { text: 'We pray that the hearts of men are stirred to labour with us in this area.', refs: 'Exodus 35:21' },
      ...close,
    ],
  },
  {
    key: 'students',
    title: '100 students to be schooled',
    points: [
      { text: 'We pray for divine wisdom and understanding to set up a good school where Christian virtues are taught and seen.', refs: 'Proverbs 24:3–4' },
      { text: 'We pray for the supernatural supply of financial resources for the school.', refs: 'Philippians 4:19' },
      { text: 'We pray that the hearts of parents are stirred to enrol their children in this school.', refs: 'Proverbs 21:1' },
      { text: 'We pray that the spirit of excellence and godliness dwells in the hearts of all our students.', refs: 'Daniel 1:20, 5:12–14, 6:3' },
      ...close,
    ],
  },
  {
    key: 'branches',
    title: '10 branches to be planted',
    points: [
      { text: 'We pray that the Lord Himself stirs the hearts of men and makes them ready to plant and pastor branches of Dayspring Seraphic Church.', refs: 'Exodus 35:21–26, Haggai 1:14' },
      { text: 'We pray that the reproach associated with the C&S denomination is washed off from us by the power of God.', refs: 'Joshua 5:9' },
      { text: 'We pray that the covenant blessing of speedy spread on the C&S commission finds expression over Dayspring Seraphic Church.', refs: '' },
      { text: 'We pray for our Lead Pastor, that wisdom and largeness of heart to handle growth and spread are given to him.', refs: '1 Kings 4:29–31' },
      { text: 'We pray for all branch pastors, that a loyal heart is given them to be faithful to the vision and to God’s servant.', refs: 'Nehemiah 7:2' },
      { text: 'We pray for financial resources to be supernaturally supplied for planting these branches.', refs: 'Haggai 2:6–8' },
      { text: 'We pray that the anointing and favour that bring spread and the covering of territories are evident in Dayspring Seraphic Church.', refs: '' },
      ...close,
    ],
  },
  {
    key: 'auditorium',
    title: 'One 1,000-capacity auditorium to be built',
    intro: 'Haggai 1:7–8',
    points: [
      { text: 'We pray that the Lord brings us to our first Rehoboth — our land — supernaturally.', refs: 'Genesis 26:22, Psalm 24:1, Psalm 44:1–3' },
      { text: 'We pray that the favour of the Lord attracts help daily concerning this building.', refs: 'Nehemiah 2:5, Isaiah 60:10' },
      { text: 'We ask the Lord to supernaturally supply all the needs for the building.', refs: 'Exodus 35:21–35' },
      { text: 'We ask that no accident will take place on the building site or off it.', refs: '1 Kings 6:7' },
      { text: 'We pray against every satanic hindrance and accusation of the enemy to stop or prolong the building.', refs: 'Zechariah 3:1–2' },
      ...close,
    ],
  },
];

/** Tonight's focus rotates through the eight sections, one per day (Lagos date). */
export function focusFor(date: Date) {
  const lagos = new Date(date.getTime() + 60 * 60 * 1000);
  const day = Math.floor(lagos.getTime() / 86400000);
  return prayers[((day % prayers.length) + prayers.length) % prayers.length];
}
