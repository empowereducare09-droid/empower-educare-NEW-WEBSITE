export type FounderBookCategory =
  | 'All'
  | 'TallyPrime & Taxation'
  | 'Office & Computer'
  | 'Career, English & Management';

export interface AuthoredBookEntry {
  readonly number: string;
  readonly title: string;
  readonly category: Exclude<FounderBookCategory, 'All'>;
  readonly focus: string;
}

export interface FounderQualificationItem {
  readonly credential: string;
  readonly detail: string;
}

export interface FounderMilestoneItem {
  readonly period: string;
  readonly organization: string;
  readonly location: string;
  readonly role: string;
  readonly summary: string;
}

export interface FounderVentureItem {
  readonly name: string;
  readonly established: string;
  readonly tagline: string;
  readonly description: string;
}

export interface FounderProfileData {
  readonly eyebrow: string;
  readonly headline: string;
  readonly subtitle: string;
  readonly bioHeading: string;
  readonly bioParagraphs: readonly string[];
  readonly varanasiHighlights: readonly string[];
  readonly qualifications: readonly FounderQualificationItem[];
  readonly milestones: readonly FounderMilestoneItem[];
  readonly ventures: readonly FounderVentureItem[];
  readonly featuredBooks: readonly AuthoredBookEntry[];
  readonly updatedAt: string;
}

export const FOUNDER_BOOK_CATEGORIES: readonly Exclude<
  FounderBookCategory,
  'All'
>[] = [
  'TallyPrime & Taxation',
  'Office & Computer',
  'Career, English & Management',
];

export const DEFAULT_FOUNDER_AUTHORED_BOOKS: readonly AuthoredBookEntry[] = [
  {
    number: '01',
    title: 'TallyPrime Ultimate Vol 1 & 2',
    category: 'TallyPrime & Taxation',
    focus:
      'Comprehensive two-volume master reference on computerized accounting, GST, TDS, inventory, and finalization.',
  },
  {
    number: '02',
    title: 'TallyPrime Basic Pro',
    category: 'TallyPrime & Taxation',
    focus:
      'Structured beginner-to-professional guide for company creation, ledgers, voucher workflows, and core MIS reports.',
  },
  {
    number: '03',
    title: 'Taxation Expert with TallyPrime',
    category: 'TallyPrime & Taxation',
    focus:
      'Practical compliance manual on GST returns, GSTR-2B reconciliation, TDS deductions, and statutory filings.',
  },
  {
    number: '04',
    title: 'TallyPrime Essential',
    category: 'TallyPrime & Taxation',
    focus:
      'Concise classroom workbook covering essential day-to-day TallyPrime accounting entries and business reporting.',
  },
  {
    number: '05',
    title: 'Personality Development',
    category: 'Career, English & Management',
    focus:
      'Actionable handbook on executive confidence, workplace etiquette, body language, and interview readiness.',
  },
  {
    number: '06',
    title: 'Sales Management',
    category: 'Career, English & Management',
    focus:
      'Field-tested principles of consultative selling, customer relationship handling, and business target execution.',
  },
  {
    number: '07',
    title: 'Basics of Computer',
    category: 'Office & Computer',
    focus:
      'Foundational guide to computer architecture, operating systems, digital productivity, and safe internet usage.',
  },
  {
    number: '08',
    title: 'Course on Computer Concepts',
    category: 'Office & Computer',
    focus:
      'Structured NIELIT CCC exam preparation covering digital literacy, LibreOffice/MS Office, and e-governance.',
  },
  {
    number: '09',
    title: 'Digital Marketing Navigator',
    category: 'Career, English & Management',
    focus:
      'Practical blueprint for SEO, social media campaigns, local business growth, and performance analytics.',
  },
  {
    number: '10',
    title: 'Digital Detox',
    category: 'Career, English & Management',
    focus:
      'Mindful productivity framework helping students and professionals reclaim deep focus in an always-connected world.',
  },
  {
    number: '11',
    title: 'Career Counselor',
    category: 'Career, English & Management',
    focus:
      'Decision framework for students and parents navigating skill paths, commerce/IT careers, and employability.',
  },
  {
    number: '12',
    title: 'Career Yatra',
    category: 'Career, English & Management',
    focus:
      'Step-by-step career visioning journey from college classroom to confident corporate and entrepreneurial success.',
  },
  {
    number: '13',
    title: 'Spoken English Essential Vol 1 & 2',
    category: 'Career, English & Management',
    focus:
      'Two-volume practical communication series building spoken fluency, grammar accuracy, and workplace vocabulary.',
  },
  {
    number: '14',
    title: 'HR Management',
    category: 'Career, English & Management',
    focus:
      'Applied human resource operations covering recruitment, payroll compliance, attendance systems, and people policy.',
  },
  {
    number: '15',
    title: 'Excel Expert / Advance Excel',
    category: 'Office & Computer',
    focus:
      'Hands-on mastery of lookup formulas, PivotTables, Power Query, MIS dashboards, and business data analysis.',
  },
  {
    number: '16',
    title: 'MS Office Expert',
    category: 'Office & Computer',
    focus:
      'Complete office automation manual spanning MS Word documentation, Excel spreadsheets, and PowerPoint decks.',
  },
];

