"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { LOUISA_LANGUAGES } from "@louisa/shared";
import { apiFetch, saveSession } from "@/lib/api";
import { Button, Card } from "@/components/ui/primitives";
import { ShieldCheck } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [tenantSlug, setTenantSlug] = useState("harare-national-labs");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [mfaRequired, setMfaRequired] = useState(false);
  const [preferredLanguage, setPreferredLanguage] = useState("en");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<any>("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email,
          password,
          tenantSlug: tenantSlug.trim() || undefined,
          mfaCode: mfaRequired ? mfaCode : undefined,
        }),
      });
      if (res.mfaRequired) {
        setMfaRequired(true);
        setLoading(false);
        return;
      }
      const user = { ...res.user, preferredLanguage };
      saveSession(res.accessToken, user);
      if (user.role === "CLIENT") {
        router.push("/workspace/client-portal");
      } else if (user.role === "CEO_DIRECTOR") {
        router.push("/workspace/ceo");
      } else if (user.role === "SUPER_ADMIN") {
        router.push("/workspace/saas-admin");
      } else {
        router.push("/workspace");
      }
    } catch (err: any) {
      setError(err?.message || "Authentication failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10">
      <Card className="w-full max-w-md border-slate-800 bg-white p-7">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 font-bold text-white">
            L
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">Sign In to Louisa</h1>
            <p className="text-xs text-slate-500">
              Multi-Tenant NVIDIA AI Laboratory Platform
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Laboratory Workspace Slug (leave blank for Platform Super Admin)
            </label>
            <input
              value={tenantSlug}
              onChange={(e) => setTenantSlug(e.target.value)}
              placeholder="harare-national-labs"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Work Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="scientist@harareanalytical.co.zw"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          {mfaRequired && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                MFA Authenticator Code
              </label>
              <input
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                required
                placeholder="123456"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Preferred Language & Voice Interface
            </label>
            <select
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {LOUISA_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label} — {l.asrTier === "VERIFIED_NVIDIA_NIM" ? "Native NVIDIA NIM" : "Lab Adapter"}
                </option>
              ))}
            </select>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
              {error}
            </div>
          )}

          <Button type="submit" disabled={loading} className="w-full">
            {loading ? "Authenticating..." : "Sign In"}
          </Button>
        </form>

        <div className="mt-5 flex items-center gap-2 rounded-lg bg-slate-50 p-3 text-[11px] text-slate-600">
          <ShieldCheck className="h-4 w-4 shrink-0 text-teal-700" />
          <span>
            Role-based access control, tenant isolation, and audit logging enforced on every session.
          </span>
        </div>
      </Card>
    </div>
  );
}
