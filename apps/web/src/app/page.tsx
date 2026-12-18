import Link from "next/link";
import {
  Award,
  BarChart3,
  Cpu,
  FlaskConical,
  Mic,
  ShieldCheck,
} from "lucide-react";

export default function HomePage() {
  const pillars = [
    {
      icon: <FlaskConical className="h-5 w-5 text-teal-700" />,
      title: "Enterprise Multi-Tenant LIMS",
      desc: "Chain of custody, barcodes/QR, configurable workflows, equipment calibration, and immutable PDF certificates.",
    },
    {
      icon: <Cpu className="h-5 w-5 text-teal-700" />,
      title: "Deterministic Scientific Intelligence",
      desc: "Versioned reference standards (DR&SS, WHO/ZINWA, ISO, Codex), method compatibility checks, and NVIDIA Nemotron RAG.",
    },
    {
      icon: <Mic className="h-5 w-5 text-teal-700" />,
      title: "Multilingual Voice AI",
      desc: "NVIDIA Parakeet ASR & Magpie TTS for supported languages plus reviewed Shona, Ndebele, and Swahili lab terminology adapters.",
    },
    {
      icon: <BarChart3 className="h-5 w-5 text-teal-700" />,
      title: "CEO & Financial Intelligence",
      desc: "Live PostgreSQL KPIs for revenue, turnaround times, overdue tests, QC compliance, and Paynow/EcoCash/Stripe sandbox billing.",
    },
    {
      icon: <Award className="h-5 w-5 text-teal-700" />,
      title: "ISO/IEC 17025 QMS Workflows",
      desc: "SOP document control, Westgard QC runs, NCR/CAPA, risk register, internal/external audits, and staff competency tracking.",
    },
    {
      icon: <ShieldCheck className="h-5 w-5 text-teal-700" />,
      title: "Strict NVIDIA-Only Guardrails",
      desc: "Zero OpenAI dependencies. NeMo Guardrails prompt-injection protection, tenant isolation, MFA, and human approval gates.",
    },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-600 text-lg font-bold text-white">
            L
          </div>
          <div>
            <span className="text-lg font-bold tracking-tight text-white">LOUISA</span>
            <p className="text-xs text-teal-300">
              AI Laboratory Intelligence & Management Platform
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/verify/check"
            className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-200 hover:bg-slate-900"
          >
            Verify Certificate QR
          </Link>
          <Link
            href="/login"
            className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500"
          >
            Laboratory Sign In
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-14">
        <div className="max-w-3xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-teal-700/60 bg-teal-950/60 px-3 py-1 text-xs font-medium text-teal-300">
            Built for Zimbabwe, SADC & Global Scientific Laboratories · Powered by NVIDIA AI
          </span>
          <h1 className="mt-5 text-4xl font-bold tracking-tight text-white sm:text-5xl">
            Scientific precision, voice intelligence, and ISO-grade laboratory operations.
          </h1>
          <p className="mt-4 text-base text-slate-300">
            Louisa unifies multi-tenant LIMS workflows, deterministic scientific interpretation,
            Soil, Food Safety, Water, and Biotech modules, ISO/IEC 17025 QMS, executive
            intelligence, and a client portal under strict human-in-the-loop governance.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              href="/login"
              className="rounded-lg bg-teal-600 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-500"
            >
              Launch Laboratory Workspace
            </Link>
            <Link
              href="/verify/check"
              className="rounded-lg border border-slate-700 px-5 py-3 text-sm font-semibold text-slate-200 hover:bg-slate-900"
            >
              Verify Released Report
            </Link>
          </div>
        </div>

        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {pillars.map((p) => (
            <div
              key={p.title}
              className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6"
            >
              <div className="mb-3 inline-flex rounded-lg bg-teal-950/80 p-2.5">
                {p.icon}
              </div>
              <h2 className="text-base font-semibold text-white">{p.title}</h2>
              <p className="mt-2 text-sm text-slate-400">{p.desc}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
