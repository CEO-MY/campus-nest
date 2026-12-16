"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Sparkles, Award } from "lucide-react";

export default function LogoPreviewPage() {
  const [lockedIn, setLockedIn] = useState(false);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-12 px-4 sm:px-6 lg:px-8 font-sans">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-8 pb-4 border-b border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-emerald-400 text-xs font-semibold uppercase tracking-wider flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" /> Perfecting The Vision
              </span>
            </div>
            <h1 className="text-3xl font-extrabold text-white mt-1">
              Reuniting 2B&apos;s Soul with The Scholar&apos;s Crest
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Restoring the peaked golden gable roof, the warm glowing room window, and the upward-sweeping nest wings—crowned with the Scholar&apos;s Crest!
            </p>
          </div>
          <Link
            href="/login"
            className="flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white px-3 py-2 bg-slate-800 rounded-lg border border-slate-700 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Login
          </Link>
        </div>

        {/* The Masterpiece Center Stage */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
          
          {/* THE MASTER LOGO */}
          <div
            className="rounded-3xl p-8 bg-gradient-to-b from-slate-900 to-slate-950 border-2 border-emerald-500 ring-4 ring-emerald-500/20 shadow-2xl shadow-emerald-500/20 transition-all"
          >
            <div className="flex justify-between items-center mb-6">
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5 text-amber-400" />
                The Master CampusNest Crest
              </span>
              <div className="w-6 h-6 rounded-full bg-emerald-500 flex items-center justify-center text-slate-950">
                <Check className="w-4 h-4 stroke-[3]" />
              </div>
            </div>

            {/* Canvas */}
            <div className="w-full h-56 bg-slate-950 rounded-2xl flex items-center justify-center border border-slate-800 p-6 relative overflow-hidden">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-emerald-500/10 via-transparent to-transparent pointer-events-none" />
              
              <div className="flex flex-col items-center relative z-10">
                <svg width="100" height="100" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
                  {/* 🎓 OVER THE TOP: The Scholar's Crest (Mortarboard Crown) */}
                  <path d="M50 7L70 16L50 25L30 16L50 7Z" fill="#F59E0B" />
                  <path d="M70 16V24" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round" />
                  <circle cx="70" cy="25" r="1.5" fill="#F59E0B" />

                  {/* 🏢 LEFT HOSTEL BLOCK */}
                  <path d="M22 44C22 42.8954 22.8954 42 24 42H36C37.1046 42 38 42.8954 38 44V72H22V44Z" fill="#047857" />
                  <rect x="27" y="48" width="6" height="6" rx="1.5" fill="#A7F3D0" />
                  <rect x="27" y="58" width="6" height="6" rx="1.5" fill="#A7F3D0" />

                  {/* 🏛️ CENTER PEAKED HOSTEL TOWER (From 2B) */}
                  <path d="M42 30L50 21L58 30V72H42V30Z" fill="#10B981" />
                  {/* Golden Peaked Gable Roofline */}
                  <path d="M39 32L50 20L61 32" stroke="#F59E0B" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />

                  {/* 💡 WARM GLOWING WINDOW (The feeling of home) */}
                  <rect x="46" y="36" width="8" height="8" rx="2" fill="#FEF08A" />
                  <rect x="46" y="48" width="8" height="8" rx="2" fill="#ECFDF5" />

                  {/* 🚪 WELCOMING ARCHED ENTRANCE */}
                  <path d="M46 72V60C46 58 48 56.5 50 56.5C52 56.5 54 58 54 60V72H46Z" fill="#064E3B" />

                  {/* 🏢 RIGHT HOSTEL BLOCK */}
                  <path d="M62 38C62 36.8954 62.8954 36 64 36H76C77.1046 36 78 36.8954 78 38V72H62V38Z" fill="#059669" />
                  <rect x="67" y="44" width="6" height="6" rx="1.5" fill="#A7F3D0" />
                  <rect x="67" y="54" width="6" height="6" rx="1.5" fill="#A7F3D0" />

                  {/* 🪺 THE UPWARD-SWEEPING SHELTERING NEST WINGS (From 2B) */}
                  {/* Outer sweeping wing curve wrapping high up the sides */}
                  <path d="M12 58C14 78 32 88 50 88C68 88 86 78 88 58" stroke="#10B981" strokeWidth="5.5" strokeLinecap="round" />
                  {/* Inner woven nest strand */}
                  <path d="M20 66C24 80 36 85 50 85C64 85 76 80 80 66" stroke="#34D399" strokeWidth="3" strokeLinecap="round" strokeDasharray="6 3" />
                  {/* Golden base foundation highlight */}
                  <path d="M32 83C38 86.5 44 87.5 50 87.5C56 87.5 62 86.5 68 83" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round" />
                </svg>

                {/* Typography */}
                <div className="mt-3 text-center">
                  <span className="text-xl font-black tracking-tight text-white font-sans">
                    Campus<span className="text-emerald-400">Nest</span>
                  </span>
                  <p className="text-[10px] uppercase tracking-widest text-slate-400 font-semibold mt-0.5">
                    Verified Student Living
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Breakdown of What Was Reunited */}
          <div className="space-y-4">
            <h3 className="text-lg font-bold text-white">
              Every Favorite Element Reunited:
            </h3>

            <div className="space-y-3">
              <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-400 flex items-center justify-center font-bold text-xs shrink-0">
                  🎓
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white">The Scholar&apos;s Cap Crown</h4>
                  <p className="text-[11px] text-slate-400">
                    Hovering gracefully above, immediately signaling university student focus.
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-400 flex items-center justify-center font-bold text-xs shrink-0">
                  🏠
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white">Peaked Golden Gable Roof (Restored!)</h4>
                  <p className="text-[11px] text-slate-400">
                    The center tower is no longer flat—it has the golden architectural gable line from 2B.
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-400 flex items-center justify-center font-bold text-xs shrink-0">
                  💡
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white">Glowing Room Window & Archway (Restored!)</h4>
                  <p className="text-[11px] text-slate-400">
                    Warm amber light inside the room + a welcoming open doorway into the hostel.
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center font-bold text-xs shrink-0">
                  🪺
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white">High Sweeping Nest Wings (Restored!)</h4>
                  <p className="text-[11px] text-slate-400">
                    The nest curves wrap high up the sides like sheltering arms protecting the campus.
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-2">
              <button
                onClick={() => setLockedIn(true)}
                className="w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white font-bold text-sm shadow-lg shadow-emerald-500/20 transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <Check className="w-4 h-4 stroke-[3]" />
                {lockedIn ? "Master Logo Active in App ✓" : "Lock In This Master Logo"}
              </button>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