export const DEFAULT_FOUNDER_PROFILE: FounderProfileData = {
  eyebrow:
    'Varanasi · PGDCA · M.Sc. IT · Tally Certified Professional (ICB, London) · Since 2003',
  headline:
    'Ashish Verma — Founder & Director, Empower Educare India Pvt. Ltd.',
  subtitle:
    'Educator, Author of 16 practical accounting, computer, and career books, and Founder & Director of Empower Educare India Pvt. Ltd. (formerly IFAP Institute, Since 2003, Nichibagh, Varanasi).',
  bioHeading: 'Educator, Author & Institutional Architect',
  bioParagraphs: [
    'Born and rooted in Varanasi, Ashish Verma is the Founder and Director of Empower Educare India Pvt. Ltd. (formerly IFAP Institute, established in 2003 at Nichibagh, Varanasi). Equipped with a PGDCA, an M.Sc. IT, and international certification as a Tally Certified Professional (ICB, London), he has focused on making vocational accounting, GST taxation, computer applications, and employability skills deeply practical for students across Purvanchal and online across India.',
    'Alongside leading Empower Educare in Varanasi, he broadened his national vocational perspective through prior work with Aptech Learning in New Delhi (2010) and has guided undergraduate and postgraduate learners as Guest Faculty at SMS College, Jeevandeep College, and Ashoka Institute in Varanasi.',
    'Beyond institute leadership, Ashish Verma directs sister ventures Advertify.in (since 2021) and The Accountant Chamber, ensuring Empower Educare’s 20 verified courses and 16 authored books stay anchored in live business accounting, taxation workflows, digital marketing, and modern career readiness.',
  ],
  varanasiHighlights: [
    'Rooted in Varanasi, building practical career education at Nichibagh since 2003',
    'Founder & Director, Empower Educare India Pvt. Ltd. (formerly IFAP Institute, Since 2003)',
    'Prior Training Experience: Aptech Learning (New Delhi, 2010)',
    'Guest Faculty: SMS College, Jeevandeep College & Ashoka Institute, Varanasi',
    'Sister Ventures: Advertify.in (since 2021) & The Accountant Chamber',
    'Author of 16 Verified Accounting, Computer & Career Books',
  ],
  qualifications: [
    {
      credential: 'PGDCA',
      detail: 'Post Graduate Diploma in Computer Applications',
    },
    {
      credential: 'M.Sc. IT',
      detail: 'Master of Science in Information Technology',
    },
    {
      credential: 'Tally Certified Professional',
      detail: 'Certified by the Institute of Certified Bookkeepers (ICB, London)',
    },
  ],
  milestones: [
    {
      period: 'Since 2003',
      organization:
        'Empower Educare India Pvt. Ltd. (formerly IFAP Institute)',
      location: 'Nichibagh, Varanasi',
      role: 'Founder & Director',
      summary:
        'Rooted in Varanasi, founded IFAP Institute in 2003 at Nichibagh and led its evolution into Empower Educare India Pvt. Ltd.—building practical accounting, TallyPrime, Excel, computer applications, and career-readiness programs across classroom and online delivery.',
    },
    {
      period: '2010',
      organization: 'Aptech Learning',
      location: 'New Delhi',
      role: 'Academic & IT Training Experience',
      summary:
        'Worked with Aptech Learning in New Delhi in 2010, bringing structured national IT training methodologies, standardized lab instruction, and career-oriented assessment discipline back to regional skill education.',
    },
    {
      period: 'Guest Faculty',
      organization: 'SMS College · Jeevandeep College · Ashoka Institute',
      location: 'Varanasi',
      role: 'Visiting Educator & Career Mentor',
      summary:
        'Served as Guest Faculty at premier Varanasi institutions—SMS College, Jeevandeep College, and Ashoka Institute—mentoring commerce, management, and IT students to bridge college degrees with practical workplace execution.',
    },
  ],
  ventures: [
    {
      name: 'Advertify.in',
      established: 'Since 2021',
      tagline: 'Digital Marketing, Brand Growth & Creative Solutions',
      description:
        'Founded in 2021 to help regional and national businesses build measurable digital visibility, SEO authority, and performance marketing—directly informing Empower Educare’s hands-on Digital Marketing training.',
    },
    {
      name: 'The Accountant Chamber',
      established: 'Sister Venture',
      tagline: 'Accounting Professionals, GST Practice & Career Network',
      description:
        'A dedicated professional ecosystem connecting accounting learners, practitioners, and business enterprises around real GST compliance, computerized accounting standards, and ethical financial administration.',
    },
  ],
  featuredBooks: DEFAULT_FOUNDER_AUTHORED_BOOKS,
  updatedAt: '2026-01-15T10:00:00.000Z',
};

