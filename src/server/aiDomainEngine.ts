// ========================================================
// AMPLOFY AI SHARED DOMAIN INTELLIGENCE ENGINE
// Browser-safe knowledge & guidance responder used by both
// the Vite dev API middleware and production static fallback.
// ========================================================

import { retrieveRelevantKnowledge, type KnowledgeItem, AMPLOFY_KNOWLEDGE_BASE } from './aiKnowledgeBase';

export interface DomainPromptCategory {
  title: string;
  prompts: string[];
}

export const SUGGESTED_PROMPT_CATEGORIES: DomainPromptCategory[] = [
  {
    title: 'First-Time & Onboarding',
    prompts: [
      'I am using Amplofy for the first time. Guide me.',
      'How do I create an account and sign up?',
      'How do I log in and access my dashboard?',
    ],
  },
  {
    title: 'Marketplace & Gigs',
    prompts: [
      'What freelance services can I hire student talent for?',
      'How does the 0% platform fee policy work on Amplofy?',
      'How do I post my design and development services?',
    ],
  },
  {
    title: 'Campus Startups & Collabs',
    prompts: [
      'Show me trending student startups like TechNexus Labs.',
      'How do I find a technical co-founder on Looking For?',
      'How can I register my student venture in the directory?',
    ],
  },
  {
    title: 'Orders & Escrow Protection',
    prompts: [
      'How does milestone escrow protect my payment?',
      'Can I pay using UPI apps like Google Pay or PhonePe?',
      'What should I do if an order delivery requires revisions?',
    ],
  },
  {
    title: 'Student Trust & Verification',
    prompts: [
      'How do I verify my college email and get the Verified badge?',
      'What are the campus community safety guidelines?',
    ],
  },
];

