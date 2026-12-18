"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { CORE_API_URL } from "@/lib/api";
import { Badge, Button, Card } from "@/components/ui/primitives";

export default function VerifyCertificatePage() {
  const params = useParams<{ code: string }>();
  const [codeInput, setCodeInput] = useState(
    params?.code && params.code !== "check" ? params.code : ""
  );
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const runVerify = async (target: string) => {
    if (!target) return;
    setError(null);
    setResult(null);
    try {
      const res = await fetch(`${CORE_API_URL}/api/v1/reports/verify/${encodeURIComponent(target)}`);
      if (!res.ok) throw new Error("Verification code not found.");
      setResult(await res.json());
    } catch (e: any) {
      setError(e?.message || "Verification failed.");
    }
  };

  useEffect(() => {
    if (params?.code && params.code !== "check") {
      runVerify(params.code);
    }
  }, [params?.code]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <Card className="w-full max-w-lg space-y-4">
        <h1 className="text-lg font-bold text-slate-900">
          Louisa Laboratory Certificate Verification
        </h1>
        <p className="text-xs text-slate-600">
          Enter the QR verification code printed on a Louisa Certificate of Analysis to verify authenticity and HMAC signature.
        </p>
        <div className="flex gap-2">
          <input
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value)}
            placeholder="LSA-VRF-..."
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <Button onClick={() => runVerify(codeInput)}>Verify</Button>
        </div>
        {error && <p className="text-sm text-rose-600">{error}</p>}
        {result && (
          <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
            <Badge tone={result.verified ? "emerald" : "red"}>
              {result.verified ? "SIGNATURE VERIFIED" : "SIGNATURE MISMATCH"}
            </Badge>
            <p><strong>Report:</strong> {result.reportNumber} (v{result.version}) — {result.status}</p>
            <p><strong>Laboratory:</strong> {result.laboratory?.name}</p>
            <p><strong>Sample:</strong> {result.sample?.sampleNumber} ({result.sample?.sampleType})</p>
            <p><strong>Approved By:</strong> {result.approvedByName || "Pending"}</p>
          </div>
        )}
      </Card>
    </div>
  );
}
