"use client";

import React, { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { Badge, Button, Card } from "@/components/ui/primitives";

export default function FinancePage() {
  const [summary, setSummary] = useState<any>(null);
  const [clients, setClients] = useState<any[]>([]);
  const [clientOrgId, setClientOrgId] = useState("");
  const [description, setDescription] = useState("Comprehensive Soil Fertility Panel (SOIL-COMP-01)");
  const [unitPrice, setUnitPrice] = useState("45");

  const load = async () => {
    const [fRes, cRes] = await Promise.all([
      apiFetch<any>("/api/v1/finance/summary").catch(() => null),
      apiFetch<any>("/api/v1/lims/clients").catch(() => ({ clients: [] })),
    ]);
    setSummary(fRes);
    setClients(cRes.clients || []);
    if (!clientOrgId && cRes.clients?.[0]?.id) setClientOrgId(cRes.clients[0].id);
  };

  useEffect(() => {
    load();
  }, []);

  const createInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch("/api/v1/finance/invoices", {
      method: "POST",
      body: JSON.stringify({
        clientOrgId,
        departmentTag: "SOIL",
        dueDate: new Date(Date.now() + 14 * 86400_000).toISOString(),
        items: [{ description, quantity: 1, unitPrice: Number(unitPrice) }],
      }),
    });
    load();
  };

  const recordSandboxPayment = async (invoiceId: string, amount: number) => {
    await apiFetch(`/api/v1/finance/invoices/${invoiceId}/payments`, {
      method: "POST",
      body: JSON.stringify({ provider: "PAYNOW_ZW_SANDBOX", amount }),
    });
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">
          Financial Management, Invoicing & Sandbox Payments
        </h2>
        <p className="text-sm text-slate-600">
          Supports Paynow Zimbabwe, EcoCash, and Stripe sandbox adapters. Card details are never stored.
        </p>
      </div>

      {summary?.totals && (
        <div className="grid gap-4 sm:grid-cols-4">
          <Card>
            <p className="text-xs text-slate-500">Total Billed</p>
            <p className="text-xl font-bold">${summary.totals.totalBilledUsd}</p>
          </Card>
          <Card>
            <p className="text-xs text-slate-500">Collected</p>
            <p className="text-xl font-bold text-emerald-700">${summary.totals.totalCollectedUsd}</p>
          </Card>
          <Card>
            <p className="text-xs text-slate-500">Outstanding</p>
            <p className="text-xl font-bold text-amber-700">${summary.totals.outstandingUsd}</p>
          </Card>
          <Card>
            <p className="text-xs text-slate-500">Net Position</p>
            <p className="text-xl font-bold">${summary.totals.netOperatingPositionUsd}</p>
          </Card>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <h3 className="mb-3 text-sm font-semibold text-slate-900">Issue Client Invoice</h3>
          <form onSubmit={createInvoice} className="space-y-3 text-sm">
            <select
              value={clientOrgId}
              onChange={(e) => setClientOrgId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
            >
              {clients.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
            />
            <input
              type="number"
              value={unitPrice}
              onChange={(e) => setUnitPrice(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
            />
            <Button type="submit" className="w-full">Generate Invoice</Button>
          </form>
        </Card>

        <Card className="lg:col-span-2 space-y-2.5">
          <h3 className="text-sm font-semibold text-slate-900">Invoices & Receipts</h3>
          {(summary?.invoices || []).map((inv: any) => {
            const balance = Number((inv.totalAmount - inv.amountPaid).toFixed(2));
            return (
              <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-xs">
                <div>
                  <span className="font-semibold">{inv.invoiceNumber}</span> · {inv.clientOrg?.name} · Total: ${inv.totalAmount} · Balance: ${balance}
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={inv.status === "PAID" ? "emerald" : "amber"}>{inv.status}</Badge>
                  {balance > 0 && (
                    <Button variant="secondary" onClick={() => recordSandboxPayment(inv.id, balance)}>
                      Settle (Paynow Sandbox)
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </Card>
      </div>
    </div>
  );
}
