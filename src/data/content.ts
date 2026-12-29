// CMS stage 2 — every editable page, its sections and fields, with the built-in text as defaults.
// Admin → Page content is drawn from this list, and pages read their text through pageContent()
// (src/lib/content.ts). To make another page editable: add it here, then read it in the page.
//
// Keys are "section.field". A field left empty in admin uses the default below.
// Images: the default is the photo built into the site; an uploaded photo replaces it.
// Plain data only (no imports from astro:assets) so the admin editor can use it in the browser.
import { intro as aboutIntro, vision, mission, streams, values, statementOfFaith, leaders, history } from './about';
import { vision as v2030, goals as v2030goals } from './vision';
import { courseDefaults, somDefaults } from './learn';
import { categories as testimonyCategories } from './testimonies';

export type ItemField = { key: string; label: string; type?: 'text' | 'textarea' | 'link' | 'image'; help?: string };
/** 'form' = pick a form made in Admin → Forms (its web address is stored). */
export type Field =
  | { key: string; label: string; type?: 'text' | 'textarea' | 'link' | 'image' | 'form' | 'toggle'; default?: string; help?: string }
  | { key: string; label: string; type: 'list'; item: ItemField[]; itemName: string; default: Record<string, string>[]; help?: string; max?: number };
export type Section = { id: string; title: string; hideable?: boolean; fields: Field[] };
export type CmsPage = { id: string; title: string; path: string; group: string; note?: string; orderable?: boolean; sections: Section[] };

/** The standard page heading block (title, line under it, header photo). */
const header = (title: string, intro: string): Section => ({ id: 'header', title: 'Page heading', fields: [
  { key: 'title', label: 'Title', default: title },
  { key: 'intro', label: 'Line under the title', type: 'textarea', default: intro },
  { key: 'photo', label: 'Header photo', type: 'image', help: 'A wide photo. Leave empty to keep the built-in one.' },
] });

/** An optional section that shows a form made in Admin → Forms on the page. */
const formSlot = (where = 'on this page'): Section => ({ id: 'form', title: 'A form on this page (optional)', hideable: true, fields: [
  { key: 'slug', label: `Form to show ${where}`, type: 'form', help: 'Pick a published form from Admin → Forms. Leave empty for none.' },
  { key: 'title', label: 'Heading above it (optional)', help: 'Leave empty to use the form’s own title.' },
] });

const tile = (title: string, text: string, href: string): Record<string, string> => ({ title, text, href, image: '' });

/** Saved section order, with sections added since then slotted in after the one they follow by default. */
export function sectionOrder(ids: string[], saved: string[] = []): string[] {
  const out = saved.filter((x) => ids.includes(x));
  if (!out.length) return [...ids];
  ids.forEach((id, i) => { if (!out.includes(id)) out.splice(i ? out.indexOf(ids[i - 1]) + 1 : 0, 0, id); });
  return out;
}

