/**
 * Local demo dataset (part 1). Every profile created from this file is marked
 * `is_demo = 1` and renders with a "Demo" badge. It is only ever seeded into the
 * zero-config SQLite backend (SEED_DEMO_DATA=false skips it).
 *
 * All dates are relative to seed time so the weekly / monthly / rising boards
 * are populated when the app first boots.
 */

export const DEMO_PASSWORD = "AvatarDemo!2026";

export interface DemoAchievement {
  type: string;
  title: string;
  story: string;
  agoDays: number;
  /** [difficulty, impact, consistency, originality, evidence_quality] */
  scores: [number, number, number, number, number];
  skills: string[];
  project?: boolean;
}

export interface DemoPending {
  type: string;
  title: string;
  description: string;
  ageHours: number;
  status: "submitted" | "under_review" | "more_evidence_requested";
  links?: { url: string; label?: string }[];
  files?: { name: string; lines: string[] }[];
  reviewNote?: string;
}

export interface DemoRejected {
  type: string;
  title: string;
  description: string;
  submittedDaysAgo: number;
  decidedDaysAgo: number;
  note: string;
}

export interface DemoMember {
  username: string;
  displayName: string;
  email: string;
  password: string;
  role: "user" | "reviewer" | "moderator" | "admin";
  countryCode: string;
  region: string;
  avatar: string;
  bio: string;
  interests: string[];
  focusSkills: string[];
  joinedDaysAgo: number;
  featured?: boolean;
  achievements: DemoAchievement[];
  pending?: DemoPending[];
  rejected?: DemoRejected[];
}

