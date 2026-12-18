"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Mic,
  MicOff,
  Send,
  Square,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  LOUISA_LANGUAGES,
  getLanguageCapability,
  type LanguageCode,
} from "@louisa/shared";
import { aiFetch, apiFetch, type LouisaUser } from "@/lib/api";
import { Badge, Button, Card } from "@/components/ui/primitives";

interface TranscriptEntry {
  id: string;
  role: "USER" | "ASSISTANT";
  text: string;
  intent?: string;
  citations?: Array<{ doc_code: string; doc_version: string; section_title: string }>;
  unverifiedWarning?: string;
}

const EXAMPLE_COMMANDS = [
  "Show me all pending food microbiology tests.",
  "Show me samples that have exceeded their turnaround time.",
  "Explain the pH result in simple language.",
  "How many samples did we process this month?",
  "Give me an executive summary of laboratory performance.",
];

export function VoiceAssistant({
  user,
  onClose,
}: {
  user: LouisaUser;
  onClose?: () => void;
}) {
  const [lang, setLang] = useState<LanguageCode>(
    (user.preferredLanguage as LanguageCode) || "en"
  );
  const [listening, setListening] = useState(false);
  const [muted, setMuted] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState("");
  const [textInput, setTextInput] = useState("");
  const [speakerVoice, setSpeakerVoice] = useState("Magpie-Multilingual.EN-US.Sofia");
  const [entries, setEntries] = useState<TranscriptEntry[]>([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [pendingHighRiskPrompt, setPendingHighRiskPrompt] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<any>(null);

  const langCapability = getLanguageCapability(lang);

  useEffect(() => {
    setEntries([
      {
        id: "greeting",
        role: "ASSISTANT",
        text: langCapability.greeting,
        unverifiedWarning: langCapability.requiresHumanReviewForScientificText
          ? langCapability.nvidiaSupportNote
          : undefined,
      },
    ]);
  }, [lang]);

  const stopWaveform = () => {
    if (animRef.current) cancelAnimationFrame(animRef.current);
    animRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => () => stopWaveform(), []);

  const startWaveform = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const draw = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const c = canvas.getContext("2d");
        if (!c) return;
        analyser.getByteFrequencyData(dataArray);
        c.clearRect(0, 0, canvas.width, canvas.height);
        const barWidth = canvas.width / dataArray.length;
        dataArray.forEach((val, i) => {
          const h = Math.max(4, (val / 255) * canvas.height);
          c.fillStyle = "#0f766e";
          c.fillRect(i * barWidth, (canvas.height - h) / 2, barWidth - 2, h);
        });
        animRef.current = requestAnimationFrame(draw);
      };
      draw();
    } catch {
      // Waveform gracefully degrades when microphone permission is unavailable
    }
  };

  const stopListening = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setListening(false);
    stopWaveform();
  };

  const stopSpeech = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  };

  const playResponseAudio = async (text: string) => {
    if (muted || !text) return;
    try {
      const tts = await aiFetch<any>("/api/ai/voice/synthesize", {
        method: "POST",
        body: JSON.stringify({
          text,
          language_code: lang,
          voice: speakerVoice,
        }),
      });
      if (tts.ok && tts.audio_base64) {
        const audio = new Audio(`data:${tts.content_type || "audio/wav"};base64,${tts.audio_base64}`);
        setSpeaking(true);
        audio.onended = () => setSpeaking(false);
        await audio.play();
        return;
      }
    } catch {
      // Fall back to browser speech synthesis if permitted
    }

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = langCapability.speechLocale;
      setSpeaking(true);
      utter.onend = () => setSpeaking(false);
      utter.onerror = () => setSpeaking(false);
      window.speechSynthesis.speak(utter);
    }
  };

  const submitCommand = async (rawText: string, confirmedHighRisk = false) => {
    const query = rawText.trim();
    if (!query) return;
    setLoading(true);
    setStatusMessage(null);

    setEntries((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: "USER", text: query },
    ]);

    try {
      const res = await apiFetch<any>("/api/v1/ai/assistant/query", {
        method: "POST",
        body: JSON.stringify({
          query,
          languageCode: lang,
          confirmedHighRiskToken: confirmedHighRisk ? `CONFIRMED-${Date.now()}` : undefined,
        }),
      });

      if (res.requires_confirmation && !confirmedHighRisk) {
        setPendingHighRiskPrompt(query);
      }

      const answerText = res.answer || "No response received.";
      setEntries((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "ASSISTANT",
          text: answerText,
          intent: res.intent,
          citations: res.citations,
          unverifiedWarning: langCapability.requiresHumanReviewForScientificText
            ? "Adapter-assisted language mode: scientific conclusions require human review in English or reviewed glossary verification."
            : undefined,
        },
      ]);
      await playResponseAudio(answerText);
    } catch (err: any) {
      setStatusMessage(err?.message || "Voice assistant error.");
    } finally {
      setLoading(false);
      setLiveTranscript("");
    }
  };

  const startListening = async () => {
    const w = window as any;
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) {
      setStatusMessage(
        "Browser Web Speech microphone is unavailable here; type your command in the text alternative box below."
      );
      return;
    }

    await startWaveform();
    const recognition = new Ctor();
    recognition.lang = langCapability.speechLocale;
    recognition.interimResults = true;
    recognition.continuous = false;
    recognitionRef.current = recognition;

    let finalStr = "";
    recognition.onresult = (event: any) => {
      let combined = "";
      for (let i = 0; i < event.results.length; i += 1) {
        combined += event.results[i][0]?.transcript || "";
        if (event.results[i].isFinal) finalStr = combined;
      }
      setLiveTranscript(combined.trim());
    };
    recognition.onerror = (ev: any) => {
      setStatusMessage(`Microphone notice (${ev?.error || "unavailable"}). Use text input below.`);
      stopListening();
    };
    recognition.onend = () => {
      stopListening();
      if (finalStr.trim()) {
        submitCommand(finalStr.trim());
      }
    };

    setListening(true);
    recognition.start();
  };

  return (
    <Card className="border-teal-200 bg-white shadow-md">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div
            className={`flex h-9 w-9 items-center justify-center rounded-full ${
              listening ? "animate-pulse bg-rose-600 text-white" : "bg-teal-700 text-white"
            }`}
          >
            <Mic className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Louisa Multilingual Voice & Scientific Command Assistant
            </h2>
            <p className="text-xs text-slate-500">
              {langCapability.nvidiaSupportNote}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={langCapability.asrTier === "VERIFIED_NVIDIA_NIM" ? "emerald" : "amber"}>
            {langCapability.asrTier === "VERIFIED_NVIDIA_NIM"
              ? "NVIDIA NIM Native"
              : "Configurable Lab Adapter"}
          </Badge>
          {onClose && (
            <Button variant="ghost" onClick={onClose} aria-label="Close voice assistant">
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      {/* Controls Bar */}
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-600">
            Language
          </label>
          <select
            value={lang}
            onChange={(e) => setLang(e.target.value as LanguageCode)}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
          >
            {LOUISA_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label} ({l.region})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-600">
            Speaker Voice (NVIDIA Magpie TTS)
          </label>
          <select
            value={speakerVoice}
            onChange={(e) => setSpeakerVoice(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
          >
            <option value="Magpie-Multilingual.EN-US.Sofia">Sofia (EN-US / Multilingual)</option>
            <option value="Magpie-Multilingual.EN-US.Ray">Ray (EN-US)</option>
            <option value="Magpie-Multilingual.FR-FR.Camille">Camille (FR)</option>
            <option value="Magpie-Multilingual.PT-PT.Mateus">Mateus (PT)</option>
          </select>
        </div>

        <div className="flex items-end gap-2 lg:col-span-2">
          <Button
            variant={listening ? "danger" : "primary"}
            onClick={listening ? stopListening : startListening}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            {listening ? "Stop Mic" : "Speak Command"}
          </Button>
          <Button variant="secondary" onClick={() => setMuted((m) => !m)}>
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            {muted ? "Unmute" : "Mute"}
          </Button>
          {speaking && (
            <Button variant="danger" onClick={stopSpeech}>
              <Square className="h-4 w-4" />
              Stop Audio
            </Button>
          )}
        </div>
      </div>

      {/* Live Waveform & Transcription */}
      <div className="mt-3 flex flex-col gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center">
        <canvas ref={canvasRef} width={220} height={36} className="rounded bg-white border border-slate-200" />
        <div className="flex-1 text-xs text-slate-600">
          {listening ? (
            <span className="font-medium text-rose-700">
              Listening ({langCapability.label})... {liveTranscript}
            </span>
          ) : (
            <span>
              {liveTranscript || "Press 'Speak Command' or use the text alternative below."}
            </span>
          )}
        </div>
      </div>

      {/* Explicit High-Risk Confirmation Gate */}
      {pendingHighRiskPrompt && (
        <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div className="flex-1">
              <p className="font-semibold">
                Explicit Human Confirmation Required for High-Risk Action
              </p>
              <p className="mt-1">
                Louisa never executes result approvals, report releases, deletions, or financial changes from an unconfirmed voice command. Confirm execution of: <em>&ldquo;{pendingHighRiskPrompt}&rdquo;</em>?
              </p>
              <div className="mt-2 flex gap-2">
                <Button
                  variant="danger"
                  onClick={() => {
                    const p = pendingHighRiskPrompt;
                    setPendingHighRiskPrompt(null);
                    submitCommand(p, true);
                  }}
                >
                  Confirm Authorised Execution
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => setPendingHighRiskPrompt(null)}
                >
                  Cancel
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Transcript History */}
      <div className="mt-4 max-h-60 space-y-2.5 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-3">
        {entries.map((entry) => (
          <div
            key={entry.id}
            className={`rounded-lg p-3 text-xs ${
              entry.role === "USER"
                ? "ml-8 bg-teal-700 text-white"
                : "mr-8 border border-slate-200 bg-white text-slate-800"
            }`}
          >
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="font-semibold">
                {entry.role === "USER" ? user.fullName : "Louisa AI"}
              </span>
              <div className="flex items-center gap-1.5">
                {entry.intent && <Badge tone="teal">{entry.intent}</Badge>}
                {entry.role === "ASSISTANT" && (
                  <button
                    onClick={() => playResponseAudio(entry.text)}
                    className="text-slate-500 hover:text-teal-700"
                    title="Replay audio"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
            <p className="whitespace-pre-wrap">{entry.text}</p>
            {entry.citations && entry.citations.length > 0 && (
              <p className="mt-1.5 text-[11px] text-slate-500">
                Sources:{" "}
                {entry.citations
                  .map((c) => `${c.doc_code} ${c.doc_version} (${c.section_title})`)
                  .join(" · ")}
              </p>
            )}
            {entry.unverifiedWarning && (
              <p className="mt-1 text-[11px] text-amber-700">
                Notice: {entry.unverifiedWarning}
              </p>
            )}
          </div>
        ))}
      </div>

      {/* Text Alternative & Quick Commands */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const v = textInput;
          setTextInput("");
          submitCommand(v);
        }}
        className="mt-3 flex gap-2"
      >
        <input
          value={textInput}
          onChange={(e) => setTextInput(e.target.value)}
          placeholder={`Text alternative (${langCapability.label}): Ask about samples, pH results, overdue tests, or revenue...`}
          className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <Button type="submit" disabled={loading}>
          <Send className="h-4 w-4" />
          {loading ? "Thinking..." : "Send"}
        </Button>
      </form>

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {EXAMPLE_COMMANDS.map((cmd) => (
          <button
            key={cmd}
            type="button"
            onClick={() => submitCommand(cmd)}
            className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-600 hover:bg-teal-50 hover:text-teal-800"
          >
            {cmd}
          </button>
        ))}
      </div>

      {statusMessage && (
        <p className="mt-2 text-xs text-amber-700">{statusMessage}</p>
      )}
    </Card>
  );
}
