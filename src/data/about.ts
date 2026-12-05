// About-section content, carried over from the previous About Us page and the church's own materials.

export const intro = 'We are a Christ-centred community, born in worship and growing in grace.';

export const vision = {
  statement: 'To make God in Christ known unto all men.',
  scriptures: ['Luke 1:78–79', '2 Corinthians 4:6'],
};

export const mission = {
  statement:
    'At Dayspring Seraphic Church, our mission is to create a welcoming, faith-filled environment where believers can grow spiritually, serve others, and spread the love of Christ.',
  pillars: [
    { title: 'Worship and Spiritual Growth', text: 'We are dedicated to creating a space where believers can encounter God through vibrant worship, inspiring sermons, and heartfelt prayer.' },
    { title: 'Community and Fellowship', text: 'We aim to foster a welcoming community where people from all walks of life can find belonging and support.' },
    { title: 'Evangelism and Outreach', text: 'Our mission is to share the love of Christ with the world through evangelism and outreach programmes.' },
    { title: 'Service and Compassion', text: 'Following the example of Jesus, we strive to serve those in need, embodying compassion, justice, and mercy.' },
    { title: 'Discipleship and Education', text: 'We are committed to equipping believers with biblical knowledge and the tools they need to live a life of faith.' },
    { title: 'Family and Youth Empowerment', text: 'Our mission includes empowering families and nurturing the next generation of faithful leaders.' },
  ],
};

export const streams = [
  { title: 'Preaching', text: 'Proclaiming the gospel that saves by grace through faith.' },
  { title: 'Teaching', text: 'Explaining the rudiments of the faith to ground men in the truth.' },
  { title: 'Discipleship', text: 'Grooming men into the fullness of the stature of Christ.' },
  { title: 'Fellowship', text: 'Sharing together in spirit, soul and body.' },
  { title: 'Worship', text: 'Reverence for God in all we do.' },
  { title: 'Prayer', text: 'Consistent, effective and fervent communication with God.' },
  { title: 'Ministry', text: 'Service to the church and humanity to the glory of God.' },
];

export const values = [
  { title: 'Faith', text: 'We believe in the power of God and His Word.' },
  { title: 'Love', text: 'We are called to love God and one another.' },
  { title: 'Service', text: 'We are committed to serving our community with compassion.' },
  { title: 'Integrity', text: 'We live out our faith with honesty and humility.' },
];

export const history = {
  founded: '2020-05-30',
  paragraphs: [
    'On the 30th of May 2020, a group of believers gathered at the residence of Pastor Sam Makanju for the first meeting of Dayspring Seraphic Church.',
    "A few years before then, the lead pastor — a minister of the gospel since his college days — had received instruction from God to start a local assembly where God's Word would be taught with utmost simplicity and men empowered for the work of ministry. Pastor Sam had been engaged by God in outreaches, teaching meetings and conferences in schools, villages and among vulnerable groups.",
    'He began his pastoral journey in 2018 when he was ordained into the pastoral ministry of C&S Movement Church Worldwide, where he pastored the English Chapel of the District Headquarters before being sent forth with blessings by the leadership of the church.',
  ],
  growth:
    'Since its inception, the church has experienced steady growth and development in all ramifications. It has established a strong foundation of prayer, teaching, worship and fellowship, and has seen numerous lives transformed through its various ministries. The church has also been actively involved in community outreach and service, demonstrating its commitment to serving humanity to the glory of God.',
  future: "The church is set to plant more local assemblies of believers across the nations, where God's people will be built up by the teaching of God's Word.",
  timeline: [
    { year: '2018', text: 'Pastor Sam Makanju ordained into the pastoral ministry of C&S Movement Church Worldwide.' },
    { year: '2020', text: 'May 30 — first meeting of Dayspring Seraphic Church at the pastor’s residence.' },
    { year: 'Today', text: 'Two locations in Akure — Laibuga House and Oke-Aro — with a growing family online.' },
    { year: 'Ahead', text: 'Planting more local assemblies across the nations.' },
  ],
};

