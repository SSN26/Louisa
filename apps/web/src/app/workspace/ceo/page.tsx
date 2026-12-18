"use client";

import React, { useEffect, useState } from "react";
import {
  BarChart,
  Bar,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiFetch } from "@/lib/api";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { AlertTriangle, BarChart3, Send } from "lucide-react";

export default function CeoDashboardPage() {
  const [data, setData] = useState<any>(null);
  const [aiQuestion, setAiQuestion] = useState("Prepare my monthly CEO performance report.");
  const [aiAnswer, setAiAnswer] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    apiFetch<any>("/api/v1/ceo/intelligence")
      .then(setData)
      .catch(() => {});
  }, []);

  const askExecutiveAi = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiFetch<any>("/api/v1/ai/assistant/query", {
        method: "POST",
        body: JSON.stringify({ query: aiQuestion }),
      });
      setAiAnswer(res.answer);
    } finally {
      setLoading(false);
    }
  };

  if (!data) {
    return <div className="text-sm text-slate-600">Loading live executive database metrics...</div>;
  }

  const fin = data.financialPerformance || {};
  const ops = data.operationalPerformance || {};
  const qual = data.qualityPerformance || {};
  const biz = data.businessIntelligence || {};

  const deptRevData = Object.entries(fin.revenueByDepartment || {}).map(([name, revenue]) => ({
    name,
    revenue,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            CEO & Executive Intelligence Dashboard
          </h2>
          <p className="text-sm text-slate-600">
            Real-time financial, operational, quality, and capacity KPIs aggregated directly from PostgreSQL records.
          </p>
        </div>
        <Badge tone="emerald">Source: {data.dataSource}</Badge>
      </div>

      {/* Top KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <p className="text-xs text-slate-500">Total / Quarterly Revenue</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            ${Number(fin.totalRevenueUsd || 0).toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-teal-700">
            Quarterly: ${Number(fin.quarterlyRevenueUsd || 0).toLocaleString()} · Net Margin: ${Number(fin.netMarginUsd || 0).toLocaleString()}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-slate-500">Outstanding Receivables</p>
          <p className="mt-1 text-2xl font-bold text-amber-700">
            ${Number(fin.outstandingBalanceUsd || 0).toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {fin.outstandingInvoiceCount || 0} open invoice(s)
          </p>
        </Card>
        <Card>
          <p className="text-xs text-slate-500">Samples & Average TAT</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {ops.samplesProcessed || 0} / {ops.totalSamplesReceived || 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Avg TAT: {ops.avgTurnaroundHours || 0}h · Overdue Tests: {ops.overdueTests || 0}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-slate-500">Quality & Calibration Compliance</p>
          <p className="mt-1 text-2xl font-bold text-emerald-700">
            {qual.calibrationCompliancePct ?? 100}%
          </p>
          <p className="mt-1 text-xs text-slate-500">
            QC Failures: {qual.qcFailures || 0} · Open NCRs: {qual.openNonConformances || 0}
          </p>
        </Card>
      </div>

      {/* Charts & Department Performance */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
            <BarChart3 className="h-4 w-4 text-teal-700" />
            Revenue by Department (USD)
          </h3>
          <div className="h-64">
            {deptRevData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={deptRevData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" fontSize={11} />
                  <YAxis fontSize={11} />
                  <Tooltip />
                  <Bar dataKey="revenue" fill="#0f766e" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">
                No department invoices billed yet.
              </div>
            )}
          </div>
        </Card>

        <Card className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">
            Department TAT & Business Risk Signals
          </h3>
          <div className="space-y-2">
            {(ops.departmentPerformance || []).map((d: any) => (
              <div
                key={d.departmentCode}
                className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5 text-xs"
              >
                <div>
                  <span className="font-semibold">{d.departmentName}</span>
                  <span className="ml-2 text-slate-500">Target: {d.targetTatHr}h</span>
                </div>
                <div className="flex items-center gap-2">
                  <span>Actual: {d.actualAvgTatHr}h</span>
                  <Badge tone={d.overdueTests > 0 ? "red" : "emerald"}>
                    {d.overdueTests} Overdue
                  </Badge>
                </div>
              </div>
            ))}
          </div>

          {(biz.businessRisks || []).length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <p className="mb-1 flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-3.5 w-3.5" />
                Live Risk Signals
              </p>
              {biz.businessRisks.map((r: string, i: number) => (
                <p key={i}>• {r}</p>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Executive AI Assistant */}
      <Card className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">
          Executive AI Assistant (Grounded in Database Records)
        </h3>
        <form onSubmit={askExecutiveAi} className="flex gap-2">
          <input
            value={aiQuestion}
            onChange={(e) => setAiQuestion(e.target.value)}
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <Button type="submit" disabled={loading}>
            <Send className="h-4 w-4" />
            {loading ? "Analysing..." : "Ask Executive AI"}
          </Button>
        </form>
        {aiAnswer && (
          <div className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-800">
            {aiAnswer}
          </div>
        )}
      </Card>
    </div>
  );
}
