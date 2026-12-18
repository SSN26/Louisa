"use client";

import React, { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { Badge, Button, Card } from "@/components/ui/primitives";

export default function SaasAdminPage() {
  const [data, setData] = useState<any>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [code, setCode] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");

  const load = () => {
    apiFetch<any>("/api/v1/saas/overview")
      .then(setData)
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const createTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch("/api/v1/saas/tenants", {
      method: "POST",
      body: JSON.stringify({
        name,
        slug,
        code,
        primaryDiscipline: "GENERAL_MULTI",
        ownerEmail,
        ownerName: `${name} Owner`,
        ownerPassword,
      }),
    });
    setName("");
    setSlug("");
    setCode("");
    setOwnerEmail("");
    setOwnerPassword("");
    load();
  };

  if (!data) return <div className="text-sm text-slate-600">Loading SaaS Control Plane...</div>;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">
          Louisa Central SaaS Administrator Console
        </h2>
        <p className="text-sm text-slate-600">
          Multi-tenant laboratory registrations, subscriptions, AI token quotas, and platform analytics.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <Card><p className="text-xs text-slate-500">Total Labs</p><p className="text-xl font-bold">{data.metrics?.totalTenants}</p></Card>
        <Card><p className="text-xs text-slate-500">Active Labs</p><p className="text-xl font-bold text-emerald-700">{data.metrics?.activeTenants}</p></Card>
        <Card><p className="text-xs text-slate-500">MRR (USD)</p><p className="text-xl font-bold">${data.metrics?.mrrUsd}</p></Card>
        <Card><p className="text-xs text-slate-500">Platform Samples</p><p className="text-xl font-bold">{data.metrics?.totalSamplesAcrossPlatform}</p></Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <h3 className="mb-3 text-sm font-semibold text-slate-900">Provision Laboratory Tenant</h3>
          <form onSubmit={createTenant} className="space-y-2.5 text-xs">
            <input placeholder="Laboratory Name" value={name} onChange={(e) => setName(e.target.value)} required className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
            <input placeholder="Slug (e.g. bulawayo-water-lab)" value={slug} onChange={(e) => setSlug(e.target.value)} required className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
            <input placeholder="Code (e.g. BYO-LAB-02)" value={code} onChange={(e) => setCode(e.target.value)} required className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
            <input type="email" placeholder="Owner Email" value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} required className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
            <input type="password" placeholder="Initial Owner Password" value={ownerPassword} onChange={(e) => setOwnerPassword(e.target.value)} required className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
            <Button type="submit" className="w-full">Provision Tenant</Button>
          </form>
        </Card>

        <Card className="lg:col-span-2 space-y-2.5">
          <h3 className="text-sm font-semibold text-slate-900">Registered Laboratories</h3>
          {(data.tenants || []).map((t: any) => (
            <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-xs">
              <div>
                <p className="font-semibold">{t.name} ({t.code})</p>
                <p className="text-slate-500">Slug: {t.slug} · Samples: {t._count?.samples || 0} · Staff: {t._count?.users || 0}</p>
              </div>
              <Badge tone={t.isActive ? "emerald" : "red"}>{t.subscriptionStatus}</Badge>
            </div>
          ))}
        </Card>
      </div>
    </div>
  );
}
