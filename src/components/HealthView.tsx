import { useState } from "react";
import {
  ExternalLink,
  HeartPulse,
  Mic,
  PlaySquare,
  Search,
  Volume2,
} from "lucide-react";
import type { YouTubeSuggestion } from "../types/jarvis";

interface HealthTopic {
  id: string;
  title: string;
  category: string;
  summary: string;
  tips: string[];
  whenToSeeDoctor: string;
  videos: YouTubeSuggestion[];
}

const DOCTOR_HEALTH_LIBRARY: HealthTopic[] = [
  {
    id: "hydration",
    title: "Daily Hydration",
    category: "Preventive Care",
    summary:
      "Staying consistently hydrated supports focus, digestion, temperature control, and healthy kidney function. Sip water steadily throughout the day instead of drinking large amounts all at once.",
    tips: [
      "Start your morning with one glass of plain water before tea or coffee.",
      "Aim for pale yellow urine as a simple daily hydration check.",
      "Increase fluids and electrolytes during hot weather, exercise, or mild fever.",
      "Limit sugary drinks and excessive caffeine late in the afternoon.",
    ],
    whenToSeeDoctor:
      "Seek medical care if you experience dizziness, confusion, dark urine, or cannot keep fluids down for more than 24 hours.",
    videos: [
      {
        title: "How much water do you actually need?",
        query: "doctor explains daily water intake hydration",
        url: "https://www.youtube.com/results?search_query=doctor+explains+daily+water+intake+hydration",
        reason: "Evidence-based hydration basics from physicians.",
      },
      {
        title: "Signs of dehydration to watch for",
        query: "signs of dehydration doctor advice",
        url: "https://www.youtube.com/results?search_query=signs+of+dehydration+doctor+advice",
        reason: "Practical warning cues and safe rehydration.",
      },
    ],
  },
  {
    id: "sleep",
    title: "Better Sleep Hygiene",
    category: "Rest & Recovery",
    summary:
      "Quality sleep repairs memory, immunity, and mood regulation. Most adults feel best with seven to nine consistent hours on a regular wake schedule.",
    tips: [
      "Keep the same wake-up time every day, including weekends.",
      "Dim bright overhead lights and avoid phone screens 45 minutes before bed.",
      "Keep the bedroom cool, quiet, and dark.",
      "Avoid heavy meals and caffeine within six hours of bedtime.",
    ],
    whenToSeeDoctor:
      "Consult a doctor if insomnia lasts more than a few weeks, or if loud snoring and daytime exhaustion suggest sleep apnea.",
    videos: [
      {
        title: "Doctor sleep hygiene checklist",
        query: "sleep hygiene tips doctor advice",
        url: "https://www.youtube.com/results?search_query=sleep+hygiene+tips+doctor+advice",
        reason: "Daily habits that improve deep sleep naturally.",
      },
      {
        title: "Fall asleep faster with breathing",
        query: "4-7-8 breathing exercise for sleep",
        url: "https://www.youtube.com/results?search_query=4-7-8+breathing+exercise+for+sleep",
        reason: "Guided evening relaxation routine.",
      },
    ],
  },
  {
    id: "posture",
    title: "Back & Desk Posture",
    category: "Musculoskeletal",
    summary:
      "Long hours sitting tighten hip flexors and strain the lower back and neck. Small hourly movement breaks protect your spine far better than trying to sit rigidly all day.",
    tips: [
      "Position your monitor top near eye level and keep shoulders relaxed.",
      "Keep feet flat on the floor with knees roughly at a 90-degree angle.",
      "Stand, stretch your chest, and walk for two minutes every 45 to 60 minutes.",
      "Strengthen your core and upper back with gentle daily mobility work.",
    ],
    whenToSeeDoctor:
      "See a physician promptly for numbness, tingling down the legs, sharp worsening pain, or back pain after an injury.",
    videos: [
      {
        title: "5-minute desk posture reset",
        query: "physical therapist 5 minute desk posture stretch",
        url: "https://www.youtube.com/results?search_query=physical+therapist+5+minute+desk+posture+stretch",
        reason: "Guided stretches for neck and lower back relief.",
      },
      {
        title: "How to fix rounded shoulders",
        query: "doctor physical therapist fix rounded shoulders exercises",
        url: "https://www.youtube.com/results?search_query=doctor+physical+therapist+fix+rounded+shoulders+exercises",
        reason: "Simple strengthening moves for daily desk workers.",
      },
    ],
  },
  {
    id: "heart-walking",
    title: "Heart Health & Daily Walking",
    category: "Cardiovascular",
    summary:
      "Brisk daily walking is one of the safest, highest-return habits for heart health, blood sugar stability, and mental clarity. Even short post-meal walks make a measurable difference.",
    tips: [
      "Aim for at least 30 minutes of brisk walking most days of the week.",
      "Take a gentle 10-minute walk after lunch or dinner to steady blood sugar.",
      "Monitor blood pressure periodically if you have a family history.",
      "Favor whole grains, leafy greens, nuts, and moderate salt intake.",
    ],
    whenToSeeDoctor:
      "Get immediate emergency care for chest pressure, pain spreading to the arm or jaw, sudden shortness of breath, or fainting.",
    videos: [
      {
        title: "Heart-healthy daily habits",
        query: "cardiologist daily habits for heart health",
        url: "https://www.youtube.com/results?search_query=cardiologist+daily+habits+for+heart+health",
        reason: "Cardiologist overview of practical prevention.",
      },
      {
        title: "Why walking after meals helps",
        query: "benefits of walking after meals doctor explains",
        url: "https://www.youtube.com/results?search_query=benefits+of+walking+after+meals+doctor+explains",
        reason: "How short walks improve blood sugar and digestion.",
      },
    ],
  },
  {
    id: "eye-care",
    title: "Digital Eye Strain Relief",
    category: "Vision",
    summary:
      "Extended screen focus cuts your blink rate in half, leading to dry eyes, blurred focus, and tension headaches. Regular distance breaks let the eye muscles reset.",
    tips: [
      "Follow the 20-20-20 rule: every 20 minutes, look 20 feet away for 20 seconds.",
      "Keep screens slightly below eye level and about an arm's length away.",
      "Match screen brightness to the room so you are not squinting into glare.",
      "Consciously blink more often during long reading or video sessions.",
    ],
    whenToSeeDoctor:
      "Schedule an eye exam for sudden vision changes, eye pain, persistent redness, or frequent headaches.",
    videos: [
      {
        title: "Ophthalmologist eye strain tips",
        query: "ophthalmologist digital eye strain 20 20 20 rule",
        url: "https://www.youtube.com/results?search_query=ophthalmologist+digital+eye+strain+20+20+20+rule",
        reason: "Quick protective routines for screen users.",
      },
      {
        title: "Simple eye relaxation exercises",
        query: "eye exercises for tired eyes doctor",
        url: "https://www.youtube.com/results?search_query=eye+exercises+for+tired+eyes+doctor",
        reason: "Safe comfort techniques for dry or fatigued eyes.",
      },
    ],
  },
  {
    id: "stress-breathing",
    title: "Stress & Calm Breathing",
    category: "Mental Wellness",
    summary:
      "Slow, extended exhales signal your nervous system to step down from stress mode, lowering heart rate within minutes. Short daily pauses build resilience over time.",
    tips: [
      "Try box breathing: inhale 4 seconds, hold 4, exhale 4, hold 4.",
      "Step outside into daylight for 10 minutes during midday stress.",
      "Break overwhelming goals into one single 15-minute next action.",
      "Protect short tech-free breaks before sleep and after waking.",
    ],
    whenToSeeDoctor:
      "Reach out to a healthcare professional if anxiety or low mood interferes with sleep, work, or daily life for more than two weeks.",
    videos: [
      {
        title: "Guided calm breathing reset",
        query: "box breathing exercise guided 5 minutes",
        url: "https://www.youtube.com/results?search_query=box+breathing+exercise+guided+5+minutes",
        reason: "Immediate nervous system downshift practice.",
      },
      {
        title: "Managing everyday stress",
        query: "doctor explains stress management techniques",
        url: "https://www.youtube.com/results?search_query=doctor+explains+stress+management+techniques",
        reason: "Evidence-backed habits for calmer days.",
      },
    ],
  },
];

