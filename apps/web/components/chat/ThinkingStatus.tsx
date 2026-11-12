"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

const thinkingStates = [
  "Understanding your question...",
  "Consulting Islamic sources...",
  "Preparing a thoughtful response...",
];

export const TOOL_STATUS: Record<string, string> = {
  retrieve: "Searching the Quran and Hadith...",
  search_scripture: "Searching the Quran and Hadith...",
  get_passage: "Reading the source...",
  hijri_date: "Converting the date...",
  convert_date: "Converting the date...",
  play_quran_audio: "Preparing the recitation...",
  ramadan_calendar: "Building the Ramadan timetable...",
  prayer_times: "Calculating prayer times...",
  zakat_calculator: "Calculating zakat...",
  faraid_calculator: "Calculating inheritance shares...",
};

/** Shows what the assistant is doing right now (live tool status), else rotates generic messages. */
export default function ThinkingStatus({ status }: { status?: string }) {
  const [currentState, setCurrentState] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setCurrentState((prev) => (prev + 1) % thinkingStates.length), 3000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="flex items-center gap-2 text-sm text-muted-foreground animate-fade-in">
      <Loader2 className="h-4 w-4 animate-spin" />
      <span key={status ?? currentState} className="animate-fade-in">{status ?? thinkingStates[currentState]}</span>
    </div>
  );
}
