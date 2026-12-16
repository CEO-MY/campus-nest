import React from "react";
import Link from "next/link";

interface LogoProps {
  className?: string;
  size?: "sm" | "md" | "lg";
  showText?: boolean;
  href?: string;
}

export function CampusNestIcon({ className = "w-10 h-10" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      {/* 🎓 The Scholar's Crest (Mortarboard Crown) */}
      <path d="M50 7L70 16L50 25L30 16L50 7Z" fill="#F59E0B" />
      <path d="M70 16V24" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="70" cy="25" r="1.5" fill="#F59E0B" />

      {/* 🏢 LEFT HOSTEL BLOCK */}
      <path d="M22 44C22 42.8954 22.8954 42 24 42H36C37.1046 42 38 42.8954 38 44V72H22V44Z" fill="#047857" />
      <rect x="27" y="48" width="6" height="6" rx="1.5" fill="#A7F3D0" />
      <rect x="27" y="58" width="6" height="6" rx="1.5" fill="#A7F3D0" />

      {/* 🏛️ CENTER PEAKED HOSTEL TOWER */}
      <path d="M42 30L50 21L58 30V72H42V30Z" fill="#10B981" />
      {/* Golden Peaked Gable Roofline */}
      <path d="M39 32L50 20L61 32" stroke="#F59E0B" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />

      {/* 💡 WARM GLOWING WINDOW */}
      <rect x="46" y="36" width="8" height="8" rx="2" fill="#FEF08A" />
      <rect x="46" y="48" width="8" height="8" rx="2" fill="#ECFDF5" />

      {/* 🚪 WELCOMING ARCHED ENTRANCE */}
      <path d="M46 72V60C46 58 48 56.5 50 56.5C52 56.5 54 58 54 60V72H46Z" fill="#064E3B" />

      {/* 🏢 RIGHT HOSTEL BLOCK */}
      <path d="M62 38C62 36.8954 62.8954 36 64 36H76C77.1046 36 78 36.8954 78 38V72H62V38Z" fill="#059669" />
      <rect x="67" y="44" width="6" height="6" rx="1.5" fill="#A7F3D0" />
      <rect x="67" y="54" width="6" height="6" rx="1.5" fill="#A7F3D0" />

      {/* 🪺 THE UPWARD-SWEEPING SHELTERING NEST WINGS */}
      <path d="M12 58C14 78 32 88 50 88C68 88 86 78 88 58" stroke="#10B981" strokeWidth="5.5" strokeLinecap="round" />
      <path d="M20 66C24 80 36 85 50 85C64 85 76 80 80 66" stroke="#34D399" strokeWidth="3" strokeLinecap="round" strokeDasharray="6 3" />
      <path d="M32 83C38 86.5 44 87.5 50 87.5C56 87.5 62 86.5 68 83" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({
  className = "",
  size = "md",
  showText = true,
  href = "/",
}: LogoProps) {
  const iconSizes = {
    sm: "w-8 h-8",
    md: "w-11 h-11",
    lg: "w-14 h-14",
  };

  const textSizes = {
    sm: "text-lg",
    md: "text-2xl",
    lg: "text-3xl",
  };

  const content = (
    <div className={`flex items-center gap-3 ${className}`}>
      <CampusNestIcon className={iconSizes[size]} />
      {showText && (
        <div className="flex flex-col">
          <span className={`font-black tracking-tight text-on-surface ${textSizes[size]}`}>
            Campus<span className="text-secondary">Nest</span>
          </span>
          {size !== "sm" && (
            <span className="text-[10px] uppercase tracking-wider text-on-surface-variant font-bold -mt-1">
              Verified Hostels
            </span>
          )}
        </div>
      )}
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="inline-block transition-transform hover:scale-[1.02]">
        {content}
      </Link>
    );
  }

  return content;
}
export default Logo;