export const DEMO_MEMBERS_PART_1: DemoMember[] = [
  {
    username: "avatar_admin",
    displayName: "Ava Chen (AVATAR Team)",
    email: "admin@avatar.demo",
    password: "AvatarAdmin!2026",
    role: "admin",
    countryCode: "US",
    region: "California",
    avatar: "slate",
    bio: "Platform administrator for this local demo deployment.",
    interests: [],
    focusSkills: [],
    joinedDaysAgo: 420,
    achievements: [],
  },
  {
    username: "maya_reviews",
    displayName: "Maya Thompson (Reviewer)",
    email: "reviewer@avatar.demo",
    password: "AvatarReview!2026",
    role: "reviewer",
    countryCode: "GB",
    region: "Greater London",
    avatar: "indigo",
    bio: "Verification reviewer. I assess evidence and score submissions against the public rubric.",
    interests: ["education"],
    focusSkills: ["communication"],
    joinedDaysAgo: 300,
    achievements: [],
  },
  {
    username: "sam_moderates",
    displayName: "Sam Okafor (Moderator)",
    email: "moderator@avatar.demo",
    password: "AvatarMod!2026",
    role: "moderator",
    countryCode: "CA",
    region: "Ontario",
    avatar: "cyan",
    bio: "Community moderator. I handle reports, comment visibility and conduct issues.",
    interests: ["social-impact"],
    focusSkills: ["communication"],
    joinedDaysAgo: 280,
    achievements: [],
  },
  {
    username: "alex_rivera",
    displayName: "Alex Rivera",
    email: "demo@avatar.demo",
    password: DEMO_PASSWORD,
    role: "user",
    countryCode: "US",
    region: "Washington",
    avatar: "violet",
    bio: "Product analyst by day, builder by night. Documenting the climb — one verified milestone at a time. (Demo account)",
    interests: ["technology", "fitness", "creativity", "career"],
    focusSkills: ["programming", "data-analysis", "writing", "fitness"],
    joinedDaysAgo: 150,
    featured: true,
    achievements: [
      {
        type: "tech-functional-application",
        title: "Shipped a personal finance dashboard",
        story:
          "I built and shipped a personal finance dashboard that ingests CSV bank exports, categorises transactions and charts monthly savings. I designed the data model, wrote the parsing rules for 6 banks and used it myself for 30 days before sharing it with a small test group. It surfaced $212 of forgotten subscriptions in the first week and cut my monthly budgeting time from about 2 hours to 15 minutes.",
        agoDays: 2.2,
        scores: [78, 82, 80, 75, 88],
        skills: ["programming", "data-analysis"],
        project: true,
      },
      {
        type: "fit-5k-event",
        title: "Completed my first sub-30 5K",
        story:
          "I completed my first official 5K event in 28:42 after following a couch-to-5K plan for nine weeks. I trained three runs a week, tracked each session and attached the race results page and finisher certificate. Consistency was the hardest part — the last three weeks included two rainy early-morning runs I nearly skipped.",
        agoDays: 5.4,
        scores: [70, 60, 75, 55, 80],
        skills: ["fitness"],
      },
      {
        type: "cre-publish-work",
        title: "Published a 12-part essay series on personal finance",
        story:
          "I wrote and published a 12-part essay series explaining budgeting, index funds and emergency funds for people in their twenties. Each essay was edited twice and released weekly over three months. The series reached roughly 4,000 cumulative reads and several readers wrote to say they had opened their first retirement account after reading part seven.",
        agoDays: 12.5,
        scores: [72, 74, 70, 82, 78],
        skills: ["writing", "communication"],
      },
      {
        type: "car-career-milestone",
        title: "Promoted to Senior Product Analyst",
        story:
          "I was promoted to Senior Product Analyst after leading the analytics workstream for our checkout redesign. Over two quarters I built the reporting suite, ran 14 experiments and presented findings to the leadership team every month. The promotion letter and my manager's written citation are attached as evidence.",
        agoDays: 26,
        scores: [76, 80, 72, 60, 85],
        skills: ["data-analysis", "business"],
      },
      {
        type: "lead-mentor",
        title: "Mentored two junior analysts through their first quarterly review",
        story:
          "I mentored two junior analysts through their first quarterly review cycle. We met weekly for eight weeks to review SQL, dashboard design and stakeholder communication. Both presented their own analyses to the wider team and both received positive written feedback from department leads, which I attached.",
        agoDays: 40,
        scores: [62, 76, 78, 58, 72],
        skills: ["leadership", "communication"],
      },
      {
        type: "tech-advanced-skill",
        title: "Built and deployed a full-stack budgeting app used by 40 friends",
        story:
          "I built and deployed a full-stack budgeting web app over ten weeks. I designed the database, implemented the API, built the interface and wrote the deployment scripts. Forty friends and colleagues now use it to track shared expenses. Feedback from the first 20 users drove three major iterations, cutting onboarding drop-off from 55% to under 15%.",
        agoDays: 70,
        scores: [80, 78, 70, 82, 85],
        skills: ["programming", "design"],
        project: true,
      },
      {
        type: "edu-course-completion",
        title: "Finished a 6-week data storytelling course",
        story:
          "I finished a six-week data storytelling course with a final project that redesigned three of my company's most-used reports. The instructor's written feedback highlighted the clarity of the narrative structure. Completion certificate and the capstone project are attached as evidence.",
        agoDays: 95,
        scores: [55, 58, 65, 50, 70],
        skills: ["communication", "data-analysis"],
      },
      {
        type: "soc-volunteer-milestone",
        title: "Volunteered 60 hours at a community coding club",
        story:
          "I volunteered 60 hours over four months at a community coding club for teenagers, teaching introductory Python and helping students build their first small websites. The club coordinator signed a summary of my hours, and three students demoed projects I directly guided. Seeing them present was a genuine highlight of the year.",
        agoDays: 130,
        scores: [60, 74, 84, 55, 76],
        skills: ["communication", "leadership"],
      },
    ],
    pending: [
      {
        type: "tech-open-source",
        title: "Published an open-source CSV-to-SQL converter",
        description:
          "I published a small open-source command line tool that converts messy CSV exports into clean, typed SQL tables. I handled edge cases like mixed date formats, currency symbols and inconsistent column names. So far 60 people have starred the repository and two contributors have submitted fixes. The README, release notes and repository link are attached.",
        ageHours: 6,
        status: "submitted",
        links: [{ url: "https://github.com/example/csv-to-sql", label: "GitHub repository" }],
        files: [{ name: "csv-to-sql-readme.pdf", lines: ["CSV to SQL Converter — Project README", "Release v1.0, 60 stars, 2 outside contributors"] }],
      },
      {
        type: "lead-major-event",
        title: "Organized a 200-person community finance meetup",
        description:
          "I organised a free community meetup on personal finance for 200 attendees. I secured the venue, lined up four speakers, coordinated 14 volunteers and managed the budget. The post-event survey averaged 4.7 out of 5 and 82% of attendees said they would come back. The event report and budget summary are attached; I am happy to add the speaker confirmations if needed.",
        ageHours: 22,
        status: "under_review",
        files: [{ name: "meetup-report.pdf", lines: ["Community Finance Meetup — Event Report", "200 attendees, 14 volunteers, survey average 4.7/5"] }],
      },
      {
        type: "biz-first-customer",
        title: "Landed my first paying client for freelance analytics",
        description:
          "I landed my first paying client for freelance analytics work after three months of outreach and two smaller pro-bono projects. The engagement covers a customer churn dashboard and a monthly reporting template. I have attached the statement of work and the first milestone description — the invoice will follow once the client's finance team processes it.",
        ageHours: 52,
        status: "more_evidence_requested",
        files: [{ name: "statement-of-work.pdf", lines: ["Statement of Work — Analytics Engagement", "Scope: churn dashboard and monthly reporting template"] }],
        reviewNote:
          "Thanks for the detail. Please attach the invoice or a signed acceptance from the client showing the engagement was paid for, then resubmit. A statement of work alone does not confirm the first customer milestone.",
      },
    ],
    rejected: [
      {
        type: "cre-publish-work",
        title: "Became a published author",
        description: "I wrote some pieces online and would like this counted as becoming a published author.",
        submittedDaysAgo: 34,
        decidedDaysAgo: 31,
        note: "Self-publishing blog posts does not meet the 'traditionally published book' standard for this type. Please submit a more specific achievement, such as the essay series, with audience evidence.",
      },
    ],
  },
  {
    username: "priya_sharma",
    displayName: "Priya Sharma",
    email: "priya@avatar.demo",
    password: DEMO_PASSWORD,
    role: "user",
    countryCode: "IN",
    region: "Maharashtra",
    avatar: "fuchsia",
    bio: "Software engineer in Pune, building tools for students. Open-source contributor. (Demo profile)",
    interests: ["technology", "education", "business", "leadership"],
    focusSkills: ["programming", "data-analysis", "business", "leadership"],
    joinedDaysAgo: 120,
    featured: true,
    achievements: [
      {
        type: "tech-open-source",
        title: "Became a core contributor to an open-source data toolkit",
        story:
          "I became a core contributor to an open-source data validation toolkit used by data teams. Over eight months I merged 34 pull requests, reviewed over 60 community submissions and designed the new streaming validation API together with two maintainers. The project's monthly downloads grew from about 40,000 to 95,000 during that period, and the maintainers documented my role in the release notes.",
        agoDays: 3.1,
        scores: [82, 86, 88, 80, 90],
        skills: ["programming", "data-analysis"],
      },
      {
        type: "edu-degree-completion",
        title: "Graduated with a B.Tech in Computer Science",
        story:
          "I graduated with a B.Tech in Computer Science from a state university. I completed the four-year programme while leading the coding club, maintaining a scholarship and finishing a final-year project on low-bandwidth learning tools. The degree certificate and official transcript are attached as evidence, and the university's convocation page lists my name.",
        agoDays: 22,
        scores: [80, 82, 76, 66, 88],
        skills: ["programming", "data-analysis"],
      },
      {
        type: "biz-launch-business",
        title: "Co-founded a tutoring marketplace for tier-2 city students",
        story:
          "I co-founded a tutoring marketplace that connects school students in tier-2 cities with affordable local tutors. I built the first version of the platform, led recruitment of 45 tutors and ran the pilot in three neighbourhoods. In four months 180 students attended paid sessions and the marketplace reached a small monthly profit. The business registration and pilot summary are attached.",
        agoDays: 48,
        scores: [84, 88, 76, 86, 80],
        skills: ["business", "marketing", "programming"],
        project: true,
      },
      {
        type: "lead-team",
        title: "Led a 5-person volunteer team at a state hackathon",
        story:
          "I led a five-person volunteer team running the mentorship desk at a 48-hour state hackathon with 300 participants. I assigned shifts, briefed 22 mentors and handled escalations. Ninety-one percent of teams rated the mentorship experience as helpful in the exit survey, the highest of any station at the event.",
        agoDays: 10,
        scores: [68, 72, 76, 64, 74],
        skills: ["leadership", "communication"],
      },
      {
        type: "cre-portfolio-project",
        title: "Launched a design portfolio with 9 case studies",
        story:
          "I launched a personal design portfolio documenting nine end-to-end case studies from problem framing to shipped interface. Each case study explains my decisions, shows iterations and links to live work. Since launch the portfolio has been cited in three interview processes including one that led to consulting work. The site link and a PDF snapshot are attached.",
        agoDays: 6,
        scores: [60, 62, 66, 72, 78],
        skills: ["design", "writing"],
      },
      {
        type: "car-professional-award",
        title: "Won Best Capstone Project at my university tech fest",
        story:
          "My capstone project won Best Capstone Project at my university's annual tech fest, competing against 38 teams. The project was an offline-first learning app for low-connectivity classrooms, evaluated with 70 students at a local school. The organisers' certificate and the judging sheet showing our scores are attached.",
        agoDays: 200,
        scores: [72, 70, 64, 76, 80],
        skills: ["programming", "creativity"],
      },
    ],
    pending: [
      {
        type: "lead-mentor",
        title: "Mentored four first-year students through their first hackathon",
        description:
          "I mentored four first-year students through their first hackathon over a weekend. Two of them had never used version control before. We met twice beforehand to scope a realistic project and I reviewed their pull requests live. All four finished and demoed, and one team placed in the top five. Their feedback notes and the organiser's participant list are attached.",
        ageHours: 3,
        status: "submitted",
        files: [{ name: "hackathon-mentorship.pdf", lines: ["Hackathon Mentorship Notes", "Four first-year students mentored; all demoed; one team top five"] }],
      },
    ],
  },
  {
    username: "kenji_tanaka",
    displayName: "Kenji Tanaka",
    email: "kenji@avatar.demo",
    password: DEMO_PASSWORD,
    role: "user",
    countryCode: "JP",
    region: "Tokyo",
    avatar: "cyan",
    bio: "Systems engineer in Tokyo. I write developer tools, run long distances and make lo-fi music on weekends. (Demo profile)",
    interests: ["technology", "creativity", "fitness"],
    focusSkills: ["programming", "music", "fitness"],
    joinedDaysAgo: 110,
    featured: true,
    achievements: [
      {
        type: "tech-open-source",
        title: "Maintained a popular Rust command-line library",
        story:
          "I maintain a Rust command-line parsing library with several hundred thousand downloads a month. This past month I shipped two major releases, resolved 27 issues and mentored three first-time contributors through their first merged pull requests. Release notes, crates.io statistics and the changelog entries are attached as evidence.",
        agoDays: 1.1,
        scores: [85, 88, 92, 84, 90],
        skills: ["programming"],
      },
      {
        type: "tech-advanced-skill",
        title: "Shipped a distributed task queue in Go",
        story:
          "I designed and shipped a distributed task queue in Go with at-least-once delivery, retries and a web dashboard. It has been running in production for a small logistics customer for six weeks, processing about 1.2 million jobs with no data loss. The architecture notes, repository link and the customer's written confirmation of the deployment are attached.",
        agoDays: 9,
        scores: [86, 82, 80, 88, 86],
        skills: ["programming"],
        project: true,
      },
      {
        type: "tech-hackathon-award",
        title: "Won Best Developer Tool at a Tokyo hackathon",
        story:
          "My team of four won Best Developer Tool at a Tokyo hackathon with 150 participants. I built the core diff engine and the terminal interface during the 36-hour sprint. The judges' feedback praised the performance on large inputs. The award certificate and the official announcement are attached.",
        agoDays: 19,
        scores: [76, 80, 70, 84, 82],
        skills: ["programming", "design"],
      },
      {
        type: "cre-release-body-of-work",
        title: "Released a 10-track lo-fi album",
        story:
          "I wrote and released a 10-track lo-fi album under my own name. I produced every track, designed the cover and handled distribution to the major streaming platforms. It took five months of weekend sessions to compose, mix and master. The album has around 18,000 streams so far, and the artwork and distribution statements are attached.",
        agoDays: 45,
        scores: [70, 74, 72, 86, 78],
        skills: ["music", "creativity"],
      },
      {
        type: "fit-training-milestone",
        title: "Completed a 12-week strength program",
        story:
          "I completed a 12-week strength training programme with a coach, training four days a week. I hit two of my three initial targets: a 100 kg deadlift and 12 clean push-ups. I tracked every session with notes and photos of the logbook. The coach's written summary confirming attendance and progress is attached.",
        agoDays: 33,
        scores: [64, 62, 86, 52, 74],
        skills: ["fitness"],
      },
      {
        type: "edu-language-proficiency",
        title: "Scored 940 on the TOEIC listening and reading test",
        story:
          "I scored 940 out of 990 on the TOEIC listening and reading test after three months of daily practice, improving from a 780 practice-test score. I attached the official score report. My goal was to read English technical documentation without slowing down, and a new role I took this year relies on it daily.",
        agoDays: 80,
        scores: [58, 70, 66, 50, 76],
        skills: ["languages"],
      },
    ],
    pending: [
      {
        type: "tech-technical-course",
        title: "Finished an advanced distributed systems course",
        description:
          "I finished a twelve-week advanced distributed systems course with a final project implementing a simplified Raft consensus algorithm. The course covered replication, leader election and fault tolerance. My final project passed all provided tests and an instructor reviewed the design document. The completion certificate is attached.",
        ageHours: 10,
        status: "submitted",
        links: [{ url: "https://github.com/example/mini-raft", label: "Raft project repository" }],
        files: [{ name: "distributed-systems-certificate.pdf", lines: ["Certificate of Completion — Advanced Distributed Systems", "Final project: simplified Raft with leader election"] }],
      },
    ],
  },
  {
    username: "emma_larsen",
    displayName: "Emma Larsen",
    email: "emma@avatar.demo",
    password: DEMO_PASSWORD,
    role: "user",
    countryCode: "DK",
    region: "Hovedstaden",
    avatar: "rose",
    bio: "Physiotherapist, amateur triathlete and community volunteer in Copenhagen. (Demo profile)",
    interests: ["fitness", "social-impact", "career"],
    focusSkills: ["fitness", "communication", "leadership"],
    joinedDaysAgo: 100,
    featured: true,
    achievements: [
      {
        type: "fit-competition-podium",
        title: "Finished third in my age group at a national sprint triathlon",
        story:
          "I finished third in my age group at a national sprint triathlon qualifier in Odense. I trained for 16 weeks, swimming three mornings a week and cycling to work every day. The official race results and the podium certificate are attached. It is my first podium at a national-level event and a big step toward my goal of a half-distance race.",
        agoDays: 4,
        scores: [82, 78, 90, 66, 88],
        skills: ["fitness"],
      },
      {
        type: "fit-5k-event",
        title: "Coached my running group to their first 5K",
        story:
          "I coached six complete beginners through a ten-week programme to their first 5K. I planned every session, adjusted plans around minor injuries and ran alongside them at the final event. All six finished and two have already signed up for a 10K. The group's race results and their written feedback are attached.",
        agoDays: 16,
        scores: [58, 74, 72, 62, 78],
        skills: ["fitness", "leadership"],
      },
      {
        type: "car-job-promotion",
        title: "Promoted to senior physiotherapist at my clinic",
        story:
          "I was promoted to senior physiotherapist at my clinic after three years. I now lead the rehabilitation programme for post-surgical patients, supervise two junior colleagues and run our weekly case reviews. The promotion letter and my updated role description are attached.",
        agoDays: 55,
        scores: [70, 72, 74, 55, 84],
        skills: ["leadership", "communication"],
      },
      {
        type: "soc-community-initiative",
        title: "Started a free mobility class for seniors at the local library",
        story:
          "I started a free weekly mobility and balance class for seniors at the local library. I designed the sessions around fall-prevention exercises and trained a volunteer to keep it running. After 14 weeks the class has 22 regular attendees, several of whom told me they now walk to the shops more confidently. The library coordinator's letter is attached.",
        agoDays: 28,
        scores: [60, 80, 82, 74, 76],
        skills: ["leadership", "fitness", "communication"],
      },
    ],
    pending: [
      {
        type: "fit-fitness-challenge",
        title: "Completed a 30-day swimming challenge",
        description:
          "I completed a 30-day swimming challenge, swimming at least 1 kilometre every day in November. I tracked every session with pool timestamps and a summary spreadsheet. The challenge raised about 3,000 DKK from friends for a local swimming club for children. The log summary and the club's thank-you note are attached.",
        ageHours: 30,
        status: "under_review",
        files: [{ name: "swim-challenge-log.pdf", lines: ["30-Day Swimming Challenge Log", "30 sessions, minimum 1 km per day, 3,000 DKK raised"] }],
      },
    ],
  },
];
