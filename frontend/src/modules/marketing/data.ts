import type { IconName } from "@/components/icons/icons";

/** Everything the marketing pages say, as data, so the sections stay presentational. */

export type StageKey = "write" | "breakdown" | "visualize" | "plan" | "shoot";
export type MockupId = "screenplay" | "av" | "docs" | "tagger" | "stripboard" | "reports" | "moodboard" | "shotlist" | "storyboard" | "contacts" | "calendar" | "tasks" | "callsheet" | "distribution" | "analytics";

export type SubFeature = { id: MockupId; label: string };
export type Stage = {
  key: StageKey;
  name: string;
  icon: IconName;
  accent: string;
  tint: string;
  title: string;
  lead: string;
  body: string;
  href: string;
  subs: SubFeature[];
};

export const STAGES: Stage[] = [
  {
    key: "write",
    name: "Write",
    icon: "screenplay",
    accent: "#f59e0b",
    tint: "#fef3dc",
    title: "Write it once, in the format crews expect",
    lead: "A page-accurate screenplay editor, two-column AV scripts and simple documents live side by side.",
    body: "Autosave, revisions and locked pages keep everyone on the same draft. Comments and tasks attach to any scene, so feedback never gets lost in email.",
    href: "/sign-up",
    subs: [
      { id: "screenplay", label: "Screenplay" },
      { id: "av", label: "AV Scripts" },
      { id: "docs", label: "Docs" },
    ],
  },
  {
    key: "breakdown",
    name: "Breakdown",
    icon: "breakdown",
    accent: "#0ea5e9",
    tint: "#def2fd",
    title: "Tag every element once, use it everywhere",
    lead: "Select a line, tag it as cast, a prop, a costume or an effect, and it flows to every department.",
    body: "Suggestions are always reviewed before anything is saved. The stripboard and the reports update as the script changes, with warnings when a change affects a scene you have already planned.",
    href: "/sign-up",
    subs: [
      { id: "tagger", label: "Element Tagger" },
      { id: "stripboard", label: "Stripboards" },
      { id: "reports", label: "Reports" },
    ],
  },
  {
    key: "visualize",
    name: "Visualize",
    icon: "storyboardFrame",
    accent: "#8b5cf6",
    tint: "#eee7fe",
    title: "See the film before you shoot it",
    lead: "Mood boards set the look, shot lists set the plan and storyboards show every frame.",
    body: "Every shot is tied to its scene, so when the script moves the pictures follow. Share a board with a client through a private link.",
    href: "/sign-up",
    subs: [
      { id: "moodboard", label: "Mood Boards" },
      { id: "shotlist", label: "Shot Lists" },
      { id: "storyboard", label: "Storyboards" },
    ],
  },
  {
    key: "plan",
    name: "Plan",
    icon: "schedule",
    accent: "#10b981",
    tint: "#dcf6ec",
    title: "A schedule that warns you before the shoot does",
    lead: "Keep contacts, the calendar and the task board next to the stripboard they depend on.",
    body: "Cast availability, locations and tasks share one set of records. Change a shooting day and everyone who is affected sees it.",
    href: "/sign-up",
    subs: [
      { id: "contacts", label: "Contacts" },
      { id: "calendar", label: "Calendar" },
      { id: "tasks", label: "Task Board" },
    ],
  },
  {
    key: "shoot",
    name: "Shoot",
    icon: "clapperboard",
    accent: "#f43f5e",
    tint: "#fde3e8",
    title: "Call sheets that build themselves",
    lead: "Generate a call sheet from the schedule, send it, and watch confirmations come in.",
    body: "Cast and crew open it on a phone from a private link. On set, mark scenes shot and see the day against the plan.",
    href: "/sign-up",
    subs: [
      { id: "callsheet", label: "Call Sheets" },
      { id: "distribution", label: "Distribution" },
      { id: "analytics", label: "Analytics" },
    ],
  },
];

/** Fictional production companies, shown in grey. */
export const LOGOS = ["Northlight", "Paper Kite", "Harbor & Vale", "Quiet Engine", "Longwave", "Marrow Films"];

export const TESTIMONIAL = {
  quote: "Placeholder quote: replace this with a real customer's words once you have permission to use them.",
  name: "Customer name",
  role: "Role, Production company",
};

export type Plan = { name: string; blurb: string; monthly: number | null; yearly: number | null; cta: string; features: string[]; featured?: boolean };

/** Placeholder plans and prices: replace before launch. */
export const PLANS: Plan[] = [
  { name: "Starter", blurb: "For one writer or a small short.", monthly: 0, yearly: 0, cta: "Start free", features: ["1 active project", "Screenplay, AV scripts and docs", "Breakdown and stripboard", "Up to 3 team members"] },
  { name: "Team", blurb: "For a production company running a few projects.", monthly: 29, yearly: 24, cta: "Start free trial", featured: true, features: ["Unlimited projects", "Storyboards, shot lists and mood boards", "Call sheets and distribution", "Up to 15 team members", "Budget and reports"] },
  { name: "Studio", blurb: "For studios and agencies with many productions.", monthly: 79, yearly: 66, cta: "Contact us", features: ["Everything in Team", "Unlimited team members", "Post-production review and approvals", "Roles and audit history", "Priority support"] },
];

export const FAQ = [
  { q: "Is there a free plan?", a: "Yes. The Starter plan is free for one active project. These plans are placeholders while the product is in development." },
  { q: "Can I invite people who are not on my team?", a: "Cast and crew can open a call sheet from a private link without an account. Collaborators who edit need an account and a role." },
  { q: "Can I import my screenplay?", a: "Yes. Import Fountain files or paste text, and export back to Fountain or PDF." },
  { q: "Where is my data stored?", a: "Records are stored in PostgreSQL and files in object storage, private by default, and shared only through signed links." },
  { q: "Can I cancel any time?", a: "Plans are placeholders for now. Billing is not connected yet, so there is nothing to cancel." },
];

export type FooterColumn = { title: string; links: { label: string; href: string }[] };
export const FOOTER: FooterColumn[] = [
  { title: "Product", links: [{ label: "Write", href: "/#write" }, { label: "Breakdown", href: "/#breakdown" }, { label: "Visualize", href: "/#visualize" }, { label: "Plan", href: "/#plan" }, { label: "Shoot", href: "/#shoot" }] },
  { title: "Company", links: [{ label: "Pricing", href: "/pricing" }, { label: "Sign up", href: "/sign-up" }, { label: "Log in", href: "/sign-in" }] },
  { title: "Resources", links: [{ label: "Pricing questions", href: "/pricing#faq" }, { label: "Reset password", href: "/forgot-password" }] },
];
