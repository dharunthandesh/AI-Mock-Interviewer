import { FileText, Moon, Sun, Upload, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlarmClock,
  ArrowRight,
  BadgeCheck,
  Brain,
  ChevronRight,
  Gauge,
  Mic,
  ShieldAlert,
  Sparkles,
  Target,
  TimerReset,
  Zap,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

type Personality = "strict_faang" | "calm_mentor" | "startup_cto" | "skeptical_senior";

type BrainMode = "backend" | "frontend" | "ml" | "dsa";

type Difficulty = "easy" | "medium" | "hard";

type InterviewState =
  | "START"
  | "RESUME_ANALYSIS"
  | "JD_ALIGNMENT"
  | "QUESTION_LOOP"
  | "FINAL_EVALUATION"
  | "REPORT_GENERATION"
  | "END";

type RubricKey = "accuracy" | "clarity" | "depth" | "relevance" | "time_efficiency";

type ScoreBreakdown = Record<RubricKey, number>;

type QuestionType = "technical" | "conceptual" | "behavioral" | "scenario";

type Question = {
  id: string;
  type: QuestionType;
  difficulty: Difficulty;
  brain: BrainMode;
  prompt: string;
  timeLimitSec: number;
  followUpOf?: string;
};

type Turn = {
  question: Question;
  answer: string;
  secondsUsed: number;
  overtimeSec: number;
  empty: boolean;
  rubric: ScoreBreakdown;
  normalized: number;
  feedback: string;
  flags: {
    severeTimeViolation: boolean;
    copyPasteSuspected: boolean;
    vague: boolean;
    confidentButWrong: boolean;
  };
};

type Setup = {
  candidateName: string;
  roleTitle: string;
  experienceLevel: "junior" | "mid" | "senior";
  personality: Personality;
  brainMode: BrainMode;
  realityCheck: boolean;
  resumeText: string;
  resumeFileName: string | null;
  jdText: string;
  jdFileName: string | null;
  jdInputMethod: "text" | "file";
};

const DEFAULT_SETUP: Setup = {
  candidateName: "",
  roleTitle: "Backend Engineer",
  experienceLevel: "mid",
  personality: "strict_faang",
  brainMode: "backend",
  realityCheck: false,
  resumeText: "",
  resumeFileName: null,
  jdText: "",
  jdFileName: null,
  jdInputMethod: "text",
};

function clamp01(n: number) {
  return Math.max(0, Math.min(1, n));
}

function fmtTime(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function uid(prefix: string) {
  return `${prefix}_${Math.random().toString(16).slice(2)}_${Date.now().toString(16)}`;
}

function tokenize(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9+.#\s-]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function keywordSet(text: string) {
  const tokens = tokenize(text);
  const stop = new Set([
    "the",
    "and",
    "for",
    "with",
    "from",
    "that",
    "this",
    "have",
    "has",
    "you",
    "your",
    "are",
    "was",
    "were",
    "will",
    "would",
    "could",
    "should",
    "into",
    "onto",
    "over",
    "under",
    "about",
    "like",
    "just",
    "very",
    "more",
    "most",
    "less",
    "few",
    "many",
    "some",
  ]);
  const out = new Set<string>();
  for (const t of tokens) {
    if (t.length < 3) continue;
    if (stop.has(t)) continue;
    out.add(t);
  }
  return out;
}

function extractSkills(resume: string, jd: string) {
  const corpus = `${resume}\n${jd}`;
  const k = keywordSet(corpus);

  const known = [
    "react",
    "typescript",
    "javascript",
    "node",
    "express",
    "fastapi",
    "python",
    "postgres",
    "sqlite",
    "redis",
    "kafka",
    "graphql",
    "rest",
    "docker",
    "kubernetes",
    "aws",
    "gcp",
    "azure",
    "system",
    "design",
    "microservices",
    "testing",
    "jest",
    "cypress",
    "ml",
    "pytorch",
    "tensorflow",
    "llm",
    "rag",
    "vector",
    "embeddings",
    "dsa",
    "leetcode",
    "sql",
    "oauth",
    "auth",
    "latency",
    "caching",
    "observability",
  ];

  const hits = known.filter((x) => k.has(x));

  const jdTokens = keywordSet(jd);
  const prioritized = hits
    .map((s) => ({
      s,
      p: jdTokens.has(s) ? 2 : 1,
    }))
    .sort((a, b) => b.p - a.p)
    .map((x) => x.s);

  return {
    skills: prioritized.slice(0, 12),
    jdPriority: prioritized.slice(0, 6),
  };
}

function personalityLabel(p: Personality) {
  switch (p) {
    case "strict_faang":
      return "Strict FAANG interviewer";
    case "calm_mentor":
      return "Calm mentor";
    case "startup_cto":
      return "Aggressive startup CTO";
    case "skeptical_senior":
      return "Skeptical senior engineer";
  }
}

function brainLabel(b: BrainMode) {
  switch (b) {
    case "backend":
      return "Backend brain";
    case "frontend":
      return "Frontend brain";
    case "ml":
      return "ML brain";
    case "dsa":
      return "DSA brain";
  }
}

function difficultyLabel(d: Difficulty) {
  switch (d) {
    case "easy":
      return "Easy";
    case "medium":
      return "Medium";
    case "hard":
      return "Hard";
  }
}

function questionTypeLabel(t: QuestionType) {
  switch (t) {
    case "technical":
      return "Technical";
    case "conceptual":
      return "Conceptual";
    case "behavioral":
      return "Behavioral";
    case "scenario":
      return "Scenario";
  }
}

function scoreToColor(score01: number) {
  if (score01 >= 0.78) return "text-emerald-500";
  if (score01 >= 0.55) return "text-amber-500";
  return "text-rose-500";
}

function scoreToBadge(score01: number) {
  if (score01 >= 0.78) return { label: "Strong", variant: "default" as const };
  if (score01 >= 0.55) return { label: "Borderline", variant: "secondary" as const };
  return { label: "Reject", variant: "destructive" as const };
}

function weights(realityCheck: boolean) {
  const base = {
    accuracy: 0.28,
    clarity: 0.2,
    depth: 0.22,
    relevance: 0.22,
    time_efficiency: 0.08,
  };
  if (!realityCheck) return base;
  return {
    accuracy: 0.34,
    clarity: 0.18,
    depth: 0.26,
    relevance: 0.18,
    time_efficiency: 0.04,
  };
}

function normalizeScore(r: ScoreBreakdown, realityCheck: boolean) {
  const w = weights(realityCheck);
  const s =
    r.accuracy * w.accuracy +
    r.clarity * w.clarity +
    r.depth * w.depth +
    r.relevance * w.relevance +
    r.time_efficiency * w.time_efficiency;
  return clamp01(s);
}

function estimateCopyPaste(answer: string) {
  const lines = answer.split(/\n/);
  const longLines = lines.filter((l) => l.length > 140).length;
  const dense = answer.length > 650 && longLines >= 2;
  const url = /(https?:\/\/|www\.)/i.test(answer);
  return dense || url;
}

function isVague(answer: string) {
  const a = answer.trim();
  if (a.length < 45) return true;
  const hedge = /(maybe|sort of|kind of|probably|i think|it depends)/i.test(a);
  const generic = /(good|bad|nice|stuff|things|basically|obviously)/i.test(a);
  return hedge && generic;
}

function pickTimeLimit(realityCheck: boolean, difficulty: Difficulty) {
  const base = difficulty === "easy" ? 110 : difficulty === "medium" ? 95 : 80;
  return realityCheck ? Math.max(60, base - 20) : base;
}

function buildQuestionPool(brain: BrainMode, skills: string[]) {
  const s = new Set(skills);

  const backend: Omit<Question, "id" | "difficulty" | "timeLimitSec">[] = [
    {
      type: "technical",
      brain: "backend",
      prompt:
        "Design a rate limiter for a public API. Walk me through data model, eviction, and how it behaves under spikes.",
    },
    {
      type: "conceptual",
      brain: "backend",
      prompt:
        "Explain idempotency in APIs. Give a concrete example where it matters and how you would enforce it.",
    },
    {
      type: "scenario",
      brain: "backend",
      prompt:
        "Your p95 latency doubled after a deploy. Outline your debugging plan in the first 15 minutes.",
    },
    {
      type: "technical",
      brain: "backend",
      prompt:
        "Model a relational schema for a job application tracker. What are the entities and the constraints?",
    },
  ];

  const frontend: Omit<Question, "id" | "difficulty" | "timeLimitSec">[] = [
    {
      type: "technical",
      brain: "frontend",
      prompt:
        "How do you prevent rendering bottlenecks in a large React table? Be specific about patterns and trade-offs.",
    },
    {
      type: "conceptual",
      brain: "frontend",
      prompt:
        "Explain the difference between memoization and caching in UI state. Where do people misuse useMemo?",
    },
    {
      type: "scenario",
      brain: "frontend",
      prompt:
        "A user reports input lag on low-end devices. How do you isolate whether it’s JS, layout, or network?",
    },
    {
      type: "behavioral",
      brain: "frontend",
      prompt:
        "Tell me about a time you shipped something you weren’t proud of. What did you learn and how did you fix it?",
    },
  ];

  const ml: Omit<Question, "id" | "difficulty" | "timeLimitSec">[] = [
    {
      type: "conceptual",
      brain: "ml",
      prompt:
        "You trained a model that looks great offline but fails in production. What are the top 5 hypotheses and checks?",
    },
    {
      type: "technical",
      brain: "ml",
      prompt:
        "Explain data leakage with a concrete example. How do you design pipelines to avoid it?",
    },
    {
      type: "scenario",
      brain: "ml",
      prompt:
        "Your LLM evaluation metric disagrees with human judgments. How do you diagnose and improve the evaluation?",
    },
    {
      type: "behavioral",
      brain: "ml",
      prompt:
        "Describe a time you had to argue against a ‘cool model’ in favor of something simpler. What did you do?",
    },
  ];

  const dsa: Omit<Question, "id" | "difficulty" | "timeLimitSec">[] = [
    {
      type: "technical",
      brain: "dsa",
      prompt:
        "Given an array of integers, find the length of the longest subarray with sum <= K. Explain your approach.",
    },
    {
      type: "technical",
      brain: "dsa",
      prompt:
        "Design an algorithm to detect a cycle in a directed graph. Provide complexity and edge cases.",
    },
    {
      type: "conceptual",
      brain: "dsa",
      prompt:
        "When would you prefer a heap over a balanced BST? Give a real problem and justify your choice.",
    },
    {
      type: "scenario",
      brain: "dsa",
      prompt:
        "You have 60 seconds to sanity-check a solution. What edge cases do you always test mentally?",
    },
  ];

  const skillTweaks: Omit<Question, "id" | "difficulty" | "timeLimitSec">[] = [];
  if (s.has("postgres") || s.has("sql")) {
    skillTweaks.push({
      type: "technical",
      brain: "backend",
      prompt:
        "Explain the difference between an index scan and a sequential scan. When can an index hurt performance?",
    });
  }
  if (s.has("redis") || s.has("caching") || s.has("latency")) {
    skillTweaks.push({
      type: "scenario",
      brain: "backend",
      prompt:
        "You introduced caching and now users see stale data. What are the causes and what’s your mitigation plan?",
    });
  }
  if (s.has("react") || s.has("typescript")) {
    skillTweaks.push({
      type: "technical",
      brain: "frontend",
      prompt:
        "In TypeScript + React, when is it better to model a prop as a union vs. separate components? Give an example.",
    });
  }
  if (s.has("llm") || s.has("rag") || s.has("embeddings")) {
    skillTweaks.push({
      type: "scenario",
      brain: "ml",
      prompt:
        "Your RAG system hallucinates despite citations. What are the failure modes and how do you harden it?",
    });
  }

  const pool =
    brain === "backend"
      ? [...backend, ...skillTweaks]
      : brain === "frontend"
        ? [...frontend, ...skillTweaks]
        : brain === "ml"
          ? [...ml, ...skillTweaks]
          : [...dsa, ...skillTweaks];

  return pool;
}

function pickQuestion(pool: ReturnType<typeof buildQuestionPool>, difficulty: Difficulty, realityCheck: boolean) {
  const pick = pool[Math.floor(Math.random() * pool.length)];
  return {
    id: uid("q"),
    ...pick,
    difficulty,
    timeLimitSec: pickTimeLimit(realityCheck, difficulty),
  } satisfies Question;
}

function makeFollowUp(q: Question, weakness: RubricKey, realityCheck: boolean) {
  const followPrompts: Record<RubricKey, string[]> = {
    accuracy: [
      "You stated that as a fact. Prove it. What’s the counterexample?",
      "What assumption are you making that could be wrong?",
      "Walk through a concrete example and show the numbers.",
    ],
    clarity: [
      "That was vague. Give me a crisp 3-step explanation.",
      "Define terms first. Then answer.",
      "Give me the 30-second version without hand-waving.",
    ],
    depth: [
      "You’re describing the happy path. What are the edge cases?",
      "What’s the trade-off? Pick one and justify it.",
      "What breaks at scale? Be specific.",
    ],
    relevance: [
      "You drifted. Answer the question I asked.",
      "Focus: which part of your answer maps to the requirement?",
      "What would you do in THIS scenario, not in general?",
    ],
    time_efficiency: [
      "You’re spending time on trivia. What’s the highest-signal answer?",
      "Condense it. What’s the core idea in one sentence?",
      "You’re out of time in real interviews. How would you structure the response?",
    ],
  };

  const follow = followPrompts[weakness][Math.floor(Math.random() * followPrompts[weakness].length)];
  const pressure = realityCheck ? "No stalling." : "";

  return {
    id: uid("fu"),
    type: "scenario" as const,
    brain: q.brain,
    difficulty: q.difficulty,
    timeLimitSec: Math.max(45, Math.floor(q.timeLimitSec * (realityCheck ? 0.6 : 0.7))),
    prompt: `Follow-up: ${follow} ${pressure}`.trim(),
    followUpOf: q.id,
  } satisfies Question;
}

function evaluateAnswer(params: {
  question: Question;
  answer: string;
  secondsUsed: number;
  realityCheck: boolean;
  skills: string[];
  jdPriority: string[];
}) {
  const { question, answer, secondsUsed, realityCheck, jdPriority } = params;
  const trimmed = answer.trim();
  const empty = trimmed.length === 0;

  const overtimeSec = Math.max(0, secondsUsed - question.timeLimitSec);
  const severeTimeViolation = overtimeSec >= (realityCheck ? 10 : 18);

  const copyPasteSuspected = estimateCopyPaste(answer);
  const vague = isVague(answer);

  const aTokens = keywordSet(answer);
  const qTokens = keywordSet(question.prompt);

  let relevance = 0.55;
  let overlap = 0;
  qTokens.forEach((t) => {
    if (aTokens.has(t)) overlap++;
  });
  relevance += Math.min(0.35, overlap * 0.03);

  let jdBoost = 0;
  for (const p of jdPriority) {
    if (aTokens.has(p)) jdBoost += 0.03;
  }
  relevance += Math.min(0.18, jdBoost);

  let clarity = 0.62;
  const hasStructure = /(^|\n)\s*(1\.|2\.|3\.|-\s|\*\s)/.test(answer) || /first|second|then|finally/i.test(answer);
  if (hasStructure) clarity += 0.12;
  if (vague) clarity -= 0.22;

  let depth = 0.58;
  const mentionsTradeoff = /trade-?off|depends|latency|throughput|consistency|availability|cost|complexity/i.test(answer);
  const mentionsEdge = /edge\s*case|failure|rollback|timeout|race|retry|idempotent|stale|evict/i.test(answer);
  if (mentionsTradeoff) depth += 0.16;
  if (mentionsEdge) depth += 0.14;
  if (trimmed.length < 120) depth -= 0.18;

  let accuracy = 0.56;
  const confidentLanguage = /(always|never|guaranteed|obviously|definitely)/i.test(answer);
  const hasNumbers = /\b(p95|p99|ms|seconds|%|throughput|qps|rps)\b/i.test(answer);
  if (hasNumbers) accuracy += 0.08;
  if (confidentLanguage && !mentionsTradeoff) accuracy -= 0.1;

  let time_efficiency = 0.7;
  const ratio = secondsUsed / question.timeLimitSec;
  if (ratio <= 0.75) time_efficiency += 0.12;
  if (ratio > 1) time_efficiency -= Math.min(0.4, (ratio - 1) * 0.6);

  if (empty) {
    accuracy = 0;
    clarity = 0;
    depth = 0;
    relevance = 0;
    time_efficiency = 0;
  }

  if (copyPasteSuspected) {
    clarity -= 0.12;
    time_efficiency -= 0.1;
  }

  if (overtimeSec > 0) {
    const penalty = realityCheck ? 0.06 : 0.04;
    accuracy -= penalty;
    clarity -= penalty;
    relevance -= penalty;
  }

  const rubric: ScoreBreakdown = {
    accuracy: clamp01(accuracy),
    clarity: clamp01(clarity),
    depth: clamp01(depth),
    relevance: clamp01(relevance),
    time_efficiency: clamp01(time_efficiency),
  };

  const normalized = normalizeScore(rubric, realityCheck);

  const weakest = (Object.keys(rubric) as RubricKey[])
    .map((k) => ({ k, v: rubric[k] }))
    .sort((a, b) => a.v - b.v)[0].k;

  const confidentButWrong = confidentLanguage && rubric.accuracy < 0.45;

  const feedbackBits: string[] = [];
  if (empty) feedbackBits.push("You gave me nothing. In a real loop: instant fail.");
  if (!empty && vague) feedbackBits.push("This is vague. You’re hand-waving instead of reasoning.");
  if (!empty && copyPasteSuspected) feedbackBits.push("This reads like paste, not thinking. Signal is low.");
  if (!empty && confidentButWrong) feedbackBits.push("You sound confident, but the substance isn’t there.");
  if (!empty && overtimeSec > 0) feedbackBits.push("You ran over time. That costs you points.");

  const baseline =
    normalized >= 0.78
      ? "Good. Now raise the bar."
      : normalized >= 0.55
        ? "Not terrible, but not hire-level yet."
        : "This would not pass a real interview.";

  const focus = `Primary gap: ${weakest.replace("_", " ")}.`;

  const feedback = [baseline, focus, ...feedbackBits].join(" ").trim();

  return {
    rubric,
    normalized,
    weakest,
    feedback,
    flags: {
      severeTimeViolation,
      copyPasteSuspected,
      vague,
      confidentButWrong,
    },
    overtimeSec,
    empty,
  };
}

function nextDifficulty(current: Difficulty, lastScore: number, realityCheck: boolean) {
  const up = realityCheck ? 0.78 : 0.82;
  const down = realityCheck ? 0.52 : 0.48;
  if (lastScore >= up) {
    return current === "easy" ? "medium" : "hard";
  }
  if (lastScore <= down) {
    return current === "hard" ? "medium" : "easy";
  }
  return current;
}

function tone(personality: Personality, realityCheck: boolean) {
  if (realityCheck) {
    return {
      heading: "Reality Check Mode",
      sub: "Harder questions. Shorter time. Less patience.",
    };
  }

  switch (personality) {
    case "strict_faang":
      return { heading: "Strict Loop", sub: "High signal only. No fluff." };
    case "calm_mentor":
      return { heading: "Mentor Loop", sub: "Calm, structured, still honest." };
    case "startup_cto":
      return { heading: "CTO Loop", sub: "Fast, practical, pressure-heavy." };
    case "skeptical_senior":
      return { heading: "Skeptic Loop", sub: "I’ll challenge assumptions." };
  }
}

function shadeFeedback(personality: Personality, feedback: string) {
  switch (personality) {
    case "calm_mentor":
      return feedback.replace(/instant fail\./i, "this would be a serious concern.");
    case "startup_cto":
      return feedback + " I need speed and correctness.";
    case "skeptical_senior":
      return feedback + " Convince me.";
    default:
      return feedback;
  }
}

export default function Interview() {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [state, setState] = useState<InterviewState>("START");

  useEffect(() => {
    const root = window.document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [theme]);
  const [setup, setSetup] = useState<Setup>(DEFAULT_SETUP);

  const [analysis, setAnalysis] = useState<{ skills: string[]; jdPriority: string[] } | null>(null);

  const [difficulty, setDifficulty] = useState<Difficulty>("easy");
  const [question, setQuestion] = useState<Question | null>(null);
  const [answer, setAnswer] = useState("");

  const [turns, setTurns] = useState<Turn[]>([]);
  const [poorStreak, setPoorStreak] = useState(0);

  const [timeLeft, setTimeLeft] = useState<number>(0);
  const [timerRunning, setTimerRunning] = useState(false);

  const startTsRef = useRef<number | null>(null);
  const tickRef = useRef<number | null>(null);

  const pool = useMemo(() => {
    if (!analysis) return null;
    return buildQuestionPool(setup.brainMode, analysis.skills);
  }, [analysis, setup.brainMode]);

  const overall = useMemo(() => {
    if (turns.length === 0) return 0;
    const avg = turns.reduce((a, t) => a + t.normalized, 0) / turns.length;
    return clamp01(avg);
  }, [turns]);

  const readiness = useMemo(() => Math.round(overall * 100), [overall]);

  const termination = useMemo(() => {
    const anySevereTime = turns.some((t) => t.flags.severeTimeViolation);
    const lowOverall = turns.length >= 3 && overall < (setup.realityCheck ? 0.48 : 0.42);
    const poorThree = poorStreak >= 3;
    return {
      shouldTerminate: anySevereTime || lowOverall || poorThree,
      reason: anySevereTime
        ? "Severe time violation"
        : poorThree
          ? "3 consecutive poor answers"
          : lowOverall
            ? "Score dropped below threshold"
            : null,
    };
  }, [turns, poorStreak, overall, setup.realityCheck]);

  const currentTone = useMemo(() => tone(setup.personality, setup.realityCheck), [setup.personality, setup.realityCheck]);

  const stopTimer = () => {
    if (tickRef.current) window.clearInterval(tickRef.current);
    tickRef.current = null;
    setTimerRunning(false);
  };

  const startTimer = (sec: number) => {
    stopTimer();
    setTimeLeft(sec);
    startTsRef.current = Date.now();
    setTimerRunning(true);
    tickRef.current = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) return 0;
        return prev - 1;
      });
    }, 1000);
  };

  useEffect(() => {
    return () => {
      if (tickRef.current) window.clearInterval(tickRef.current);
    };
  }, []);

  useEffect(() => {
    if (!timerRunning) return;
    if (timeLeft > 0) return;
    if (state === "QUESTION_LOOP" && question) {
      handleSubmitAnswer(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft, timerRunning, state, question]);

  const runAnalysis = () => {
    setState("RESUME_ANALYSIS");

    const a = extractSkills(setup.resumeText, setup.jdText);
    setAnalysis(a);

    window.setTimeout(() => setState("JD_ALIGNMENT"), 650);
    window.setTimeout(() => setState("QUESTION_LOOP"), 1100);

    const initialDifficulty: Difficulty =
      setup.experienceLevel === "junior" ? "easy" : setup.experienceLevel === "senior" ? "medium" : "medium";
    setDifficulty(setup.realityCheck ? (initialDifficulty === "easy" ? "medium" : initialDifficulty) : initialDifficulty);
  };

  const beginQuestion = () => {
    if (!analysis || !pool) return;
    const q = pickQuestion(pool, difficulty, setup.realityCheck);
    setQuestion(q);
    setAnswer("");
    startTimer(q.timeLimitSec);
  };

  useEffect(() => {
    if (state !== "QUESTION_LOOP") return;
    if (!question) beginQuestion();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const handleSubmitAnswer = (timeout = false) => {
    if (!question || !analysis) return;

    const startTs = startTsRef.current ?? Date.now();
    const secondsUsed = Math.max(0, Math.round((Date.now() - startTs) / 1000));
    stopTimer();

    const evald = evaluateAnswer({
      question,
      answer: timeout ? "" : answer,
      secondsUsed,
      realityCheck: setup.realityCheck,
      skills: analysis.skills,
      jdPriority: analysis.jdPriority,
    });

    const t: Turn = {
      question,
      answer: timeout ? "" : answer,
      secondsUsed,
      overtimeSec: evald.overtimeSec,
      empty: evald.empty,
      rubric: evald.rubric,
      normalized: evald.normalized,
      feedback: shadeFeedback(setup.personality, evald.feedback),
      flags: evald.flags,
    };

    setTurns((prev) => [...prev, t]);

    const isPoor = evald.normalized < (setup.realityCheck ? 0.5 : 0.46) || evald.empty;
    setPoorStreak((prev) => (isPoor ? prev + 1 : 0));

    const nd = nextDifficulty(difficulty, evald.normalized, setup.realityCheck);
    setDifficulty(nd);

    const shouldFollowUp = !evald.empty && evald.normalized < (setup.realityCheck ? 0.68 : 0.62);
    const followUp = shouldFollowUp ? makeFollowUp(question, evald.weakest, setup.realityCheck) : null;

    setQuestion(null);

    window.setTimeout(() => {
      if (termination.shouldTerminate) {
        setState("FINAL_EVALUATION");
        return;
      }

      if (turns.length + 1 >= 7) {
        setState("FINAL_EVALUATION");
        return;
      }

      if (followUp) {
        setQuestion(followUp);
        setAnswer("");
        startTimer(followUp.timeLimitSec);
        return;
      }

      beginQuestion();
    }, 850);
  };

  useEffect(() => {
    if (state !== "FINAL_EVALUATION") return;
    stopTimer();
    window.setTimeout(() => setState("REPORT_GENERATION"), 600);
    window.setTimeout(() => setState("END"), 1100);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const resetAll = () => {
    stopTimer();
    setState("START");
    setAnalysis(null);
    setDifficulty("easy");
    setQuestion(null);
    setAnswer("");
    setTurns([]);
    setPoorStreak(0);
    setTimeLeft(0);
    startTsRef.current = null;
  };

  const headline = useMemo(() => {
    return setup.realityCheck ? "Brutal Interview" : "Mock Interview";
  }, [setup.realityCheck]);

  const subhead = useMemo(() => {
    return "State-based loop. Adaptive difficulty. Timer pressure. Honest feedback.";
  }, []);

  const totalTime = useMemo(() => {
    if (turns.length === 0) return 0;
    return turns.reduce((a, t) => a + t.secondsUsed, 0);
  }, [turns]);

  const timeOver = useMemo(() => turns.reduce((a, t) => a + t.overtimeSec, 0), [turns]);

  const weakestSkill = useMemo(() => {
    if (turns.length === 0) return null;
    const sums: Record<RubricKey, number> = {
      accuracy: 0,
      clarity: 0,
      depth: 0,
      relevance: 0,
      time_efficiency: 0,
    };
    for (const t of turns) {
      for (const k of Object.keys(sums) as RubricKey[]) sums[k] += t.rubric[k];
    }
    const avg = (Object.keys(sums) as RubricKey[]).map((k) => ({ k, v: sums[k] / turns.length }));
    return avg.sort((a, b) => a.v - b.v)[0];
  }, [turns]);

  const handleFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    type: "resume" | "jd"
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // In a real app, we'd use a PDF parser library. 
    // For this mockup, we'll simulate text extraction.
    const mockExtractedText = `Extracted content from ${file.name}. This simulates the text parsed from the uploaded document for the ${type}. It includes key skills and experience relevant to the role.`;
    
    setSetup((p) => ({
      ...p,
      [`${type}Text`]: mockExtractedText,
      [`${type}FileName`]: file.name,
    }));
  };

  const clearFile = (type: "resume" | "jd") => {
    setSetup((p) => ({
      ...p,
      [`${type}Text`]: "",
      [`${type}FileName`]: null,
    }));
  };

  const startDisabled =
    setup.jdText.trim().length < 40 ||
    setup.resumeText.trim().length < 40 ||
    setup.roleTitle.trim().length < 2;

  return (
    <div className="min-h-screen noise-bg selection:bg-primary/20">
      <div className="pointer-events-none fixed inset-0 grid-overlay opacity-60" aria-hidden="true" />

      <header className="sticky top-0 z-50 glass-header w-full">
        <div className="mx-auto w-full max-w-6xl px-5 py-6">
          <div className="flex items-center justify-between gap-6">
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-3">
                <span
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border bg-primary/10 text-primary shadow-[0_0_20px_rgba(var(--primary),0.3)] ring-4 ring-primary/5 transition-all hover:scale-110 active:scale-95"
                  data-testid="img-brandmark"
                >
                  <Sparkles className="h-5 w-5 fill-current" />
                </span>
                <div className="flex flex-col">
                  <h1 className="text-3xl font-bold leading-none tracking-tight bg-gradient-to-br from-foreground via-foreground to-foreground/50 bg-clip-text text-transparent" data-testid="text-title">
                    {headline}
                  </h1>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <div className="hidden lg:flex flex-col items-end gap-1">
                <div className="flex items-center gap-2 text-[10px] uppercase tracking-widest font-bold text-muted-foreground" data-testid="text-readiness">
                  Readiness
                  <span className={cn("text-xs", scoreToColor(overall))}>{readiness}%</span>
                </div>
                <div className="w-32 h-1.5 rounded-full bg-muted overflow-hidden">
                  <motion.div 
                    initial={{ width: 0 }}
                    animate={{ width: `${readiness}%` }}
                    className={cn("h-full transition-colors", readiness > 70 ? "bg-emerald-500" : readiness > 40 ? "bg-amber-500" : "bg-rose-500")}
                  />
                </div>
              </div>

              <div className="hidden md:flex items-center gap-3 card-brutal rounded-2xl px-4 py-2 bg-card/20 border-none shadow-none hairline">
                <div className={cn("rounded-lg px-2 py-1 flex items-center gap-2", timeLeft <= 10 && timerRunning ? "bg-rose-500/10 text-rose-500" : "bg-muted/50")}>
                  <AlarmClock className="h-3.5 w-3.5" />
                  <span className="font-mono text-xs font-bold">{fmtTime(timeLeft)}</span>
                </div>
                <div className="h-4 w-px bg-border" />
                <div className="text-[10px] font-bold uppercase tracking-tighter text-muted-foreground">
                  {difficultyLabel(difficulty)}
                </div>
              </div>

              <Button
                variant="outline"
                size="icon"
                className="rounded-xl border bg-card/40 shadow-sm transition-all hover:bg-primary/10 hover:border-primary/50"
                onClick={() => setTheme(t => t === "light" ? "dark" : "light")}
                data-testid="button-theme-toggle"
              >
                {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
              </Button>
            </div>
          </div>
        </div>
      </header>

      <main className="relative mx-auto w-full max-w-6xl px-5 pb-16 pt-8">
        <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
          <section>
            <AnimatePresence mode="popLayout">
              {state === "START" && (
                <motion.div
                  key="start"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.35 }}
                >
                  <Card className="card-brutal rounded-3xl p-5 md:p-7">
                    <div className="flex flex-col gap-6">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex flex-col gap-1">
                          <h2 className="text-lg font-semibold tracking-tight" data-testid="text-setup-title">
                            Setup
                          </h2>
                          <p className="text-sm text-muted-foreground" data-testid="text-setup-subtitle">
                            Paste your resume and job description. We’ll pressure-test your reasoning.
                          </p>
                        </div>
                        <Badge variant="outline" className="gap-1" data-testid="badge-fsm">
                          <Gauge className="h-3.5 w-3.5" />
                          FSM
                        </Badge>
                      </div>

                      <div className="grid gap-4 md:grid-cols-3">
                        <div className="space-y-2">
                          <label className="text-xs font-medium text-muted-foreground" data-testid="label-name">
                            Candidate
                          </label>
                          <Input
                            value={setup.candidateName}
                            onChange={(e) => setSetup((p) => ({ ...p, candidateName: e.target.value }))}
                            placeholder="Your name"
                            data-testid="input-candidate-name"
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-xs font-medium text-muted-foreground" data-testid="label-role">
                            Role
                          </label>
                          <Input
                            value={setup.roleTitle}
                            onChange={(e) => setSetup((p) => ({ ...p, roleTitle: e.target.value }))}
                            placeholder="Role title"
                            data-testid="input-role-title"
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-xs font-medium text-muted-foreground" data-testid="label-experience">
                            Experience
                          </label>
                          <Select
                            value={setup.experienceLevel}
                            onValueChange={(v) => setSetup((p) => ({ ...p, experienceLevel: v as Setup["experienceLevel"] }))}
                          >
                            <SelectTrigger data-testid="select-experience">
                              <SelectValue placeholder="Pick" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="junior" data-testid="option-experience-junior">
                                Junior
                              </SelectItem>
                              <SelectItem value="mid" data-testid="option-experience-mid">
                                Mid
                              </SelectItem>
                              <SelectItem value="senior" data-testid="option-experience-senior">
                                Senior
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div className="grid gap-4 md:grid-cols-2">
                        <div className="space-y-2">
                          <label className="text-xs font-medium text-muted-foreground" data-testid="label-personality">
                            Interviewer personality
                          </label>
                          <Select
                            value={setup.personality}
                            onValueChange={(v) => setSetup((p) => ({ ...p, personality: v as Personality }))}
                          >
                            <SelectTrigger data-testid="select-personality">
                              <SelectValue placeholder="Pick" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="strict_faang" data-testid="option-personality-strict">
                                Strict FAANG
                              </SelectItem>
                              <SelectItem value="calm_mentor" data-testid="option-personality-mentor">
                                Calm mentor
                              </SelectItem>
                              <SelectItem value="startup_cto" data-testid="option-personality-cto">
                                Startup CTO
                              </SelectItem>
                              <SelectItem value="skeptical_senior" data-testid="option-personality-skeptic">
                                Skeptical senior
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <label className="text-xs font-medium text-muted-foreground" data-testid="label-brain">
                            Domain brain
                          </label>
                          <Select
                            value={setup.brainMode}
                            onValueChange={(v) => setSetup((p) => ({ ...p, brainMode: v as BrainMode }))}
                          >
                            <SelectTrigger data-testid="select-brain">
                              <SelectValue placeholder="Pick" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="backend" data-testid="option-brain-backend">
                                Backend
                              </SelectItem>
                              <SelectItem value="frontend" data-testid="option-brain-frontend">
                                Frontend
                              </SelectItem>
                              <SelectItem value="ml" data-testid="option-brain-ml">
                                ML
                              </SelectItem>
                              <SelectItem value="dsa" data-testid="option-brain-dsa">
                                DSA
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-4 rounded-2xl border bg-muted/30 px-4 py-3">
                        <div className="flex items-center gap-3">
                          <span
                            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border bg-card/60"
                            data-testid="icon-reality"
                          >
                            <ShieldAlert className="h-4 w-4" />
                          </span>
                          <div className="flex flex-col">
                            <div className="text-sm font-medium" data-testid="text-reality-title">
                              Reality Check Mode
                            </div>
                            <div className="text-xs text-muted-foreground" data-testid="text-reality-subtitle">
                              Harder grading. Shorter timers. Less patience.
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span
                            className={cn(
                              "text-xs font-medium",
                              setup.realityCheck ? "text-foreground" : "text-muted-foreground",
                            )}
                            data-testid="text-reality-state"
                          >
                            {setup.realityCheck ? "On" : "Off"}
                          </span>
                          <Switch
                            checked={setup.realityCheck}
                            onCheckedChange={(v) => setSetup((p) => ({ ...p, realityCheck: v }))}
                            data-testid="switch-reality"
                          />
                        </div>
                      </div>

                      <div className="grid gap-4 md:grid-cols-2">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <label className="text-xs font-medium text-muted-foreground" data-testid="label-resume">
                              Resume (PDF or DOCX)
                            </label>
                            <span className="text-xs text-muted-foreground" data-testid="text-resume-hint">
                              Required
                            </span>
                          </div>
                          {setup.resumeFileName ? (
                            <div className="flex items-center justify-between rounded-xl border bg-muted/20 p-3">
                              <div className="flex items-center gap-2 truncate">
                                <FileText className="h-4 w-4 text-primary" />
                                <span className="truncate text-xs font-medium">{setup.resumeFileName}</span>
                              </div>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                onClick={() => clearFile("resume")}
                              >
                                <X className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          ) : (
                            <div className="relative">
                              <Input
                                type="file"
                                accept=".pdf,.docx,.doc"
                                className="hidden"
                                id="resume-upload"
                                onChange={(e) => handleFileUpload(e, "resume")}
                              />
                              <label
                                htmlFor="resume-upload"
                                className="flex h-32 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-muted transition-colors hover:bg-muted/30"
                              >
                                <Upload className="mb-2 h-6 w-6 text-muted-foreground" />
                                <span className="text-xs font-medium text-muted-foreground">Click to upload resume</span>
                                <span className="mt-1 text-[10px] text-muted-foreground/60">PDF, DOCX up to 10MB</span>
                              </label>
                            </div>
                          )}
                        </div>

                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <label className="text-xs font-medium text-muted-foreground" data-testid="label-jd">
                              Job description
                            </label>
                            <div className="flex gap-2">
                              <button
                                onClick={() => setSetup(p => ({ ...p, jdInputMethod: "file" }))}
                                className={cn("text-[10px] uppercase tracking-wider font-bold", setup.jdInputMethod === "file" ? "text-primary" : "text-muted-foreground")}
                              >
                                File
                              </button>
                              <button
                                onClick={() => setSetup(p => ({ ...p, jdInputMethod: "text" }))}
                                className={cn("text-[10px] uppercase tracking-wider font-bold", setup.jdInputMethod === "text" ? "text-primary" : "text-muted-foreground")}
                              >
                                Text
                              </button>
                            </div>
                          </div>

                          {setup.jdInputMethod === "file" ? (
                            setup.jdFileName ? (
                              <div className="flex items-center justify-between rounded-xl border bg-muted/20 p-3">
                                <div className="flex items-center gap-2 truncate">
                                  <FileText className="h-4 w-4 text-primary" />
                                  <span className="truncate text-xs font-medium">{setup.jdFileName}</span>
                                </div>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7"
                                  onClick={() => clearFile("jd")}
                                >
                                  <X className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            ) : (
                              <div className="relative">
                                <Input
                                  type="file"
                                  accept=".pdf,.docx,.doc"
                                  className="hidden"
                                  id="jd-upload"
                                  onChange={(e) => handleFileUpload(e, "jd")}
                                />
                                <label
                                  htmlFor="jd-upload"
                                  className="flex h-32 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-muted transition-colors hover:bg-muted/30"
                                >
                                  <Upload className="mb-2 h-6 w-6 text-muted-foreground" />
                                  <span className="text-xs font-medium text-muted-foreground">Click to upload JD</span>
                                  <span className="mt-1 text-[10px] text-muted-foreground/60">PDF, DOCX up to 10MB</span>
                                </label>
                              </div>
                            )
                          ) : (
                            <Textarea
                              value={setup.jdText}
                              onChange={(e) => setSetup((p) => ({ ...p, jdText: e.target.value }))}
                              placeholder="Paste JD content here…"
                              className="min-h-32 resize-none font-mono text-xs"
                              data-testid="textarea-jd"
                            />
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                        <div className="text-xs text-muted-foreground" data-testid="text-start-warning">
                          {startDisabled
                            ? "Add more detail to resume + JD to unlock the start button."
                            : "Ready."}
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="secondary"
                            onClick={() => setSetup(DEFAULT_SETUP)}
                            data-testid="button-reset-setup"
                          >
                            <TimerReset className="mr-2 h-4 w-4" />
                            Reset
                          </Button>
                          <Button
                            onClick={runAnalysis}
                            disabled={startDisabled}
                            className="gap-2"
                            data-testid="button-start"
                          >
                            Start interview
                            <ArrowRight className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  </Card>
                </motion.div>
              )}

              {state !== "START" && (
                <motion.div
                  key="loop"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.35 }}
                >
                  <Card className="card-brutal rounded-3xl p-5 md:p-7">
                    <div className="flex flex-col gap-5">
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center justify-between gap-4">
                          <h2 className="text-lg font-semibold tracking-tight" data-testid="text-question-title">
                            {state === "QUESTION_LOOP" ? "Question" : state.replace("_", " ")}
                          </h2>
                          <div className="flex items-center gap-2">
                            <Badge variant="outline" className="gap-1" data-testid="badge-qtype">
                              <Mic className="h-3.5 w-3.5" />
                              {question ? questionTypeLabel(question.type) : "—"}
                            </Badge>
                            <Badge variant="outline" className="gap-1" data-testid="badge-qdiff">
                              <ChevronRight className="h-3.5 w-3.5" />
                              {question ? difficultyLabel(question.difficulty) : difficultyLabel(difficulty)}
                            </Badge>
                          </div>
                        </div>
                        <p className="text-sm text-muted-foreground" data-testid="text-question-subtitle">
                          Answer fast, structured, and specific. The loop adapts.
                        </p>
                      </div>

                      {state === "RESUME_ANALYSIS" && (
                        <div className="rounded-2xl border bg-muted/25 p-4" data-testid="status-resume-analysis">
                          Extracting skills and project depth…
                        </div>
                      )}

                      {state === "JD_ALIGNMENT" && analysis && (
                        <div className="space-y-3" data-testid="panel-jd-alignment">
                          <div className="rounded-2xl border bg-muted/25 p-4">
                            <div className="text-sm font-medium" data-testid="text-analysis-title">
                              Alignment snapshot
                            </div>
                            <div className="mt-2 flex flex-wrap gap-2" data-testid="list-jd-priority">
                              {analysis.jdPriority.map((s) => (
                                <Badge key={s} variant="secondary" data-testid={`badge-jd-${s}`}>
                                  {s}
                                </Badge>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}

                      {state === "QUESTION_LOOP" && question && (
                        <div className="space-y-4" data-testid="panel-question-loop">
                          <div className="rounded-2xl border bg-card/40 p-4">
                            <div className="flex flex-wrap items-center gap-2">
                              {question.followUpOf ? (
                                <Badge variant="destructive" data-testid="badge-followup">
                                  Follow-up
                                </Badge>
                              ) : (
                                <Badge variant="secondary" data-testid="badge-primary-question">
                                  Primary
                                </Badge>
                              )}
                              <span className="text-xs text-muted-foreground" data-testid="text-time-limit">
                                Time limit: {question.timeLimitSec}s
                              </span>
                            </div>
                            <div className="mt-3 text-base leading-relaxed" data-testid="text-question">
                              {question.prompt}
                            </div>
                          </div>

                          <div className="space-y-2">
                            <div className="flex items-center justify-between">
                              <label className="text-xs font-medium text-muted-foreground" data-testid="label-answer">
                                Your answer
                              </label>
                              <span
                                className={cn("text-xs", timeLeft <= 10 ? "text-rose-500" : "text-muted-foreground")}
                                data-testid="text-time-left"
                              >
                                {timeLeft}s left
                              </span>
                            </div>
                            <Textarea
                              value={answer}
                              onChange={(e) => setAnswer(e.target.value)}
                              placeholder="Think, then write. Bullets help."
                              className="min-h-40 resize-none font-mono text-xs"
                              data-testid="textarea-answer"
                            />
                          </div>

                          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                            <div className="text-xs text-muted-foreground" data-testid="text-no-pause">
                              Timer cannot be paused.
                            </div>
                            <div className="flex items-center gap-2">
                              <Button
                                variant="secondary"
                                onClick={() => {
                                  stopTimer();
                                  setState("FINAL_EVALUATION");
                                }}
                                data-testid="button-end-early"
                              >
                                End now
                              </Button>
                              <Button
                                onClick={() => handleSubmitAnswer(false)}
                                className="gap-2"
                                data-testid="button-submit-answer"
                              >
                                Submit
                                <ArrowRight className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        </div>
                      )}

                      {state === "FINAL_EVALUATION" && (
                        <div className="space-y-3" data-testid="panel-final-eval">
                          <div className="rounded-2xl border bg-muted/25 p-4">
                            Final evaluation… no sugar-coating.
                            {termination.reason ? (
                              <div className="mt-2 text-xs text-muted-foreground" data-testid="text-termination-reason">
                                Termination reason: {termination.reason}
                              </div>
                            ) : null}
                          </div>
                        </div>
                      )}

                      {state === "REPORT_GENERATION" && (
                        <div className="rounded-2xl border bg-muted/25 p-4" data-testid="status-report-generation">
                          Generating report…
                        </div>
                      )}

                      {state === "END" && (
                        <div className="space-y-4" data-testid="panel-end">
                          <div className="rounded-2xl border bg-card/40 p-4">
                            <div className="flex items-center justify-between gap-4">
                              <div>
                                <div className="text-sm text-muted-foreground" data-testid="text-final-score-label">
                                  Final Interview Readiness Score
                                </div>
                                <div
                                  className={cn(
                                    "mt-1 text-3xl font-semibold tracking-tight",
                                    scoreToColor(overall),
                                  )}
                                  data-testid="text-final-score"
                                >
                                  {readiness}
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <BadgeCheck className="h-5 w-5" />
                                <Badge
                                  variant={scoreToBadge(overall).variant}
                                  className="text-xs"
                                  data-testid="badge-hiring-readiness"
                                >
                                  {scoreToBadge(overall).label}
                                </Badge>
                              </div>
                            </div>

                            <div className="mt-4 grid gap-3 md:grid-cols-3">
                              <div className="rounded-2xl border bg-muted/20 p-3">
                                <div className="text-xs text-muted-foreground" data-testid="text-total-time-label">
                                  Total time
                                </div>
                                <div className="mt-1 font-mono text-sm" data-testid="text-total-time">
                                  {fmtTime(totalTime)}
                                </div>
                              </div>
                              <div className="rounded-2xl border bg-muted/20 p-3">
                                <div className="text-xs text-muted-foreground" data-testid="text-overtime-label">
                                  Overtime
                                </div>
                                <div className="mt-1 font-mono text-sm" data-testid="text-overtime">
                                  {fmtTime(timeOver)}
                                </div>
                              </div>
                              <div className="rounded-2xl border bg-muted/20 p-3">
                                <div className="text-xs text-muted-foreground" data-testid="text-questions-label">
                                  Questions
                                </div>
                                <div className="mt-1 font-mono text-sm" data-testid="text-questions">
                                  {turns.length}
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className="grid gap-4 md:grid-cols-2">
                            <div className="rounded-2xl border bg-muted/20 p-4" data-testid="panel-strengths">
                              <div className="text-sm font-medium" data-testid="text-strengths-title">
                                Strengths
                              </div>
                              <ul
                                className="mt-3 space-y-2 text-sm text-muted-foreground"
                                data-testid="list-strengths"
                              >
                                <li>When you’re good, you’re concise and aligned.</li>
                                <li>Clear structure earns points fast.</li>
                                <li>Trade-offs and edge cases are the hiring signal.</li>
                              </ul>
                            </div>
                            <div className="rounded-2xl border bg-muted/20 p-4" data-testid="panel-weaknesses">
                              <div className="text-sm font-medium" data-testid="text-weaknesses-title">
                                Weaknesses
                              </div>
                              <ul
                                className="mt-3 space-y-2 text-sm text-muted-foreground"
                                data-testid="list-weaknesses"
                              >
                                <li>
                                  Primary gap:{" "}
                                  <span className="text-foreground">
                                    {weakestSkill ? weakestSkill.k.replace("_", " ") : "—"}
                                  </span>
                                </li>
                                <li>
                                  Time discipline:{" "}
                                  <span className="text-foreground">{timeOver > 0 ? "Needs work" : "Solid"}</span>
                                </li>
                                <li>Confidence without constraints is a red flag.</li>
                              </ul>
                            </div>
                          </div>

                          <div className="rounded-3xl border bg-card/40 p-4" data-testid="panel-improvement">
                            <div className="text-sm font-medium" data-testid="text-improvement-title">
                              Actionable improvement plan
                            </div>
                            <div className="mt-3 grid gap-3 md:grid-cols-3">
                              <div className="rounded-2xl border bg-muted/20 p-3">
                                <div className="text-xs text-muted-foreground" data-testid="text-plan-1-label">
                                  Next 48 hours
                                </div>
                                <div className="mt-1 text-sm" data-testid="text-plan-1">
                                  Write 6 answers using the 3-step structure. Timebox to 90s.
                                </div>
                              </div>
                              <div className="rounded-2xl border bg-muted/20 p-3">
                                <div className="text-xs text-muted-foreground" data-testid="text-plan-2-label">
                                  Next 7 days
                                </div>
                                <div className="mt-1 text-sm" data-testid="text-plan-2">
                                  Drill edge cases + trade-offs for your top JD skills.
                                </div>
                              </div>
                              <div className="rounded-2xl border bg-muted/20 p-3">
                                <div className="text-xs text-muted-foreground" data-testid="text-plan-3-label">
                                  Next 14 days
                                </div>
                                <div className="mt-1 text-sm" data-testid="text-plan-3">
                                  Run 3 full loops in Reality Check Mode and track scores.
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-4">
                            <Button variant="secondary" onClick={resetAll} data-testid="button-run-again">
                              Run again
                            </Button>
                            <Button
                              onClick={() => {
                                resetAll();
                              }}
                              className="gap-2"
                              data-testid="button-new-setup"
                            >
                              New setup
                              <ArrowRight className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  </Card>

                  <div className="mt-4">
                    <Card className="card-brutal rounded-3xl p-4" data-testid="panel-live-feedback">
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-2">
                          <span
                            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border bg-card/60"
                            data-testid="icon-feedback"
                          >
                            <ShieldAlert className="h-4 w-4" />
                          </span>
                          <div>
                            <div className="text-sm font-medium" data-testid="text-feedback-title">
                              Brutally honest feedback
                            </div>
                            <div className="text-xs text-muted-foreground" data-testid="text-feedback-subtitle">
                              After each answer, you’ll see what would fail a real loop.
                            </div>
                          </div>
                        </div>
                        <Badge variant="outline" className="gap-1" data-testid="badge-streak">
                          <ChevronRight className="h-3.5 w-3.5" />
                          Poor streak: {poorStreak}
                        </Badge>
                      </div>

                      <div className="mt-4 space-y-3" data-testid="list-turns">
                        {turns.length === 0 ? (
                          <div
                            className="rounded-2xl border bg-muted/20 p-4 text-sm text-muted-foreground"
                            data-testid="empty-turns"
                          >
                            No answers yet.
                          </div>
                        ) : (
                          turns
                            .slice()
                            .reverse()
                            .map((t, idx) => {
                              const score = Math.round(t.normalized * 100);
                              return (
                                <div
                                  key={t.question.id}
                                  className="rounded-2xl border bg-card/30 p-4"
                                  data-testid={`card-turn-${turns.length - 1 - idx}`}
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <Badge variant="secondary" data-testid={`badge-turn-type-${t.question.id}`}>
                                        {questionTypeLabel(t.question.type)}
                                      </Badge>
                                      <Badge variant="outline" data-testid={`badge-turn-difficulty-${t.question.id}`}>
                                        {difficultyLabel(t.question.difficulty)}
                                      </Badge>
                                      {t.question.followUpOf ? (
                                        <Badge
                                          variant="destructive"
                                          data-testid={`badge-turn-followup-${t.question.id}`}
                                        >
                                          Follow-up
                                        </Badge>
                                      ) : null}
                                    </div>
                                    <div className="flex items-center gap-3">
                                      <span
                                        className="text-xs text-muted-foreground"
                                        data-testid={`text-turn-time-${t.question.id}`}
                                      >
                                        {t.secondsUsed}s{t.overtimeSec > 0 ? ` (+${t.overtimeSec}s)` : ""}
                                      </span>
                                      <span
                                        className={cn("text-sm font-semibold", scoreToColor(t.normalized))}
                                        data-testid={`text-turn-score-${t.question.id}`}
                                      >
                                        {score}
                                      </span>
                                    </div>
                                  </div>

                                  <div className="mt-3 text-sm" data-testid={`text-turn-feedback-${t.question.id}`}>
                                    {t.feedback}
                                  </div>

                                  <div
                                    className="mt-3 grid gap-2 md:grid-cols-5"
                                    data-testid={`grid-turn-rubric-${t.question.id}`}
                                  >
                                    {(
                                      [
                                        ["accuracy", t.rubric.accuracy],
                                        ["clarity", t.rubric.clarity],
                                        ["depth", t.rubric.depth],
                                        ["relevance", t.rubric.relevance],
                                        ["time_efficiency", t.rubric.time_efficiency],
                                      ] as const
                                    ).map(([k, v]) => (
                                      <div key={k} className="rounded-xl border bg-muted/20 px-3 py-2">
                                        <div
                                          className="text-[11px] text-muted-foreground"
                                          data-testid={`text-rubric-${k}-${t.question.id}`}
                                        >
                                          {k.replace("_", " ")}
                                        </div>
                                        <div
                                          className="mt-1 font-mono text-xs"
                                          data-testid={`text-rubric-value-${k}-${t.question.id}`}
                                        >
                                          {Math.round(v * 100)}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              );
                            })
                        )}
                      </div>
                    </Card>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>

          <aside className="space-y-4">
            <Card className="card-brutal rounded-3xl p-5" data-testid="panel-insights">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-medium" data-testid="text-insights-title">
                    Live metrics
                  </div>
                  <div className="text-xs text-muted-foreground" data-testid="text-insights-subtitle">
                    Your score updates each turn.
                  </div>
                </div>
                <Badge variant="outline" className="gap-1" data-testid="badge-readiness-mini">
                  <Gauge className="h-3.5 w-3.5" />
                  {readiness}
                </Badge>
              </div>

              <div className="mt-4 space-y-3">
                <div className="rounded-2xl border bg-muted/20 p-3" data-testid="metric-overall">
                  <div className="text-xs text-muted-foreground" data-testid="text-metric-overall-label">
                    Overall score
                  </div>
                  <div className="mt-1 flex items-center justify-between">
                    <div className={cn("text-lg font-semibold", scoreToColor(overall))} data-testid="text-metric-overall-value">
                      {readiness}
                    </div>
                    <div className="w-40">
                      <Progress value={readiness} data-testid="progress-overall" />
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border bg-muted/20 p-3" data-testid="metric-termination">
                  <div className="text-xs text-muted-foreground" data-testid="text-metric-termination-label">
                    Termination
                  </div>
                  <div className="mt-1 text-sm" data-testid="text-metric-termination-value">
                    {termination.shouldTerminate ? (
                      <span className="text-rose-500">Armed: {termination.reason}</span>
                    ) : (
                      <span className="text-emerald-500">Safe</span>
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border bg-muted/20 p-3" data-testid="metric-timer">
                  <div className="text-xs text-muted-foreground" data-testid="text-metric-timer-label">
                    Timer discipline
                  </div>
                  <div className="mt-1 text-sm" data-testid="text-metric-timer-value">
                    {timeOver > 0 ? "Overtime detected" : "On time"}
                    <span className="ml-2 text-xs text-muted-foreground">({fmtTime(timeOver)})</span>
                  </div>
                </div>

                <div className="rounded-2xl border bg-muted/20 p-3" data-testid="metric-focus">
                  <div className="text-xs text-muted-foreground" data-testid="text-metric-focus-label">
                    Focus gap
                  </div>
                  <div className="mt-1 text-sm" data-testid="text-metric-focus-value">
                    {weakestSkill ? weakestSkill.k.replace("_", " ") : "—"}
                  </div>
                </div>
              </div>
            </Card>

            <Card className="card-brutal rounded-3xl p-5" data-testid="panel-rules">
              <div className="text-sm font-medium" data-testid="text-rules-title">
                Rules
              </div>
              <div className="mt-3 space-y-2 text-sm text-muted-foreground" data-testid="list-rules">
                <div className="flex items-start gap-2">
                  <span
                    className="mt-0.5 inline-flex h-5 w-5 items-center justify-center rounded-md border bg-card/60"
                    data-testid="icon-rule-1"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </span>
                  <div data-testid="text-rule-1">Each question has a fixed timer (no pause).</div>
                </div>
                <div className="flex items-start gap-2">
                  <span
                    className="mt-0.5 inline-flex h-5 w-5 items-center justify-center rounded-md border bg-card/60"
                    data-testid="icon-rule-2"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </span>
                  <div data-testid="text-rule-2">Overtime reduces accuracy/relevance scores.</div>
                </div>
                <div className="flex items-start gap-2">
                  <span
                    className="mt-0.5 inline-flex h-5 w-5 items-center justify-center rounded-md border bg-card/60"
                    data-testid="icon-rule-3"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </span>
                  <div data-testid="text-rule-3">3 consecutive poor answers can terminate the interview.</div>
                </div>
                <div className="flex items-start gap-2">
                  <span
                    className="mt-0.5 inline-flex h-5 w-5 items-center justify-center rounded-md border bg-card/60"
                    data-testid="icon-rule-4"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </span>
                  <div data-testid="text-rule-4">Follow-ups are triggered by your weakest rubric dimension.</div>
                </div>
              </div>
            </Card>

            <Card className="card-brutal rounded-3xl p-5" data-testid="panel-safety">
              <div className="flex items-start gap-3">
                <span
                  className="mt-0.5 inline-flex h-9 w-9 items-center justify-center rounded-xl border bg-card/60"
                  data-testid="icon-safety"
                >
                  <ShieldAlert className="h-4 w-4" />
                </span>
                <div>
                  <div className="text-sm font-medium" data-testid="text-safety-title">
                    Prototype note
                  </div>
                  <div className="mt-1 text-sm text-muted-foreground" data-testid="text-safety-subtitle">
                    This is a frontend mockup. It simulates the state machine, timing, scoring, and follow-ups locally.
                  </div>
                </div>
              </div>
            </Card>
          </aside>
        </div>
      </main>
    </div>
  );
}
