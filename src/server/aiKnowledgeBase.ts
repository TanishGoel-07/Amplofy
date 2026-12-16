// ========================================================
// AMPLOFY AI KNOWLEDGE BASE & DOMAIN INTELLIGENCE REPOSITORY
// Verified platform data, services, startups, and guidelines
// ========================================================

export interface KnowledgeItem {
  id: string;
  category:
    | 'about'
    | 'services'
    | 'startups'
    | 'looking-for'
    | 'orders'
    | 'verification'
    | 'safety'
    | 'pricing'
    | 'auth'
    | 'onboarding'
    | 'dashboard'
    | 'support';
  title: string;
  keywords: string[];
  content: string;
  route?: string;
  badge?: string;
}

export const AMPLOFY_KNOWLEDGE_BASE: KnowledgeItem[] = [
  {
    id: 'platform-overview',
    category: 'about',
    title: 'About Amplofy',
    keywords: ['what is amplofy', 'about', 'platform', 'purpose', 'mission', 'marketplace', 'who made', 'college', 'campus'],
    content: `Amplofy is the premier collegiate startup ecosystem and peer-to-peer freelance talent marketplace. It enables university students, student-led agencies, and collegiate founders to hire peer talent, offer professional services (development, design, marketing, tutoring), recruit team members, and monetize their campus ventures with 0% platform commission and verified college credentials.`,
    route: '/about',
    badge: 'Platform Core',
  },
  {
    id: 'first-time-guide',
    category: 'onboarding',
    title: 'First-Time Visitor & Onboarding Guide',
    keywords: [
      'first time',
      'guide me',
      'new user',
      'how to use',
      'get started',
      'getting started',
      'where to start',
      'onboarding',
      'tour',
      'help me use',
      'first time user',
      'kaise use kare',
      'guide',
    ],
    content: `Welcome to Amplofy! Here is how to get started in 4 simple steps:
1. Explore Campus Services (/services): Browse student freelancers and agencies offering development, design, pitch decks, and tutoring with 0% middleman fees.
2. Check Student Startups (/startups): Discover student-founded ventures from MIT, Stanford, Berkeley, and RISD.
3. Collaborate or Recruit (/looking-for): Looking to join a startup or find a technical co-founder? Pitch open roles directly.
4. Create an Account (/join): Sign up as a Buyer (to hire talent) or Founder (to sell services & register a venture), then verify your student ID (/verify).`,
    route: '/services',
    badge: 'Onboarding',
  },
  {
    id: 'login-assistance',
    category: 'auth',
    title: 'How to Log In & Password Reset',
    keywords: [
      'login',
      'log in',
      'signin',
      'sign in',
      'how to login',
      'how do i login',
      'how to sign in',
      'login kaise karu',
      'login kaise kare',
      'forgot password',
      'credentials',
      'access account',
      'password reset',
    ],
    content: `To log in to your Amplofy account:
1. Open the Sign In page (/signin).
2. Enter your registered campus or personal email address.
3. Enter your account password.
4. Click "Sign In to Amplofy".
5. If you forgot your password, click "Forgot password?" on the login page to receive a secure password recovery link.
6. Don't have an account yet? Click [Join Amplofy](/join) to register.
Security Notice: Never share your password, OTP, or credentials inside the chat. Amplofy will never ask for your password.`,
    route: '/signin',
    badge: 'Authentication',
  },
  {
    id: 'signup-assistance',
    category: 'auth',
    title: 'How to Sign Up & Register',
    keywords: [
      'signup',
      'sign up',
      'register',
      'create account',
      'how to sign up',
      'how do i sign up',
      'account open kaise hoga',
      'account kaise banaye',
      'join',
      'registration',
      'create new account',
      'join amplofy',
    ],
    content: `To register a new account on Amplofy:
1. Navigate to the Join page (/join).
2. Enter your Full Name, Email (university .edu or personal email), and create a secure password.
3. Choose your initial account mode:
   - "Campus Buyer": If you want to hire student specialists and startups.
   - "Startup Founder / Seller": If you want to offer freelance gigs and list your venture.
4. Click "Create Free Account".
5. After joining, visit [Campus Verification](/verify) to verify your student email or student ID card and unlock the Verified Shield badge!`,
    route: '/join',
    badge: 'Registration',
  },
  {
    id: 'dashboard-guide',
    category: 'dashboard',
    title: 'Navigating Your Dashboard',
    keywords: [
      'dashboard',
      'where is my dashboard',
      'founder command center',
      'buyer dashboard',
      'analytics tab',
      'manage listings',
      'how to view dashboard',
      'open dashboard',
    ],
    content: `Your personalized Dashboard (/dashboard) adapts to your current mode:
- In Buyer Mode: View active hired gigs, milestone delivery status, invested funds, and startup collaboration pitches.
- In Founder/Seller Mode: Access your Founder Command Center with real-time venture revenue trends, service impressions, conversion analytics, team directory, and active gig management.
- Quick switch: Click the "Founder Mode / Buyer Mode" pill in the header navigation at any time to toggle perspectives!`,
    route: '/dashboard',
    badge: 'Dashboard',
  },
  {
    id: 'profile-settings',
    category: 'dashboard',
    title: 'Updating Profile & Account Settings',
    keywords: [
      'profile',
      'update profile',
      'settings',
      'account settings',
      'edit bio',
      'change avatar',
      'theme',
      'dark mode',
      'edit profile',
    ],
    content: `To update your public profile and preferences:
1. Click your avatar in the navbar or visit Settings (/settings).
2. Update your display name, campus/college, bio, and social contact links (WhatsApp, Instagram, Portfolio).
3. Toggle between Light Mode, Dark Mode, or System Preference using the Theme Toggle in the header or in Settings > Appearance.
4. View your public student profile at [My Profile](/profile).`,
    route: '/settings',
    badge: 'Settings',
  },
  {
    id: 'zero-commission',
    category: 'pricing',
    title: '0% Platform Fee Policy',
    keywords: ['fee', 'commission', 'charges', 'cut', 'cost', 'pricing', 'platform fee', 'percentage', 'free', 'charges kitne hai', 'charges kya hai'],
    content: `Amplofy charges 0% platform commission on student service transactions. Student freelancers and campus founders receive 100% of their agreed milestone payments. Standard third-party payment processing fees from payment gateways (such as Razorpay) apply at standard rates without any markup.`,
    route: '/services',
    badge: 'Pricing & Fees',
  },
  {
    id: 'razorpay-payments',
    category: 'orders',
    title: 'Payment Methods & Razorpay Escrow',
    keywords: [
      'payment',
      'pay',
      'razorpay',
      'upi',
      'qr code',
      'bank transfer',
      'escrow',
      'cards',
      'credit card',
      'debit card',
      'netbanking',
      'milestone',
      'refund',
      'payment kaise kare',
      'escrow kya hai',
    ],
    content: `Amplofy integrates official Razorpay payment processing supporting Credit/Debit Cards, UPI (Google Pay, PhonePe, Paytm), Dynamic QR Code, NetBanking, and Pay on Completion. For custom gigs, funds are held in milestone escrow protection: the buyer deposits the funds, the student seller submits the milestone deliverable, and funds are disbursed upon client verification and sign-off.`,
    route: '/orders',
    badge: 'Payments & Escrow',
  },
  {
    id: 'services-marketplace',
    category: 'services',
    title: 'Services Marketplace',
    keywords: ['services', 'freelance', 'hire', 'gigs', 'find talent', 'development', 'design', 'pitch deck', 'tutoring', 'photography', 'marketing'],
    content: `The Services marketplace (/services) connects buyers to verified campus specialists across 12+ categories:
- Development: Fullstack web apps, mobile apps, React, Python, MVPs
- UI/UX Design: Figma prototypes, mobile UI, brand style guides
- Pitch Decks: Investor presentation decks, pitch coaching
- Photography & Film: Event shoots, graduation portraits, reels
- Marketing & Growth: Social media strategy, SEO, student ambassadorship
- STEM Tutoring: Math, Computer Science, Physics, Chemistry
- Writing & Editorial: Technical writing, resume review, statement of purpose
- Hardware & 3D: IoT prototyping, 3D printing, CAD design`,
    route: '/services',
    badge: 'Marketplace',
  },
  {
    id: 'startups-directory',
    category: 'startups',
    title: 'Student Startups Directory',
    keywords: ['startups', 'directory', 'student founders', 'campus ventures', 'ventures', 'technexus', 'pulsedesign', 'agencies'],
    content: `The Startups Directory (/startups) showcases high-growth student-founded ventures and campus agencies, such as:
1. TechNexus Labs (MIT): Fullstack SaaS web apps & mobile MVPs.
2. PulseDesign Studio (RISD/Brown): Award-winning pitch decks and mobile UI/UX.
3. Apex Tutoring Guild (Stanford): Elite peer tutoring in STEM & algorithms.
4. MoveU Campus Logistics (UT Austin): Fast dorm moving and campus gear logistics.
5. Horizon Media Labs (Columbia): High-production podcasting and video editing.
6. SoundWave Creative (NYU Tisch): Custom indie film scores & audio engineering.
Any verified student founder can register their startup directly via the "Register Startup" modal.`,
    route: '/startups',
    badge: 'Startup Ecosystem',
  },
  {
    id: 'looking-for-collabs',
    category: 'looking-for',
    title: 'Looking For - Startup Collaboration Hub',
    keywords: ['looking for', 'collab', 'collaboration', 'co-founder', 'cofounder', 'internship', 'hiring', 'equity', 'join startup'],
    content: `The Looking For hub (/looking-for) is Amplofy's co-founder and collaboration matchmaking system. Student startups post open roles (Co-founder, Frontend Engineer, Growth Marketer, UI Designer, Hardware Specialist) with clear compensation structures (Equity, Stipend, Paid Milestone, or Revenue Share). Students can submit pitches and resumes directly through the platform.`,
    route: '/looking-for',
    badge: 'Collaboration',
  },
  {
    id: 'student-verification',
    category: 'verification',
    title: 'Student ID & Campus Verification',
    keywords: ['verification', 'verify', 'badge', 'college email', 'edu', 'student id', 'trust', 'verified badge', 'how to verify', 'verify kaise kare'],
    content: `To protect campus trust, Amplofy features student verification (/verify). Users can verify their student identity by providing their college email (.edu or campus domain) or uploading an active student ID card. Verified students receive the official Verified Shield badge on their profile and service cards, boosting credibility and client conversion.`,
    route: '/verify',
    badge: 'Trust & Verification',
  },
  {
    id: 'order-workflow',
    category: 'orders',
    title: 'Order Workflow & Milestone Management',
    keywords: ['orders', 'workflow', 'track', 'milestone', 'how to buy', 'hire process', 'delivery', 'revision'],
    content: `How an order works on Amplofy:
1. Discovery: Buyer selects a package (Starter, Pro, Elite) on a service page or requests a custom quote.
2. Checkout: Buyer pays securely via Razorpay (Cards, UPI, QR, NetBanking).
3. Workspace: Seller receives the order notification and begins work, sharing progress in the order activity feed.
4. Delivery: Seller delivers the completed files or assets.
5. Review & Approval: Buyer reviews the delivery. If revisions are needed, they request adjustments. Once approved, the order completes with mutual ratings and reviews.`,
    route: '/orders',
    badge: 'Order Lifecycle',
  },
  {
    id: 'selling-on-amplofy',
    category: 'services',
    title: 'How to Sell & Post Services',
    keywords: ['sell', 'post service', 'become a seller', 'earn', 'freelancer', 'list gig', 'create listing', 'service kaise dale', 'sell kaise kare'],
    content: `To offer a service on Amplofy:
1. Navigate to /sell or click "Post Service" in the navigation bar.
2. Fill out service title, category, description, and tags.
3. Configure tier packages (e.g., Basic, Standard, Premium) with custom pricing and delivery turnaround times (e.g. 24h, 3 days, 7 days).
4. Upload portfolio showcase images.
5. Publish immediately — your service is indexed in search and category filters.`,
    route: '/sell',
    badge: 'Seller Guide',
  },
  {
    id: 'support-and-safety',
    category: 'support',
    title: 'Support, Problem Reporting & Safety',
    keywords: [
      'support',
      'help',
      'report problem',
      'report issue',
      'dispute',
      'contact support',
      'safety',
      'prohibited',
      'rules',
      'scam',
      'complaint',
      'madad',
      'problem',
    ],
    content: `Amplofy enforces strict safety guidelines (/safety and /community-guidelines):
- Never share confidential academic exam questions or ask peers to violate academic integrity honor codes.
- Keep payments on-platform via Razorpay to maintain escrow guarantee.
- Disputed orders or broken deliverables can be reported directly to campus arbiters via [Report a Problem](/report-problem) or through [Contact Support](/contact).
- Campus moderation reviews reports within 24 hours.`,
    route: '/report-problem',
    badge: 'Support & Trust',
  },
];