export const statementOfFaith = [
  'We believe and take the 66 books of the Old and New Testaments as Scripture, and in their original writing as fully inspired by God, and accept them as the supreme and final authority for doctrine, correction and instruction for faith and life.',
  'We believe in God, eternally existing in three persons — Father, Son and Holy Spirit.',
  'We believe that Jesus Christ was begotten of the Father, conceived by the Holy Spirit, born of the Virgin Mary, and is true God and true man.',
  'We believe that God created man in His own image; that man sinned and thereby incurred the penalty of death, physically and spiritually; and that all human beings inherit a sinful nature.',
  'We believe that the Lord Jesus Christ died for our sins as a substitutionary sacrifice according to the Scriptures, and that all who believe in Him are justified on the grounds of His shed blood.',
  'We believe in the bodily resurrection of the Lord Jesus, His ascension into heaven, and His present life as our High Priest and Advocate at the right hand of the Father.',
  'We believe that all who repent of their sin and receive the Lord Jesus Christ by faith are born again of the Holy Spirit and thereby become children of God.',
  'We believe in the personal return of the Lord Jesus Christ for the Church.',
  'We believe in the baptism in the Holy Spirit, empowering and equipping believers for service with the accompanying supernatural gifts of the Holy Spirit, and in fellowship with the Holy Spirit. We believe in the divinely ordained ministries of Apostle, Prophet, Evangelist, Pastor and Teacher.',
  'We believe in the resurrection of both the just and the unjust, the eternal blessedness of the redeemed, and the eternal banishment of those who have rejected the offer of salvation.',
  "We believe in the office of elders and deacons to carry the responsibility of help, oversight and care for God's people; and, where necessary, elders must carry out biblical discipline for the protection of the local church.",
  'We believe in the principle of heterosexual relationships between a natural man and a natural woman within the confines of lawful matrimony.',
  'We believe in the priesthood of all believers, and that the man in Christ is a minister of the gospel.',
  "We belong to a denomination that originated from South West Nigeria, founded by God's servant Apostle Moses Orimolade.",
];

export interface Leader {
  name: string;
  role: string;
  photo?: 'sam' | 'tife' | 'collins';
  bio: string[];
}

export const leaders: Leader[] = [
  {
    name: 'Pastor Sam Makanju',
    role: 'Lead Pastor',
    photo: 'sam',
    bio: [
      'Pastor Sam Makanju is the founder and lead pastor of Dayspring Seraphic Church, President of Sam Makanju Ministries, and the lead instructor at Dayspring Bible and Ministry Training School.',
      'He is a man devoted to sound Bible teaching, to the end that believers build a solid walk with the Lord and are trained for the work of ministry.',
      'He teaches in conferences, organises crusades, and is committed to Christian family life. He is the convener of Camp Nehemiah, a camp meeting for ministers in the C&S. He holds a master’s degree in Agricultural Extension.',
      'He is married to Pastor ’Tife, and the union is blessed with many children.',
    ],
  },
  {
    name: "Pastor 'Tife Makanju",
    role: 'Associate Pastor',
    photo: 'tife',
    bio: [
      'Pastor ’Tife Makanju is an associate pastor at Dayspring Seraphic Church and the convener of Women Intercessory Network — an online intercessory platform with the mandate of travailing in prayer to birth virtues.',
      'She studied Mass Communication at the University of Ilorin and the University of Lagos, where she obtained her bachelor’s and master’s degrees respectively. She presently works as a Revenue Supervisor at the Ondo State Internal Revenue Service.',
      'She is the convener of the International Sisters’ Conference, team lead of Women Intercessory Network, and Executive Director of Jar of Clay Community Development Foundation.',
      'She is married to Pastor Sam Makanju, and their union is blessed with many children.',
    ],
  },
  {
    name: 'Pastor Collins Ademakinwa',
    role: 'Associate Pastor',
    photo: 'collins',
    bio: [],
  },
];
