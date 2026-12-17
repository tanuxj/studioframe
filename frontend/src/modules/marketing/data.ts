export type FooterColumn = {
  title: string;
  links: { label: string; href: string }[];
};
export const FOOTER: FooterColumn[] = [
  {
    title: "Product",
    links: [
      { label: "Write", href: "/#write" },
      { label: "Breakdown", href: "/#breakdown" },
      { label: "Visualize", href: "/#visualize" },
      { label: "Plan", href: "/#plan" },
      { label: "Shoot", href: "/#shoot" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "Pricing", href: "/pricing" },
      { label: "Sign up", href: "/sign-up" },
      { label: "Log in", href: "/sign-in" },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Getting started", href: "/#faq" },
      { label: "Reset password", href: "/forgot-password" },
    ],
  },
];
