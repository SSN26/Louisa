"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Award,
  BarChart3,
  Beaker,
  Building2,
  Cpu,
  DollarSign,
  FlaskConical,
  Globe2,
  LogOut,
  Mic,
  ShieldCheck,
  Users,
  Wrench,
} from "lucide-react";
import { roleHasPermission, type Permission } from "@louisa/shared";
import { apiFetch, clearSession, getStoredUser, type LouisaUser } from "@/lib/api";
import { Badge, Button } from "@/components/ui/primitives";
import { VoiceAssistant } from "@/components/voice/VoiceAssistant";

interface NavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
  perm?: Permission;
  roles?: string[];
}

const NAV_ITEMS: NavItem[] = [
  { href: "/workspace", label: "LIMS Workflow & Samples", icon: <FlaskConical className="h-4 w-4" />, perm: "sample:view" },
  { href: "/workspace/scientific-ai", label: "NVIDIA Scientific AI & RAG", icon: <Cpu className="h-4 w-4" />, perm: "ai:use_assistant" },
  { href: "/workspace/modules", label: "Specialised Lab Modules", icon: <Beaker className="h-4 w-4" />, perm: "sample:view" },
  { href: "/workspace/equipment", label: "Equipment & Reagents", icon: <Wrench className="h-4 w-4" />, perm: "sample:view" },
  { href: "/workspace/ceo", label: "CEO Executive Intelligence", icon: <BarChart3 className="h-4 w-4" />, perm: "ceo:view_dashboard" },
  { href: "/workspace/qms", label: "QMS & ISO/IEC 17025", icon: <Award className="h-4 w-4" />, perm: "qms:view" },
  { href: "/workspace/finance", label: "Finance & Invoicing", icon: <DollarSign className="h-4 w-4" />, perm: "finance:view_reports" },
  { href: "/workspace/client-portal", label: "Client Portal", icon: <Users className="h-4 w-4" />, roles: ["CLIENT"] },
  { href: "/workspace/saas-admin", label: "SaaS Platform Admin", icon: <Building2 className="h-4 w-4" />, perm: "platform:manage_tenants" },
];

export function LouisaShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<LouisaUser | null>(null);
  const [voiceOpen, setVoiceOpen] = useState(false);

  useEffect(() => {
    const stored = getStoredUser();
    if (!stored) {
      router.replace("/login");
      return;
    }
    setUser(stored);
    apiFetch<{ user: LouisaUser }>("/api/v1/auth/me")
      .then((res) => {
        if (res?.user) setUser(res.user);
      })
      .catch(() => {
        clearSession();
        router.replace("/login");
      });
  }, [router]);

  const handleLogout = async () => {
    try {
      await apiFetch("/api/v1/auth/logout", { method: "POST" });
    } catch {
      // ignore
    }
    clearSession();
    router.push("/login");
  };

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600">
        Verifying Louisa laboratory session...
      </div>
    );
  }

  const visibleNav = NAV_ITEMS.filter((item) => {
    if (item.roles && !item.roles.includes(user.role) && user.role !== "SUPER_ADMIN") {
      return false;
    }
    if (item.perm && !roleHasPermission(user.role, item.perm)) {
      return false;
    }
    return true;
  });

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Sidebar */}
      <aside className="hidden w-68 flex-col border-r border-slate-200 bg-slate-950 text-slate-100 lg:flex">
        <div className="border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-600 font-bold text-white">
              L
            </div>
            <div>
              <p className="text-sm font-semibold tracking-tight text-white">LOUISA</p>
              <p className="text-[11px] text-teal-300">NVIDIA AI Lab Intelligence</p>
            </div>
          </div>
          {user.tenant && (
            <div className="mt-3 rounded-lg bg-slate-900 px-3 py-2 text-xs text-slate-300">
              <p className="font-medium text-white truncate">{user.tenant.name}</p>
              <p className="text-[11px] text-slate-400">
                {user.tenant.code} · {user.tenant.primaryDiscipline}
              </p>
            </div>
          )}
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {visibleNav.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-teal-700 text-white"
                    : "text-slate-300 hover:bg-slate-900 hover:text-white"
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-800 p-4 text-xs">
          <div className="mb-3 flex items-center gap-2 text-emerald-400">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>NVIDIA NIM Only · Zero OpenAI</span>
          </div>
          <p className="font-medium text-white">{user.fullName}</p>
          <p className="text-slate-400">{user.role}</p>
          <Button
            variant="ghost"
            onClick={handleLogout}
            className="mt-3 w-full justify-start text-slate-300 hover:bg-slate-900 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex flex-1 flex-col">
        <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3">
          <div className="flex items-center gap-3">
            <Activity className="h-5 w-5 text-teal-700" />
            <div>
              <h1 className="text-sm font-semibold text-slate-900">
                {user.tenant?.name || "Louisa SaaS Control Plane"}
              </h1>
              <p className="text-xs text-slate-500">
                Signed in as {user.fullName} ({user.role})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Badge tone="teal">
              <Globe2 className="h-3 w-3" />
              Lang: {user.preferredLanguage.toUpperCase()}
            </Badge>
            <Button
              variant={voiceOpen ? "primary" : "secondary"}
              onClick={() => setVoiceOpen((v) => !v)}
            >
              <Mic className="h-4 w-4" />
              {voiceOpen ? "Hide Voice AI" : "Louisa Voice AI"}
            </Button>
          </div>
        </header>

        <main className="flex-1 p-5 lg:p-7">
          {voiceOpen && (
            <div className="mb-6">
              <VoiceAssistant
                user={user}
                onClose={() => setVoiceOpen(false)}
              />
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