export function generateDomainAnswer(
  userQuery: string,
  retrievedItems: KnowledgeItem[] = retrieveRelevantKnowledge(userQuery, 3)
): {
  text: string;
  sources: Array<{ title: string; url: string; badge: string }>;
  suggestedActions: Array<{ label: string; action: string; url?: string }>;
} {
  const q = userQuery.toLowerCase();

  const sources = retrievedItems.map((item) => ({
    title: item.title,
    url: item.route || '/services',
    badge: item.badge || 'Amplofy Docs',
  }));

  if (
    q.includes('login') ||
    q.includes('log in') ||
    q.includes('signin') ||
    q.includes('sign in') ||
    q.includes('password')
  ) {
    return {
      text: `### How to Log In to Amplofy 🔐

Logging in to your account takes just a few seconds:

1. **Navigate to the Login Page:** Click **[Sign In](/signin)** or use the "Log in" button in the top navigation bar.
2. **Enter Your Registered Email:** Use your college email (\`.edu\`) or the personal email address linked to your account.
3. **Enter Your Password:** Enter your secure password.
4. **Click "Sign In to Amplofy":** You will be instantly redirected to your personalized campus dashboard.

#### Forgot Password?
If you cannot remember your password, click **"Forgot password?"** on the **[Sign In page](/signin)**. Enter your email to receive an instant secure reset link.

> 🔒 **Security Notice:** Never enter or share your password, OTP, or credentials inside the chat. Amplofy staff will never ask for your password.`,
      sources: [{ title: 'Sign In Guide', url: '/signin', badge: 'Authentication' }],
      suggestedActions: [
        { label: 'Go to Sign In', action: 'navigate', url: '/signin' },
        { label: 'Create New Account', action: 'navigate', url: '/join' },
      ],
    };
  }

  if (
    q.includes('signup') ||
    q.includes('sign up') ||
    q.includes('register') ||
    q.includes('create account') ||
    q.includes('join') ||
    q.includes('account open') ||
    q.includes('account kaise')
  ) {
    return {
      text: `### How to Sign Up & Create an Account 🎓

Joining Amplofy gives you instant access to verified campus freelancers, student startups, and collaboration opportunities:

1. **Visit the Registration Page:** Go to **[Join Amplofy](/join)** or select "Join" in the top navigation bar.
2. **Fill in Your Details:**
   - **Full Name:** Your real name as known on campus.
   - **Email:** Your university email (\`.edu\`) or personal email.
   - **Password:** Choose a secure password (minimum 6 characters).
3. **Select Your Primary Mode:**
   - **Campus Buyer:** If you are looking to hire student talent, book gigs, or sponsor student ventures.
   - **Startup Founder / Seller:** If you want to post freelance services, list your startup, and recruit team members.
4. **Submit:** Click "Create Free Account".
5. **Get Verified:** Head to **[Campus Verification](/verify)** to upload your student ID and unlock the Verified Shield badge!`,
      sources: [{ title: 'Join Amplofy', url: '/join', badge: 'Registration' }],
      suggestedActions: [
        { label: 'Register Now', action: 'navigate', url: '/join' },
        { label: 'Campus Verification', action: 'navigate', url: '/verify' },
      ],
    };
  }

  if (
    q.includes('first time') ||
    q.includes('guide me') ||
    q.includes('new user') ||
    q.includes('how to use') ||
    q.includes('get started') ||
    q.includes('getting started') ||
    q.includes('where to start') ||
    q.includes('tour') ||
    q.includes('kaise use')
  ) {
    return {
      text: `### Welcome to Amplofy — First-Time Visitor Guide 🚀

Amplofy is the dedicated marketplace and collaboration network built specifically for **university students, student startups, and campus creatives**.

Here is how you can get started right away:

#### 1. Explore What Peers Are Building:
- **[Services Marketplace](/services):** Browse freelance student developers, Figma UI/UX designers, pitch deck creators, and STEM tutors. All gigs have **0% platform fee**.
- **[Startups Directory](/startups):** Discover active student companies across campus ventures.
- **[Looking For Hub](/looking-for):** Explore open co-founder and internship roles with equity or stipends.

#### 2. How Orders & Payments Work:
Payments are verified server-side and protected in **Escrow**. When you hire a specialist, your payment is secured until you review and sign off on the deliverable.

#### 3. Ready to participate?
- Looking to hire? **[Browse Services](/services)** or **[Sign In](/signin)**.
- Have a skill or startup? **[Post a Service](/sell)** or **[Register Your Startup](/startups)**!`,
      sources: [{ title: 'Onboarding Guide', url: '/about', badge: 'Getting Started' }],
      suggestedActions: [
        { label: 'Browse Services', action: 'navigate', url: '/services' },
        { label: 'Campus Startups', action: 'navigate', url: '/startups' },
        { label: 'Create Account', action: 'navigate', url: '/join' },
      ],
    };
  }

  if (
    q.includes('dashboard') ||
    q.includes('command center') ||
    q.includes('where is my dashboard') ||
    q.includes('analytics')
  ) {
    return {
      text: `### Navigating Your Amplofy Dashboard 📊

Your **[Dashboard](/dashboard)** is your command center on Amplofy. It seamlessly adapts based on your active mode:

#### In Founder / Seller Mode:
- **Revenue Flow:** Real-time earnings charts, live order volumes, and fee calculations.
- **My Listings:** Manage active service offerings, slot capacities, or pause/out-of-stock toggles.
- **Venture Analytics:** Conversion rates, average quote scopes, and client retention.
- **Team & Startups:** Manage your registered campus ventures and team members.

#### In Buyer Mode:
- **Active Orders:** Track current milestone progress and deliverables from student founders.
- **Collab Pitches:** View applications and pitches you've submitted on the Looking For board.
- **Total Invested:** Overview of payments secured in milestone escrow.

> 💡 **Tip:** Use the mode switcher in the top navigation bar at any time to toggle between **Founder Mode** and **Buyer Mode**!`,
      sources: [{ title: 'Dashboard Overview', url: '/dashboard', badge: 'Command Center' }],
      suggestedActions: [
        { label: 'Open Dashboard', action: 'navigate', url: '/dashboard' },
        { label: 'View Orders', action: 'navigate', url: '/orders' },
      ],
    };
  }

  if (
    q.includes('profile') ||
    q.includes('settings') ||
    q.includes('update profile') ||
    q.includes('edit bio') ||
    q.includes('theme') ||
    q.includes('dark mode')
  ) {
    return {
      text: `### Profile & Account Settings ⚙️

You can customize your campus identity and application preferences in a few clicks:

1. **Edit Profile Information:** Head to **[Settings](/settings)** or view your **[Public Profile](/profile)** to update:
   - Display name, bio, and department/course of study.
   - Campus and college affiliation.
   - Contact links: WhatsApp, Instagram, and personal portfolio.
2. **Appearance & Themes:**
   - Switch between **Light Mode**, **Dark Mode**, or **System Theme** using the Theme Toggle in the top navigation bar or under Settings > Appearance.
3. **Student Verification:**
   - Add your university email or ID card at **[Campus Verification](/verify)** to earn the Verified Student Shield!`,
      sources: [{ title: 'Account Settings', url: '/settings', badge: 'Profile' }],
      suggestedActions: [
        { label: 'Open Settings', action: 'navigate', url: '/settings' },
        { label: 'View My Profile', action: 'navigate', url: '/profile' },
      ],
    };
  }

  if (
    q.includes('dispute') ||
    q.includes('support') ||
    q.includes('report') ||
    q.includes('problem') ||
    q.includes('issue') ||
    q.includes('complaint') ||
    q.includes('help')
  ) {
    return {
      text: `### Support & Dispute Resolution 🛡️

We are dedicated to maintaining a trustworthy, collaborative campus community:

#### Having an issue with an order?
1. **Cancellation & Delay Windows:** Buyers can cancel undelivered orders within **5 minutes** for an automatic full refund. Sellers have **5 hours** after accepting to delay or cancel cleanly.
2. **Raise a Dispute:** If deliverables violate specifications or a seller misses the deadline, click **Raise Dispute** on your **[Order Details](/orders)** page or submit a ticket at **[Report a Problem](/report-problem)**.
3. **Escrow Protection:** Opening a dispute immediately freezes escrow settlement until resolved.

#### Help Center & Policies:
Visit our **[Help Center](/help)**, **[Contact Support](/contact)**, or **[Safety Center](/safety)** for full policies.`,
      sources: [{ title: 'Orders & Disputes Help', url: '/help', badge: 'Support' }],
      suggestedActions: [
        { label: 'Open Help Center', action: 'navigate', url: '/help' },
        { label: 'View Orders', action: 'navigate', url: '/orders' },
      ],
    };
  }

  if (q.includes('start') || q.includes('what is amplofy') || q.includes('how does it work') || q.includes('overview')) {
    return {
      text: `### Welcome to **Amplofy** — The Collegiate Startup & Talent Ecosystem! 🚀

Amplofy is designed specifically for **university students, collegiate founders, and campus creatives**. Unlike generic freelance platforms that take up to 20% of your earnings, Amplofy operates on a **0% platform commission** model.

#### Core Pillars:
1. **[Services Marketplace](/services)**: Hire verified student developers, designers, video editors, and tutors across 14+ high-demand campus categories.
2. **[Campus Startups Directory](/startups)**: Discover vetted student-founded companies and venture teams.
3. **[Looking For Hub](/looking-for)**: Find co-founders, UI engineers, and interns with equity or stipend arrangements.
4. **[Server-Verified Escrow Orders](/orders)**: Seamless checkout with UPI, QR, cards, and netbanking. Notes are end-to-end encrypted and funds stay protected in escrow until delivery approval.`,
      sources: sources.length ? sources : [{ title: 'About Amplofy', url: '/about', badge: 'Overview' }],
      suggestedActions: [
        { label: 'Explore Services', action: 'navigate', url: '/services' },
        { label: 'View Campus Startups', action: 'navigate', url: '/startups' },
        { label: 'Verify College ID', action: 'navigate', url: '/verify' },
      ],
    };
  }

  if (q.includes('fee') || q.includes('commission') || q.includes('pricing') || q.includes('cost') || q.includes('cut')) {
    return {
      text: `### Amplofy's **0% Platform Commission** Policy 💎

At Amplofy, we believe student talent and collegiate founders should keep their hard-earned money.

- **Platform Commission:** **0%**. We take **no commission cut** from your student freelance earnings.
- **Payment Processing:** Transactions are verified server-side in INR (₹) via our payment gateway at standard banking fees with zero platform markup.
- **Tier Packages:** Sellers can set their own Starter, Standard, and Pro tiers with independent pricing.`,
      sources: [{ title: '0% Platform Fee Policy', url: '/services', badge: 'Pricing' }],
      suggestedActions: [
        { label: 'Post a Service', action: 'navigate', url: '/sell' },
        { label: 'Browse Freelance Gigs', action: 'navigate', url: '/services' },
      ],
    };
  }

  if (q.includes('pay') || q.includes('razorpay') || q.includes('escrow') || q.includes('upi') || q.includes('order')) {
    return {
      text: `### Escrow & Payment Protection 🛡️

All transactions on Amplofy are verified server-side and recorded in INR (₹):

#### Supported Payment Modes:
- **Instant UPI / QR:** Google Pay, PhonePe, Paytm, and BHIM
- **Cards & NetBanking:** Major debit/credit cards and Indian netbanking
- **Milestone Escrow:** Funds are held securely in escrow until delivery is approved (or auto-completed after 5 days if no dispute is raised).
- **Receipts:** Every verified payment gets a unique receipt number (\`AMP-YYYYMMDD-XXXXXX\`).`,
      sources: [{ title: 'Orders & Escrow Guide', url: '/help', badge: 'Payments' }],
      suggestedActions: [
        { label: 'View My Orders', action: 'navigate', url: '/orders' },
        { label: 'Help Center', action: 'navigate', url: '/help' },
      ],
    };
  }

  if (q.includes('startup') || q.includes('founder') || q.includes('venture')) {
    return {
      text: `### Collegiate Startups on Amplofy 🚀

Amplofy features active student ventures across engineering, design, tutoring, media, and campus operations.

**Want to list your startup?**
Switch to Founder mode or visit **[Startups Directory](/startups)** to publish your venture, team size, logo, payment channels, and client offerings!`,
      sources: [{ title: 'Startups Directory', url: '/startups', badge: 'Startups' }],
      suggestedActions: [
        { label: 'Browse All Startups', action: 'navigate', url: '/startups' },
        { label: 'Find Co-founders', action: 'navigate', url: '/looking-for' },
      ],
    };
  }

  if (q.includes('collab') || q.includes('looking for') || q.includes('co-founder') || q.includes('cofounder') || q.includes('team') || q.includes('intern')) {
    return {
      text: `### "Looking For" Collaboration Hub 🤝

Building a venture requires a stellar cross-disciplinary team. Amplofy's **[Looking For](/looking-for)** hub connects student founders with collaborators:

- **Technical Co-founders & Fullstack Engineers**
- **UI/UX Designers & Figma Prototypers**
- **Growth Marketers & Campus Brand Ambassadors**
- **Hardware & Embedded Systems Engineers**

You can pitch founders directly with transparent compensation models (Equity, Monthly Stipend, Revenue Share, or Paid Milestones).`,
      sources: [{ title: 'Collaboration Hub', url: '/looking-for', badge: 'Recruitment' }],
      suggestedActions: [
        { label: 'View Open Roles', action: 'navigate', url: '/looking-for' },
      ],
    };
  }

  if (q.includes('verify') || q.includes('badge') || q.includes('id') || q.includes('college email')) {
    return {
      text: `### Student ID & Campus Verification 🎓

Building a safe, high-trust collegiate marketplace is our top priority.

1. Head over to **[Campus Verification](/verify)**.
2. Enter your university email address (\`.edu\` or registered campus domain) or upload your student ID card.
3. Unlock the **Verified Student Shield** badge on your profile and service listings!`,
      sources: [{ title: 'Verification Center', url: '/verify', badge: 'Trust & Safety' }],
      suggestedActions: [
        { label: 'Start Verification', action: 'navigate', url: '/verify' },
        { label: 'Safety Guidelines', action: 'navigate', url: '/safety' },
      ],
    };
  }

  if (q.includes('sell') || q.includes('post') || q.includes('gig') || q.includes('freelance') || q.includes('earn')) {
    return {
      text: `### How to Post and Sell Services on Amplofy 💼

Turn your campus expertise into reliable income with 0% platform deductions:

1. **Click [Post Service](/sell)** in the navigation bar (switch to Founder Mode if prompted).
2. **Select Category:** Choose from 14 startup & freelance domains.
3. **Configure Tier Packages:** Basic, Standard, and Pro tiers with independent pricing in ₹.
4. **Publish:** Your gig goes live immediately, complete with stock/slot management in your **[Dashboard](/dashboard)**!`,
      sources: [{ title: 'Seller Guide', url: '/sell', badge: 'Selling' }],
      suggestedActions: [
        { label: 'Create a Listing', action: 'navigate', url: '/sell' },
        { label: 'Open Dashboard', action: 'navigate', url: '/dashboard' },
      ],
    };
  }

  const topKnowledge = retrievedItems[0] || AMPLOFY_KNOWLEDGE_BASE[0];
  return {
    text: `### Amplofy Assistant Response

${topKnowledge.content}

#### Quick Recommendations:
- Check out **[Services Marketplace](/services)** for student freelancers and verified agencies.
- Explore **[Startups Directory](/startups)** to connect with active student ventures.
- Visit **[Looking For Hub](/looking-for)** if you are looking to join or recruit for a startup team.
- Review **[Help Center](/help)** for escrow, cancellation windows, and dispute policies.`,
    sources: sources.length
      ? sources
      : [{ title: topKnowledge.title, url: topKnowledge.route || '/about', badge: topKnowledge.badge || 'Docs' }],
    suggestedActions: [
      { label: 'Explore Services', action: 'navigate', url: '/services' },
      { label: 'Startups Directory', action: 'navigate', url: '/startups' },
      { label: 'Escrow Orders', action: 'navigate', url: '/orders' },
    ],
  };
}