export const cmsPages: CmsPage[] = [
  {
    id: 'home', title: 'Homepage', path: '/', group: 'Main pages', orderable: true,
    note: 'Drag the sections to change their order on the homepage, or switch one off.',
    sections: [
      { id: 'quick', title: 'Shortcut icons (phones)', hideable: true, fields: [] },
      { id: 'hero', title: 'Welcome (top of the page)', fields: [
        { key: 'line', label: 'Welcome line', type: 'textarea', default: 'A Christ-centred Cherubim & Seraphim church in Akure, Ondo State.' },
        { key: 'photo', label: 'Background photo', type: 'image', help: 'A wide photo, at least 1600 px across. Faces near the top third show best.' },
      ] },
      { id: 'watch', title: 'Watch online', hideable: true, fields: [
        { key: 'eyebrow', label: 'Small heading', default: 'Watch online' },
        { key: 'title', label: 'Heading', default: 'Worship with us live' },
        { key: 'intro', label: 'Text', type: 'textarea', default: 'Every service streams live on our YouTube channel. Catch up on recent messages any time.', help: 'The next live service time is added after this automatically.' },
      ] },
      { id: 'discussion', title: 'This week’s discussion (newest sermon discussion)', hideable: true, fields: [
        { key: 'eyebrow', label: 'Small heading', default: 'This week’s discussion', help: 'Shows while the message is from the last 8 days; after that the card says “Latest sermon discussion”.' },
      ] },
      { id: 'vision', title: 'Vision 2030 band', hideable: true, fields: [
        { key: 'title', label: 'Heading', default: 'Seven goals. One praying church.' },
        { key: 'intro', label: 'Text', type: 'textarea', default: 'What God has told us to build by 2030 — and the nightly prayer that carries it.' },
      ] },
      { id: 'explore', title: 'Find your place (tiles)', hideable: true, fields: [
        { key: 'title', label: 'Heading', default: 'Find your place with us' },
        { key: 'tiles', label: 'Big photo tiles', type: 'list', itemName: 'tile', max: 8,
          help: 'Shown in rows of four (two on phones). Leave the photo empty to keep the built-in one.',
          item: [{ key: 'title', label: 'Title' }, { key: 'text', label: 'Line under it' }, { key: 'href', label: 'Goes to', type: 'link' }, { key: 'image', label: 'Photo', type: 'image' }],
          default: [
            tile('Sermons', 'Watch & listen to recent messages', '/sermons/'),
            tile('Visit us', 'Service times, places & what to expect', '/visit/'),
            tile('Events', 'Camp Nehemiah & what’s coming up', '/events/'),
            tile('Testimonies', 'Read and share what God has done', '/testimonies/'),
          ] },
        { key: 'small', label: 'Small tiles', type: 'list', itemName: 'tile', max: 8,
          help: 'Compact links under the photo tiles.',
          item: [{ key: 'title', label: 'Title' }, { key: 'text', label: 'Line under it' }, { key: 'href', label: 'Goes to', type: 'link' }, { key: 'image', label: 'Small picture (optional)', type: 'image' }],
          default: [
            tile('New life in Christ', 'Give your life to Jesus today', '/new-life/'),
            tile('Learn & grow', 'Foundational Class, Discipleship, School of Ministry', '/learn/'),
            tile('Give', 'Naira, foreign currencies or crypto', '/give/'),
            tile('Power For Exploit', 'The book by Pastor Sam Makanju', '/power-for-exploit/'),
          ] },
      ] },
      formSlot(),
    ],
  },
  {
    id: 'visit', title: 'What to Expect', path: '/visit/', group: 'Main pages',
    sections: [
      { id: 'header', title: 'Page heading', fields: [
        { key: 'title', label: 'Title', default: 'What to Expect' },
        { key: 'intro', label: 'Line under the title', default: 'We can’t wait to welcome you.' },
        { key: 'photo', label: 'Header photo', type: 'image' },
      ] },
      { id: 'expect', title: 'A service with us', fields: [
        { key: 'intro', label: 'Opening paragraph', type: 'textarea', default: 'Whether you’re new to Akure or looking for a church home, you’ll find a family here. Every Sunday we gather to worship God together. Here’s what a service with us looks like.' },
        { key: 'parts', label: 'Parts of the service', type: 'list', itemName: 'part', max: 12,
          item: [{ key: 'title', label: 'Title' }, { key: 'text', label: 'Text', type: 'textarea' }, { key: 'linkLabel', label: 'Link text (optional)' }, { key: 'href', label: 'Link goes to', type: 'link' }],
          default: [
            { title: 'Worship', text: 'Our services open with heartfelt praise and worship. Sing along, lift your hands, or simply take it all in — for us, worship is reverence for God in all we do.', linkLabel: '', href: '' },
            { title: 'Prayer', text: 'Prayer is at the heart of Dayspring: consistent, effective and fervent communication with God. We pray together for the church, our families and our nation, and for anyone in need.', linkLabel: '', href: '' },
            { title: 'The Word', text: 'God’s Word is taught with simplicity — explaining the faith to ground us in the truth and equipping every believer for the work of ministry. We hope you leave with something to live out all week.', linkLabel: '', href: '' },
            { title: 'Offering', text: 'Giving is a voluntary act of worship. If you’re our guest, please don’t feel any pressure to give. If you’d like to, you can give during the service or online.', linkLabel: 'Ways to give', href: '/give/' },
            { title: 'Fellowship', text: 'Don’t rush off after the service — we’d love to meet you, pray with you, and help you find your place in the Dayspring family.', linkLabel: '', href: '' },
            { title: 'Your children', text: 'Children are welcome. Our Children’s Church teaches them to know and love Jesus from an early age.', linkLabel: 'Children’s Church', href: '/ministries/children/' },
          ] },
        { key: 'photo', label: 'Side photo', type: 'image' },
      ] },
      { id: 'times', title: 'Service times heading', fields: [{ key: 'title', label: 'Heading', default: 'When & where we meet' }] },
      { id: 'contact', title: 'Questions?', fields: [
        { key: 'eyebrow', label: 'Small heading', default: 'Questions?' },
        { key: 'title', label: 'Heading', default: 'Talk to us before you come' },
      ] },
      formSlot(),
    ],
  },
  {
    id: 'mission', title: 'Mission & Vision', path: '/about/mission-vision/', group: 'About',
    sections: [
      { id: 'vision', title: 'Our vision', fields: [
        { key: 'statement', label: 'Vision statement', type: 'textarea', default: vision.statement },
        { key: 'scriptures', label: 'Scriptures (separate with “ and ”)', default: vision.scriptures.join(' and ') },
      ] },
      { id: 'mission', title: 'Our mission', fields: [{ key: 'statement', label: 'Mission statement', type: 'textarea', default: mission.statement }] },
      { id: 'streams', title: 'The 7 streams', fields: [
        { key: 'title', label: 'Heading', default: 'The 7 streams of our vision' },
        { key: 'intro', label: 'Text', type: 'textarea', default: 'Seven fundamental streams guide our church’s mission and purpose. Each represents a vital part of our faith and service to God.' },
        { key: 'items', label: 'Streams', type: 'list', itemName: 'stream', item: [{ key: 'title', label: 'Title' }, { key: 'text', label: 'Text', type: 'textarea' }], default: streams.map((s) => ({ ...s })) },
      ] },
      { id: 'pillars', title: 'Mission in practice', fields: [
        { key: 'title', label: 'Heading', default: 'Our mission in practice' },
        { key: 'items', label: 'Pillars', type: 'list', itemName: 'pillar', item: [{ key: 'title', label: 'Title' }, { key: 'text', label: 'Text', type: 'textarea' }], default: mission.pillars.map((s) => ({ ...s })) },
      ] },
      { id: 'values', title: 'Core values', fields: [
        { key: 'title', label: 'Heading', default: 'Core values' },
        { key: 'items', label: 'Values', type: 'list', itemName: 'value', item: [{ key: 'title', label: 'Value' }, { key: 'text', label: 'Text', type: 'textarea' }], default: values.map((s) => ({ ...s })) },
      ] },
      formSlot(),
    ],
  },
  {
    id: 'about', title: 'About Us', path: '/about/', group: 'About',
    sections: [
      header('About Us', aboutIntro),
      { id: 'who', title: 'Who we are', fields: [
        { key: 'eyebrow', label: 'Small heading', default: 'Who we are' },
        { key: 'title', label: 'Heading', default: 'Heralds of the New Dawn' },
        { key: 'lead', label: 'Main paragraph', type: 'textarea', default: mission.statement },
        { key: 'quote', label: 'Quote', type: 'textarea', default: vision.statement },
        { key: 'quoteBy', label: 'Under the quote', default: `Our vision — ${vision.scriptures.join(' · ')}` },
        { key: 'photo', label: 'Pastor’s photo', type: 'image' },
        { key: 'name', label: 'Name under the photo', default: 'Pastor Sam Makanju' },
        { key: 'role', label: 'Role under the name', default: 'Lead Pastor' },
      ] },
      { id: 'values', title: 'Core values', hideable: true, fields: [
        { key: 'title', label: 'Heading', default: 'Our core values' },
        { key: 'items', label: 'Values', type: 'list', itemName: 'value', item: [{ key: 'title', label: 'Value' }, { key: 'text', label: 'Text', type: 'textarea' }], default: values.map((v) => ({ ...v })) },
      ] },
      { id: 'more', title: 'Learn more about us', hideable: true, fields: [
        { key: 'title', label: 'Heading', default: 'Learn more about us' },
        { key: 'cards', label: 'Cards', type: 'list', itemName: 'card', max: 9, item: [{ key: 'title', label: 'Title' }, { key: 'text', label: 'Text', type: 'textarea' }, { key: 'href', label: 'Goes to', type: 'link' }],
          default: [
            { title: 'What to Expect', text: 'Planning your first visit? Here’s what a Sunday with us looks like.', href: '/visit/' },
            { title: 'Mission & Vision', text: 'Our vision, our mission and the 7 streams that guide everything we do.', href: '/about/mission-vision/' },
            { title: 'Our Pledge', text: 'Who we are, in our own words — said together every Sunday.', href: '/about/pledge/' },
            { title: 'Our History', text: 'From a living-room gathering in May 2020 to two locations in Akure.', href: '/about/history/' },
            { title: 'Statement of Faith', text: 'What we believe about God, Scripture, salvation and the Church.', href: '/about/statement-of-faith/' },
            { title: 'Leadership', text: 'Meet the pastors who serve the Dayspring family.', href: '/about/leadership/' },
          ] },
      ] },
      formSlot(),
    ],
  },
  {
    id: 'leadership', title: 'Leadership', path: '/about/leadership/', group: 'About',
    sections: [
      header('Leadership', 'A team called to serve God and His people.'),
      { id: 'main', title: 'Leaders', fields: [
        { key: 'intro', label: 'Opening paragraph', type: 'textarea', default: 'Our leadership team is a group of dedicated individuals called to serve God. Each brings unique gifts, experience and a passion for spreading the message of Christ — together creating a nurturing, faith-filled home where everyone can grow and thrive in their walk with God.' },
        { key: 'people', label: 'Leaders', type: 'list', itemName: 'leader', max: 20,
          help: 'Photo: a portrait on a plain background works best. Leave it empty to keep the built-in portrait (or initials). Bio: one paragraph per empty line.',
          item: [{ key: 'name', label: 'Name' }, { key: 'role', label: 'Role' }, { key: 'photo', label: 'Photo', type: 'image' }, { key: 'bio', label: 'Bio', type: 'textarea' }],
          default: leaders.map((l) => ({ name: l.name, role: l.role, photo: '', bio: l.bio.join('\n\n') })) },
      ] },
    ],
  },
  {
    id: 'history', title: 'Our History', path: '/about/history/', group: 'About',
    sections: [
      header('Our History', 'Born in worship. Growing in grace.'),
      { id: 'story', title: 'The story', fields: [
        { key: 'eyebrow', label: 'Small heading', default: 'How it began' },
        { key: 'title', label: 'Heading', default: '30 May 2020' },
        { key: 'paragraphs', label: 'How it began (paragraphs, separated by an empty line)', type: 'textarea', default: history.paragraphs.join('\n\n') },
        { key: 'growthTitle', label: 'Second heading', default: 'Growth and development' },
        { key: 'growth', label: 'Growth', type: 'textarea', default: history.growth },
        { key: 'futureTitle', label: 'Third heading', default: 'Looking ahead' },
        { key: 'future', label: 'Looking ahead', type: 'textarea', default: history.future },
      ] },
      { id: 'timeline', title: 'Timeline', fields: [
        { key: 'items', label: 'Milestones', type: 'list', itemName: 'milestone', max: 30, item: [{ key: 'year', label: 'Year' }, { key: 'text', label: 'What happened', type: 'textarea' }], default: history.timeline.map((t) => ({ ...t })) },
      ] },
    ],
  },
  {
    id: 'vision2030', title: 'Vision 2030', path: '/vision-2030/', group: 'Main pages',
    note: 'Goal targets and progress are in Admin → Vision 2030; prayer focuses come from the prayer manual.',
    sections: [
      { id: 'hero', title: 'Top of the page', fields: [
        { key: 'eyebrow', label: 'Small heading', default: 'Vision 2030 · Dayspring Seraphic Church' },
        { key: 'title', label: 'Heading', default: 'What God has told us to build.' },
        { key: 'lede', label: 'Text', type: 'textarea', default: 'Seven kingdom goals. One church — praying, going and giving — until every one of them is done.' },
      ] },
      { id: 'report', title: 'Souls won band', fields: [
        { key: 'text', label: 'Line beside the button', default: 'Went out evangelising? Record every soul so the follow-up team can reach them.' },
      ] },
      { id: 'goals', title: 'The seven goals', fields: [
        { key: 'eyebrow', label: 'Small heading', default: 'The seven goals' },
        { key: 'title', label: 'Heading', default: 'The vision, made plain' },
        { key: 'intro', label: 'Text', type: 'textarea', default: 'We share the progress of each goal as it reaches a milestone. Tap a goal to pray for it, or find how you can help.' },
      ] },
      { id: 'goalText', title: 'Wording of each goal', fields: v2030goals.flatMap((g) => [
        { key: `${g.key}Line`, label: `${g.short} — goal sentence`, type: 'textarea' as const, default: g.line },
        { key: `${g.key}Label`, label: `${g.short} — after the number (e.g. “${g.label}”)`, default: g.label },
        { key: `${g.key}Short`, label: `${g.short} — short name`, default: g.short, help: 'Used on the homepage band and small cards. Targets and progress: Admin → Vision 2030.' },
      ]) },
      { id: 'network', title: 'Intercessory network', fields: [
        { key: 'eyebrow', label: 'Small heading', default: 'Groan with us' },
        { key: 'name', label: 'Heading', default: v2030.network.name },
        { key: 'call', label: 'The call (paragraphs, separated by an empty line)', type: 'textarea', default: v2030.network.call.join('\n\n') },
        { key: 'welcome', label: 'Small print', type: 'textarea', default: v2030.network.welcome },
      ] },
      { id: 'journey', title: 'The journey so far', fields: [
        { key: 'eyebrow', label: 'Small heading', default: 'The journey so far' },
        { key: 'title', label: 'Heading', default: 'What God is doing' },
      ] },
      { id: 'give', title: 'Fund the vision', fields: [
        { key: 'eyebrow', label: 'Small heading', default: 'Give to us' },
        { key: 'title', label: 'Heading', default: 'Fund the vision' },
        { key: 'intro', label: 'Text', type: 'textarea', default: 'Every goal — souls, the Bible school, welfare for the aged, a school for children, new branches and our own auditorium — needs resources. Choose Vision 2030 as the purpose on the next page.' },
      ] },
    ],
  },
  {
    id: 'faith', title: 'Statement of Faith', path: '/about/statement-of-faith/', group: 'About',
    sections: [
      header('Statement of Faith', 'What we believe.'),
      { id: 'beliefs', title: 'What we believe', fields: [
        { key: 'items', label: 'Beliefs', type: 'list', itemName: 'belief', max: 40, item: [{ key: 'text', label: 'Belief', type: 'textarea' }], default: statementOfFaith.map((text) => ({ text })) },
      ] },
    ],
  },
  {
    id: 'pledge', title: 'Our Pledge', path: '/about/pledge/', group: 'About',
    sections: [header('Our Pledge', 'Who we are, in our own words — said together every Sunday.')],
  },
  {
    id: 'newlife', title: 'New life in Christ', path: '/new-life/', group: 'Main pages',
    sections: [
      { id: 'main', title: 'Give your life to Christ', fields: [
        { key: 'eyebrow', label: 'Small heading', default: 'New life in Christ' },
        { key: 'title', label: 'Heading', default: 'Do you want to give your life to Christ?' },
        { key: 'intro', label: 'Line under the heading', default: 'Follow these steps.' },
        { key: 'photo', label: 'Photo', type: 'image' },
        { key: 'steps', label: 'Steps', type: 'list', itemName: 'step', max: 12,
          help: 'Steps with a Bible verse open to show it when tapped.',
          item: [{ key: 'step', label: 'Step', type: 'textarea' }, { key: 'ref', label: 'Bible reference (optional)' }, { key: 'verse', label: 'Verse (optional)', type: 'textarea' }],
          default: [
            { step: 'Accept that you are a sinner who needs a Saviour', ref: '1 John 1:8', verse: 'If we say we have no sin, we deceive ourselves, and the truth is not in us.' },
            { step: 'Believe that Jesus died for your sins and was raised for your justification', ref: 'Romans 4:25', verse: 'He was delivered up for our trespasses, and raised for our justification.' },
            { step: 'Confess the Lordship of Jesus with your mouth', ref: 'Romans 10:9–10', verse: 'If you declare with your mouth, “Jesus is Lord,” and believe in your heart that God raised him from the dead, you will be saved. For it is with your heart that you believe and are justified, and it is with your mouth that you profess your faith and are saved.' },
            { step: 'Decide to turn away from your ungodly ways', ref: '', verse: '' },
            { step: 'Embrace by faith the gift of eternal life', ref: '', verse: '' },
            { step: 'Join a Bible-believing church', ref: 'Hebrews 10:25', verse: 'Not forsaking the assembling of ourselves together, as the manner of some is; but exhorting one another: and so much the more, as ye see the day approaching.' },
          ] },
      ] },
      { id: 'prayer', title: 'Prayer of faith', fields: [
        { key: 'title', label: 'Heading', default: 'Pray this prayer of faith' },
        { key: 'text', label: 'Prayer', type: 'textarea', default: 'Father, I am a sinner who needs a Saviour. Thank You for giving Jesus to save me. I believe He died for my sin, and by His resurrection I receive pardon. I confess Jesus as my Lord, and I turn from every way of life not pleasing to You, and walk in the light of the new life given me. Thank You, Father — in Jesus’ name I have received.' },
        { key: 'amen', label: 'Closing word', default: 'Amen!' },
        { key: 'button', label: 'Button text', default: 'I prayed this prayer — tell us' },
      ] },
    ],
  },
  {
    id: 'give', title: 'Give', path: '/give/', group: 'Main pages',
    note: 'Bank accounts, giving links and purposes are in Admin → Site settings → Giving.',
    sections: [
      header('Give', 'New season, new doings. Partnering with Dayspring Seraphic Church is made easier.'),
      { id: 'intro', title: 'Choose how to give', fields: [
        { key: 'eyebrow', label: 'Small heading', default: 'Giving made easy' },
        { key: 'title', label: 'Heading', default: 'Choose how you’d like to give' },
        { key: 'text', label: 'Text', type: 'textarea', default: '', help: 'Leave empty to list the giving purposes from Site settings automatically.' },
      ] },
      { id: 'notes', title: 'Notes', fields: [
        { key: 'transfer', label: 'Bank transfer note', type: 'textarea', default: 'Add a short note such as “Tithe” or “Offering” so we know what it’s for.' },
        { key: 'online', label: 'Online payment note', type: 'textarea', default: 'Payments are processed securely by Axra. You’ll pick the purpose and amount on the next page.' },
        { key: 'closing', label: 'Closing line', type: 'textarea', default: 'Share with others — God is supplying our needs as a church. Amen!' },
      ] },
      formSlot(),
    ],
  },
  {
    id: 'ministries', title: 'Ministries', path: '/ministries/', group: 'Ministries',
    sections: [
      header('Ministries', 'Places to grow, serve and belong.'),
      { id: 'list', title: 'Ministries', fields: [
        { key: 'items', label: 'Ministries', type: 'list', itemName: 'ministry', max: 12,
          help: 'Leave “When” empty on Prayer Meeting and Bible Study to show the service time from Site settings. Leave the photo empty to keep the built-in one.',
          item: [{ key: 'title', label: 'Name' }, { key: 'when', label: 'When' }, { key: 'text', label: 'Text', type: 'textarea' }, { key: 'cta', label: 'Button text' }, { key: 'href', label: 'Button goes to', type: 'link' }, { key: 'image', label: 'Photo', type: 'image' }],
          default: [
            { title: 'Children’s Church', when: 'Sundays', text: 'Teaching our children to know and love Jesus from an early age.', cta: 'Visit Children’s Church', href: '/ministries/children/', image: '' },
            { title: 'Prayer Meeting', when: '', text: 'Consistent, effective and fervent communication with God — together.', cta: 'Plan your visit', href: '/plan-a-visit/', image: '' },
            { title: 'Bible Study', when: '', text: 'Explaining the faith to ground us in the truth of God’s Word.', cta: 'Plan your visit', href: '/plan-a-visit/', image: '' },
          ] },
      ] },
      formSlot(),
    ],
  },
  {
    id: 'children', title: 'Children’s Church', path: '/ministries/children/', group: 'Ministries',
    sections: [
      header('Children’s Church', 'Teaching our children to know and love Jesus.'),
      { id: 'main', title: 'About Children’s Church', fields: [
        { key: 'eyebrow', label: 'Small heading', default: 'For the next generation' },
        { key: 'title', label: 'Heading', default: 'A place for our children to grow' },
        { key: 'intro', label: 'Text', type: 'textarea', default: 'Our mission includes empowering families and nurturing the next generation of faithful leaders. Bring your children along on Sunday — there’s a place for them here.' },
        { key: 'facts', label: 'Details', type: 'list', itemName: 'detail', max: 8, item: [{ key: 'label', label: 'Label' }, { key: 'value', label: 'Detail' }],
          default: [
            { label: 'When', value: 'Every Sunday, during the Victory Service (8:00 AM)' },
            { label: 'Where', value: 'Laibuga House, Ilesha Garage, Akure' },
            { label: 'Led by', value: 'Mrs Adedoyin Akande' },
          ] },
      ] },
      formSlot(),
    ],
  },
  ...courseDefaults.map((c): CmsPage => ({
    id: `course-${c.slug}`, title: c.title, path: c.slug === 'school-of-ministry' ? '/learn/' : `/learn/${c.slug}/`, group: 'Learn',
    note: c.slug === 'school-of-ministry' ? 'These words show on the Learn page card. The School of Ministry’s own pages are still fixed.' : 'Shows on this class’s page, the Learn page and sign-up forms.',
    sections: [
      { id: 'main', title: 'About the class', fields: [
        { key: 'title', label: 'Name', default: c.title },
        { key: 'short', label: 'One-line description', default: c.short },
        { key: 'forWho', label: 'Who it’s for', default: c.forWho },
        { key: 'intro', label: 'Introduction', type: 'textarea', default: c.intro },
        { key: 'outcomes', label: 'What you’ll gain', type: 'list', itemName: 'point', max: 12, item: [{ key: 'text', label: 'Point' }], default: c.outcomes.map((text) => ({ text })) },
      ] },
      { id: 'facts', title: 'Key facts', fields: [
        { key: 'items', label: 'Facts', type: 'list', itemName: 'fact', max: 10, help: 'e.g. Duration · 12 weeks. Leave a value empty to hide it.', item: [{ key: 'label', label: 'Label' }, { key: 'value', label: 'Value' }], default: c.facts.map((f) => ({ ...f })) },
      ] },
      { id: 'modules', title: 'Lessons / courses', fields: [
        { key: 'title', label: 'Heading', default: c.modulesTitle ?? '' },
        { key: 'items', label: 'Lessons', type: 'list', itemName: 'lesson', max: 40, item: [{ key: 'title', label: 'Title' }, { key: 'text', label: 'What it covers', type: 'textarea' }, { key: 'tag', label: 'Tag (optional)' }],
          default: (c.modules ?? []).map((m) => ({ title: m.title, text: m.text, tag: m.tag ?? '' })) },
      ] },
    ],
  })),
  {
    id: 'som', title: 'School of Ministry (admissions & faculty)', path: '/learn/school-of-ministry/', group: 'Learn',
    note: 'Admissions, intake, study options, requirements and faculty. The list of courses is under Learn → School of Ministry.',
    sections: [
      { id: 'intake', title: 'Admissions & intake', fields: [
        { key: 'open', label: 'Applications open', type: 'toggle', default: somDefaults.admissionsOpen ? 'yes' : 'no', help: 'Off: the page shows “Ask about the next intake” instead of “Apply”.' },
        { key: 'session', label: 'Intake name', default: somDefaults.session },
        { key: 'duration', label: 'Duration', default: somDefaults.duration, help: 'e.g. 6 months. Leave empty to hide.' },
        { key: 'startDate', label: 'First class (YYYY-MM-DD)', default: somDefaults.startDate, help: 'Used for the date on the page and the calendar.' },
      ] },
      { id: 'physical', title: 'Studying in person', fields: [
        { key: 'where', label: 'Where', default: somDefaults.study.physical.where },
        { key: 'when', label: 'When', default: somDefaults.study.physical.when },
        { key: 'fee', label: 'Fee', default: somDefaults.study.physical.fee },
      ] },
      { id: 'online', title: 'Studying online', fields: [
        { key: 'where', label: 'Where', default: somDefaults.study.online.where },
        { key: 'when', label: 'When', default: somDefaults.study.online.when },
        { key: 'fee', label: 'Fee', default: somDefaults.study.online.fee },
      ] },
      { id: 'requirements', title: 'Who can apply', fields: [
        { key: 'items', label: 'Requirements', type: 'list', itemName: 'requirement', max: 15, item: [{ key: 'text', label: 'Requirement', type: 'textarea' }], default: somDefaults.requirements.map((text) => ({ text })) },
      ] },
      { id: 'faculty', title: 'Faculty', fields: [
        { key: 'items', label: 'Faculty', type: 'list', itemName: 'teacher', max: 12, help: 'Leave the photo empty to keep the built-in portrait (pastors) or show none.',
          item: [{ key: 'name', label: 'Name' }, { key: 'role', label: 'Role' }, { key: 'photo', label: 'Photo', type: 'image' }, { key: 'bio', label: 'Bio', type: 'textarea' }],
          default: somDefaults.faculty.map((f) => ({ name: f.name, role: f.role, photo: '', bio: f.bio })) },
      ] },
    ],
  },
  {
    id: 'respond', title: 'Salvation & prayer form', path: '/new-life/#respond', group: 'Forms on the site',
    note: 'The response form on New life in Christ and the Live page. You can change the wording and the choices; the answers still go to the Sheet, e-mail and Telegram as before.',
    sections: [
      { id: 'head', title: 'Heading', fields: [
        { key: 'eyebrow', label: 'Small heading', default: 'Respond' },
        { key: 'title', label: 'Heading', default: 'We’d love to hear from you' },
        { key: 'intro', label: 'Text', type: 'textarea', default: 'Tell us about your decision for Christ, or send a prayer request. Our pastors and prayer team receive every one.' },
        { key: 'tabSalvation', label: 'First tab', default: 'I gave my life to Jesus' },
        { key: 'tabPrayer', label: 'Second tab', default: 'Prayer request' },
      ] },
      { id: 'salvation', title: 'Salvation response', fields: [
        { key: 'legend', label: 'Question', default: 'Today I…' },
        { key: 'choices', label: 'Choices', type: 'list', itemName: 'choice', max: 6, item: [{ key: 'label', label: 'Choice' }],
          default: [{ label: 'gave my life to Jesus for the first time' }, { label: 'rededicated my life to Jesus' }] },
        { key: 'name', label: 'Name label', default: 'Full name' },
        { key: 'phone', label: 'Phone label', default: 'Phone / WhatsApp' },
        { key: 'email', label: 'Email label', default: 'Email' },
        { key: 'location', label: 'Location label', default: 'City / country' },
        { key: 'button', label: 'Button', default: 'Send' },
        { key: 'done', label: 'Thank-you message', type: 'textarea', default: 'Thank you! Welcome to the family of God. Someone from our team will reach out to you soon.' },
      ] },
      { id: 'prayer', title: 'Prayer request', fields: [
        { key: 'name', label: 'Name label', default: 'Name' },
        { key: 'phone', label: 'Phone label', default: 'Phone / WhatsApp' },
        { key: 'email', label: 'Email label', default: 'Email' },
        { key: 'request', label: 'Request label', default: 'How can we pray for you?' },
        { key: 'share', label: 'Share tick-box', default: 'I’m happy for the wider prayer team to pray for this' },
        { key: 'button', label: 'Button', default: 'Send prayer request' },
        { key: 'done', label: 'Thank-you message', type: 'textarea', default: 'Thank you. We are praying with you, and our team will reach out if you left your number.' },
      ] },
    ],
  },
  {
    id: 'planvisit', title: 'Plan your visit (page & form)', path: '/plan-a-visit/', group: 'Forms on the site',
    note: 'Times and addresses come from Admin → Site settings.',
    sections: [
      header('Plan your visit', 'Let us know you’re coming — we’ll be ready to welcome you.'),
      { id: 'form', title: 'The form', fields: [
        { key: 'title', label: 'Heading', default: 'Tell us you’re coming' },
        { key: 'lead', label: 'Text', type: 'textarea', default: 'It takes a minute. Someone from our welcome team will reach out before Sunday and look out for you when you arrive.' },
        { key: 'name', label: 'Name label', default: 'Full name' },
        { key: 'phone', label: 'Phone label', default: 'Phone / WhatsApp' },
        { key: 'email', label: 'Email label', default: 'Email' },
        { key: 'date', label: 'Sunday label', default: 'Which Sunday?' },
        { key: 'branch', label: 'Location label', default: 'Location' },
        { key: 'heard', label: '“How did you hear” label', default: 'How did you hear about us?' },
        { key: 'heardOptions', label: '“How did you hear” choices', type: 'list', itemName: 'choice', max: 12, item: [{ key: 'label', label: 'Choice' }],
          default: ['A friend or family member', 'Facebook / Instagram', 'YouTube', 'Telegram / WhatsApp', 'Walking or driving past', 'Other'].map((label) => ({ label })) },
        { key: 'meet', label: 'Meet-me tick-box', default: 'I’d like someone to meet me at the entrance' },
        { key: 'message', label: 'Message label', default: 'Anything we should know?' },
        { key: 'messageHint', label: 'Message example', default: 'e.g. accessibility needs, a prayer request, questions' },
        { key: 'button', label: 'Button', default: 'Plan my visit' },
        { key: 'done', label: 'Thank-you message', type: 'textarea', default: 'Thank you! We look forward to seeing you. Our welcome team will be in touch.' },
      ] },
      { id: 'first', title: '“First time?” card', fields: [
        { key: 'text', label: 'Text', type: 'textarea', default: 'See what a Sunday at Dayspring looks like — worship, prayer, the Word and fellowship.' },
        { key: 'link', label: 'Link text', default: 'What to expect' },
      ] },
    ],
  },
  {
    id: 'testimonyform', title: 'Testimonies (page & form)', path: '/testimonies/', group: 'Forms on the site',
    note: 'Testimonies still arrive in Admin → Testimonies for review, and in the Sheet and e-mail as before.',
    sections: [
      header('Testimonies', '“They overcame him by the blood of the Lamb, and by the word of their testimony.” — Revelation 12:11'),
      { id: 'form', title: 'The form', fields: [
        { key: 'eyebrow', label: 'Small heading', default: 'Share your testimony' },
        { key: 'title', label: 'Heading', default: 'What has God done for you?' },
        { key: 'lead', label: 'Text', type: 'textarea', default: 'Every testimony is read by our pastors. You choose whether it stays private or encourages others.' },
        { key: 'category', label: '“About” question', default: 'What is your testimony about?' },
        { key: 'categories', label: 'Kinds of testimony', type: 'list', itemName: 'kind', max: 30, item: [{ key: 'label', label: 'Kind' }], default: testimonyCategories.map((label) => ({ label })) },
        { key: 'body', label: 'Testimony box label', default: 'Your testimony' },
        { key: 'bodyHint', label: 'Testimony box example', default: 'Tell us what God did — when, how, and what changed.' },
        { key: 'privateTitle', label: '“Private” choice', default: 'Keep it private' },
        { key: 'privateText', label: '“Private” line', default: 'Only our pastors will read it.' },
        { key: 'publicTitle', label: '“Share” choice', default: 'Share it to encourage others' },
        { key: 'publicText', label: '“Share” line', default: 'After review, it may appear on this page and be read in church.' },
        { key: 'button', label: 'Button', default: 'Send my testimony' },
        { key: 'donePublic', label: 'Thank-you (shared)', type: 'textarea', default: 'Glory to God! Thank you for sharing. Our team will review your testimony before it appears on the website.' },
        { key: 'donePrivate', label: 'Thank-you (private)', type: 'textarea', default: 'Glory to God! Thank you. Your testimony has been sent privately to our pastors.' },
      ] },
      { id: 'side', title: 'Side cards', fields: [
        { key: 'how', label: '“How it works” steps', type: 'list', itemName: 'step', max: 6, item: [{ key: 'title', label: 'Bold start' }, { key: 'text', label: 'Rest of the line' }],
          default: [
            { title: 'You share.', text: 'Your testimony goes straight to our pastors.' },
            { title: 'We review.', text: 'Public ones are read before anything is posted.' },
            { title: 'God is glorified.', text: 'Shared testimonies appear below and may be read on a Sunday.' },
          ] },
        { key: 'privacy', label: '“Your privacy” text', type: 'textarea', default: 'Your phone number and email are never shown. Private testimonies are never published. Want one taken down? Call or WhatsApp the church and we’ll remove it.' },
      ] },
    ],
  },
  {
    id: 'bookform', title: 'Book order form (Power For Exploit)', path: '/power-for-exploit/#order', group: 'Forms on the site',
    sections: [
      { id: 'form', title: 'Order form', fields: [
        { key: 'eyebrow', label: 'Small heading', default: 'Get your copy' },
        { key: 'title', label: 'Heading', default: 'Order Power For Exploit' },
        { key: 'lead', label: 'Text', type: 'textarea', default: 'Fill this in and we’ll contact you with the price and how to receive your copy — pick it up at church or have it delivered.' },
        { key: 'delivery', label: 'Delivery question', default: 'How would you like to receive it?' },
        { key: 'pickup', label: '“Pick up” choice', default: 'Pick up at church' },
        { key: 'deliver', label: '“Deliver” choice', default: 'Deliver to me' },
        { key: 'button', label: 'Button', default: 'Send my order' },
        { key: 'done', label: 'Thank-you message', type: 'textarea', default: 'Thank you! Your order has been received. We’ll contact you shortly with the price and delivery details.' },
      ] },
    ],
  },
  {
    id: 'classform', title: 'Class sign-up form', path: '/learn/', group: 'Forms on the site',
    note: 'The “Register” form on the Learn and class pages. Class names come from each class in the Learn group.',
    sections: [
      { id: 'form', title: 'Sign-up form', fields: [
        { key: 'course', label: 'Class question', default: 'Class' },
        { key: 'message', label: 'Message label', default: 'Anything we should know?' },
        { key: 'button', label: 'Button', default: 'Register' },
        { key: 'done', label: 'Thank-you message', type: 'textarea', default: 'Thank you! You’re registered. We’ll contact you with the start date.', help: 'The class name is added after this automatically.' },
      ] },
    ],
  },
  {
    id: 'soulsform', title: 'Souls won report (Vision 2030)', path: '/vision-2030/report/', group: 'Forms on the site',
    note: 'The wording around the report. The questions themselves feed Follow-up and the Vision 2030 numbers, so they stay as they are.',
    sections: [
      { id: 'head', title: 'Top of the page', fields: [
        { key: 'eyebrow', label: 'Small heading', default: 'Vision 2030 · Go with us' },
        { key: 'title', label: 'Heading', default: 'Report souls won' },
        { key: 'lede', label: 'Text', type: 'textarea', default: 'Fill this after each evangelism outing so we can follow up every soul and track our harvest together. May God bless your labour.' },
      ] },
      { id: 'end', title: 'Sending', fields: [
        { key: 'button', label: 'Button', default: 'Send report' },
        { key: 'privacy', label: 'Privacy line', default: 'All names and numbers here are only seen by the follow-up and Vision 2030 teams.' },
      ] },
    ],
  },
  {
    id: 'footer', title: 'Footer (every page)', path: '/', group: 'Every page',
    sections: [
      { id: 'brand', title: 'Under the logo', fields: [{ key: 'line', label: 'Line', type: 'textarea', default: 'A Christ-centred Cherubim & Seraphim church in Akure, Ondo State.' }] },
      { id: 'explore', title: 'Explore links', fields: [
        { key: 'title', label: 'Heading', default: 'Explore' },
        { key: 'links', label: 'Links', type: 'list', itemName: 'link', max: 16, item: [{ key: 'label', label: 'Text' }, { key: 'href', label: 'Goes to', type: 'link' }],
          default: [
            { label: 'About Us', href: '/about/' }, { label: 'What to Expect', href: '/visit/' }, { label: 'Ministries', href: '/ministries/' },
            { label: 'Children’s Church', href: '/ministries/children/' }, { label: 'Sermons', href: '/sermons/' }, { label: 'Calendar', href: '/calendar/' },
            { label: 'Special Events', href: '/events/' }, { label: 'Vision 2030', href: '/vision-2030/' }, { label: 'Announcements', href: '/announcements/' },
            { label: 'Contact Us', href: '/contact/' }, { label: 'Give / Partner', href: '/give/' },
          ] },
      ] },
    ],
  },
  {
    id: 'notfound', title: 'Page not found (404)', path: '/404', group: 'Every page',
    sections: [
      { id: 'main', title: 'Message', fields: [
        { key: 'title', label: 'Heading', default: 'We couldn’t find that page.' },
        { key: 'lead', label: 'Text', type: 'textarea', default: 'It may have moved when we updated the website, or the link may have a typo. These will get you where you’re going:' },
        { key: 'links', label: 'Helpful links', type: 'list', itemName: 'link', max: 9, item: [{ key: 'icon', label: 'Emoji' }, { key: 'label', label: 'Text' }, { key: 'href', label: 'Goes to', type: 'link' }],
          default: [
            { icon: '🏠', label: 'Home', href: '/' }, { icon: '📺', label: 'Watch & listen live', href: '/live/' }, { icon: '🎧', label: 'Sermons', href: '/sermons/' },
            { icon: '💛', label: 'Give', href: '/give/' }, { icon: '📍', label: 'Plan your visit', href: '/plan-a-visit/' }, { icon: '📅', label: 'Calendar', href: '/calendar/' },
          ] },
        { key: 'note', label: 'Last line', type: 'textarea', default: 'Still stuck? Call or WhatsApp the church office and we’ll point you the right way.' },
      ] },
    ],
  },
];

export const cmsPage = (id: string) => cmsPages.find((p) => p.id === id);

/** What a saved row holds. */
export type PageValue = { text?: Record<string, unknown>; hidden?: string[]; order?: string[] };
