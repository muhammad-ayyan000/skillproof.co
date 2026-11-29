import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL("https://skiillproof.com"),
  title: "SkillProof — Don't Just Claim a Skill. Prove It.",
  description:
    "SkillProof is a trust and verification platform designed to help professionals prove their real skills through evidence, practical assessments, projects, and verified results.",
  keywords: [
    "skill verification",
    "developer proof",
    "technical portfolio",
    "evidence-based hiring",
    "verified skills",
    "verifiable credentials",
    "SkillProof",
    "skiillproof.com",
  ],
  authors: [{ name: "SkillProof", url: "https://skiillproof.com" }],
  creator: "SkillProof",
  alternates: {
    canonical: "https://skiillproof.com",
  },
  openGraph: {
    title: "SkillProof — Don't Just Claim a Skill. Prove It.",
    description:
      "SkillProof is a trust and verification platform designed to help professionals prove their real skills through evidence, practical assessments, projects, and verified results.",
    url: "https://skiillproof.com",
    siteName: "SkillProof",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "SkillProof — Don't Just Claim a Skill. Prove It.",
    description:
      "SkillProof is a trust and verification platform designed to help professionals prove their real skills through evidence, practical assessments, projects, and verified results.",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){
              try {
                var theme = localStorage.getItem('skillproof-theme');
                var supportDarkMode = window.matchMedia('(prefers-color-scheme: dark)').matches;
                if (theme === 'dark' || (!theme && supportDarkMode) || (theme === 'system' && supportDarkMode)) {
                  document.documentElement.classList.add('dark');
                } else {
                  document.documentElement.classList.remove('dark');
                }
              } catch (e) {}
            })()`,
          }}
        />
      </head>
      <body className="min-h-screen bg-slate-50 font-sans antialiased text-slate-900 selection:bg-indigo-500 selection:text-white dark:bg-slate-950 dark:text-slate-100">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
