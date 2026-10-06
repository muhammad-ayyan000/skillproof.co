import {
  Link2,
  FolderGit2,
  FileCheck2,
  Award,
} from "lucide-react";

export function HowItWorksSection() {
  const steps = [
    {
      step: "01",
      title: "Link Evidence & Work",
      description:
        "Connect platforms like GitHub or submit verified deliverables, architectural specs, and live production endpoints.",
      icon: Link2,
    },
    {
      step: "02",
      title: "Demonstrate Practical Competence",
      description:
        "Take focused, hands-on technical assessments to demonstrate real problem-solving capabilities.",
      icon: FileCheck2,
    },
    {
      step: "03",
      title: "Skill Verification Audit",
      description:
        "Artifacts, test results, and evidence are audited and mapped to explicit skill proficiencies.",
      icon: FolderGit2,
    },
    {
      step: "04",
      title: "Publish Verifiable Credentials",
      description:
        "Display certified badges and shareable verification URLs that recruiters and teams can inspect with full provenance.",
      icon: Award,
    },
  ];

  return (
    <section id="how-it-works" className="py-16 sm:py-24 bg-slate-50">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
            Process & Methodology
          </span>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            How SkillProof Works
          </h2>
          <p className="mt-4 text-base text-slate-600 leading-relaxed">
            A transparent four-step workflow designed to transform messy track records into evidence-backed, independently verifiable credentials.
          </p>
        </div>

        <div className="mt-14 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="relative rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs hover:border-slate-300 transition-colors flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-md">
                      {item.step}
                    </span>
                    <div className="p-2 rounded-xl bg-slate-100 text-slate-700">
                      <Icon className="h-5 w-5" />
                    </div>
                  </div>

                  <h3 className="mt-5 text-base font-semibold text-slate-900">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm text-slate-500 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