function stripDangerousTags(value: string): string {
  return value.replace(/<[^>]*>/g, '').trim();
}

export function cloneDefaultFounderProfile(): FounderProfileData {
  return {
    ...DEFAULT_FOUNDER_PROFILE,
    bioParagraphs: [...DEFAULT_FOUNDER_PROFILE.bioParagraphs],
    varanasiHighlights: [...DEFAULT_FOUNDER_PROFILE.varanasiHighlights],
    qualifications: DEFAULT_FOUNDER_PROFILE.qualifications.map((q) => ({ ...q })),
    milestones: DEFAULT_FOUNDER_PROFILE.milestones.map((m) => ({ ...m })),
    ventures: DEFAULT_FOUNDER_PROFILE.ventures.map((v) => ({ ...v })),
    featuredBooks: DEFAULT_FOUNDER_PROFILE.featuredBooks.map((b) => ({ ...b })),
  };
}

export function sanitizeFounderProfileInput(
  input: Partial<FounderProfileData>,
  fallback: FounderProfileData = DEFAULT_FOUNDER_PROFILE
): FounderProfileData {
  const headline = stripDangerousTags(input.headline ?? fallback.headline);
  if (headline.length < 4) {
    throw new Error('Founder headline must be at least 4 characters.');
  }

  const eyebrow =
    stripDangerousTags(input.eyebrow ?? fallback.eyebrow) || fallback.eyebrow;
  const subtitle =
    stripDangerousTags(input.subtitle ?? fallback.subtitle) ||
    fallback.subtitle;
  const bioHeading =
    stripDangerousTags(input.bioHeading ?? fallback.bioHeading) ||
    fallback.bioHeading;

  const bioParagraphs = (input.bioParagraphs ?? fallback.bioParagraphs)
    .map((p) => stripDangerousTags(String(p)))
    .filter((p) => p.length > 0);
  if (bioParagraphs.length === 0) {
    throw new Error('Provide at least one biography paragraph.');
  }

  const varanasiHighlights = (
    input.varanasiHighlights ?? fallback.varanasiHighlights
  )
    .map((h) => stripDangerousTags(String(h)))
    .filter((h) => h.length > 0);

  const qualifications = (input.qualifications ?? fallback.qualifications)
    .map((q) => ({
      credential: stripDangerousTags(String(q.credential ?? '')),
      detail: stripDangerousTags(String(q.detail ?? '')),
    }))
    .filter((q) => q.credential.length > 0);

  const milestones = (input.milestones ?? fallback.milestones)
    .map((m) => ({
      period: stripDangerousTags(String(m.period ?? '')),
      organization: stripDangerousTags(String(m.organization ?? '')),
      location: stripDangerousTags(String(m.location ?? '')),
      role: stripDangerousTags(String(m.role ?? '')),
      summary: stripDangerousTags(String(m.summary ?? '')),
    }))
    .filter((m) => m.organization.length > 0);

  const ventures = (input.ventures ?? fallback.ventures)
    .map((v) => ({
      name: stripDangerousTags(String(v.name ?? '')),
      established: stripDangerousTags(String(v.established ?? '')),
      tagline: stripDangerousTags(String(v.tagline ?? '')),
      description: stripDangerousTags(String(v.description ?? '')),
    }))
    .filter((v) => v.name.length > 0);

  const validCats = new Set<string>(FOUNDER_BOOK_CATEGORIES);
  const featuredBooks = (input.featuredBooks ?? fallback.featuredBooks)
    .map((b, idx) => {
      const cat = validCats.has(b.category)
        ? b.category
        : 'TallyPrime & Taxation';
      return {
        number:
          stripDangerousTags(String(b.number ?? '')) ||
          String(idx + 1).padStart(2, '0'),
        title: stripDangerousTags(String(b.title ?? '')),
        category: cat,
        focus: stripDangerousTags(String(b.focus ?? '')),
      };
    })
    .filter((b) => b.title.length > 0);

  return {
    eyebrow,
    headline,
    subtitle,
    bioHeading,
    bioParagraphs,
    varanasiHighlights:
      varanasiHighlights.length > 0
        ? varanasiHighlights
        : [...fallback.varanasiHighlights],
    qualifications:
      qualifications.length > 0
        ? qualifications
        : fallback.qualifications.map((q) => ({ ...q })),
    milestones:
      milestones.length > 0
        ? milestones
        : fallback.milestones.map((m) => ({ ...m })),
    ventures:
      ventures.length > 0
        ? ventures
        : fallback.ventures.map((v) => ({ ...v })),
    featuredBooks:
      featuredBooks.length > 0
        ? featuredBooks
        : fallback.featuredBooks.map((b) => ({ ...b })),
    updatedAt: new Date().toISOString(),
  };
}