/**
 * Intelligent Keyword & Semantic Scoring Retriever
 * Finds the top most relevant knowledge snippets based on user query
 */
export function retrieveRelevantKnowledge(query: string, maxItems: number = 3): KnowledgeItem[] {
  const normalizedQuery = query.toLowerCase();
  const queryTokens = normalizedQuery
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2);

  const scored = AMPLOFY_KNOWLEDGE_BASE.map((item) => {
    let score = 0;

    // Check title match
    const titleLower = item.title.toLowerCase();
    for (const token of queryTokens) {
      if (titleLower.includes(token)) score += 5;
    }

    // Check keywords match
    for (const kw of item.keywords) {
      const kwLower = kw.toLowerCase();
      if (normalizedQuery.includes(kwLower)) {
        score += 8;
      } else {
        for (const token of queryTokens) {
          if (kwLower.includes(token)) score += 3;
        }
      }
    }

    // Check content match
    const contentLower = item.content.toLowerCase();
    for (const token of queryTokens) {
      if (contentLower.includes(token)) score += 1;
    }

    return { item, score };
  });

  scored.sort((a, b) => b.score - a.score);

  // Return top scoring items above threshold
  return scored
    .filter((s) => s.score > 2)
    .slice(0, maxItems)
    .map((s) => s.item);
}
