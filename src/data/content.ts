// CMS stage 2 — every editable page, its sections and fields, with the built-in text as defaults.
// Admin → Page content is drawn from this list, and pages read their text through pageContent()
// (src/lib/content.ts). To make another page editable: add it here, then read it in the page.
//
// Keys are "section.field". A field left empty in admin uses the default below.
// Images: the default is the photo built into the site; an uploaded photo replaces it.
// Plain data only (no imports from astro:assets) so the admin editor can use it in the browser.
import { vision, mission, streams, values } from './about';

export type ItemField = { key: string; label: string; type?: 'text' | 'textarea' | 'link' | 'image'; help?: string };
export type Field =
  | { key: string; label: string; type?: 'text' | 'textarea' | 'link' | 'image'; default?: string; help?: string }
  | { key: string; label: string; type: 'list'; item: ItemField[]; itemName: string; default: Record<string, string>[]; help?: string; max?: number };
export type Section = { id: string; title: string; hideable?: boolean; fields: Field[] };
export type CmsPage = { id: string; title: string; path: string; group: string; note?: string; orderable?: boolean; sections: Section[] };

const tile = (title: string, text: string, href: string): Record<string, string> => ({ title, text, href, image: '' });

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
            { label: 'Contact Us', href: '/Contact_Us/contact.html' }, { label: 'Give / Partner', href: '/give/' },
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