interface HealthViewProps {
  onSpeakSummary: (text: string) => void;
  onAskHealthTopic: (topic: string) => void;
}

export function HealthView({ onSpeakSummary, onAskHealthTopic }: HealthViewProps) {
  const [selectedId, setSelectedId] = useState(DOCTOR_HEALTH_LIBRARY[0].id);
  const [query, setQuery] = useState("");

  const activeTopic =
    DOCTOR_HEALTH_LIBRARY.find((t) => t.id === selectedId) ||
    DOCTOR_HEALTH_LIBRARY[0];

  const handleAsk = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = query.trim();
    if (!cleaned) return;
    onAskHealthTopic(
      `Give me doctor health tips, a short spoken summary, and related YouTube video suggestions about: ${cleaned}`
    );
    setQuery("");
  };

  return (
    <div className="h-full overflow-y-auto px-4 md:px-8 py-6">
      <div className="max-w-5xl mx-auto space-y-6 pb-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Doctor Health Tips &amp; Videos
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Browse everyday wellness guides with spoken summaries and related YouTube videos, or ask Jarvis about any health topic.
          </p>
        </div>

        {/* Ask live health question */}
        <form
          onSubmit={handleAsk}
          className="flex flex-col sm:flex-row gap-2.5 p-3 rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md"
        >
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ask about any health topic (e.g. cold recovery, knee stretch, vitamin D)..."
              className="w-full pl-9 pr-3 py-2 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={!query.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
          >
            <Mic className="w-4 h-4" />
            <span>Ask &amp; summarize</span>
          </button>
        </form>

        {/* Topic grid + detail panel */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-4 space-y-1.5">
            {DOCTOR_HEALTH_LIBRARY.map((topic) => {
              const active = topic.id === activeTopic.id;
              return (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => setSelectedId(topic.id)}
                  className={`w-full text-left px-4 py-3 rounded-xl border transition-colors ${
                    active
                      ? "border-blue-500/50 bg-blue-50/70 dark:bg-blue-500/10"
                      : "border-sky-200/80 dark:border-sky-400/18 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md hover:border-slate-300 dark:hover:border-white/[0.15]"
                  }`}
                >
                  <div className="text-sm font-medium text-slate-900 dark:text-white">
                    {topic.title}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {topic.category}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-8 rounded-2xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <HeartPulse className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {activeTopic.category}
                  </div>
                  <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
                    {activeTopic.title}
                  </h2>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  onSpeakSummary(
                    `${activeTopic.title}. ${activeTopic.summary} Key tips: ${activeTopic.tips.join(" ")}`
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Listen to summary</span>
              </button>
            </div>

            <p className="text-[15px] leading-relaxed text-slate-700 dark:text-slate-200">
              {activeTopic.summary}
            </p>

            <div className="pt-4 border-t border-sky-200/70 dark:border-sky-400/14">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-2.5">
                Practical tips
              </h3>
              <ul className="space-y-2 list-disc pl-5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {activeTopic.tips.map((tip, idx) => (
                  <li key={idx}>{tip}</li>
                ))}
              </ul>
            </div>

            <div className="pt-4 border-t border-sky-200/70 dark:border-sky-400/14">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
                <PlaySquare className="w-4 h-4 text-red-600 dark:text-red-400" />
                <span>Related YouTube videos</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {activeTopic.videos.map((vid) => (
                  <a
                    key={vid.url}
                    href={vid.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group p-3.5 rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-slate-50/70 dark:bg-white/[0.02] hover:border-slate-300 dark:hover:border-white/[0.2] transition-colors flex flex-col justify-between gap-2"
                  >
                    <div>
                      <div className="text-sm font-medium text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                        {vid.title}
                      </div>
                      {vid.reason && (
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-snug">
                          {vid.reason}
                        </p>
                      )}
                    </div>
                    <div className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400">
                      <span>Watch on YouTube</span>
                      <ExternalLink className="w-3 h-3" />
                    </div>
                  </a>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-sky-200/70 dark:border-sky-400/14 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              <strong className="font-medium text-slate-700 dark:text-slate-300">
                When to see a doctor:
              </strong>{" "}
              {activeTopic.whenToSeeDoctor} General wellness guidance only—consult a qualified healthcare professional for diagnosis or urgent symptoms.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
