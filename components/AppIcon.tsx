"use client";

import React from "react";

interface AppIconProps {
  name: string;
  className?: string;
}

/**
 * Custom offline Bold Rounded Solid SVG icon set tailored to CampusNest.
 * Zero external Google Fonts / CDN dependency.
 */
export function AppIcon({ name, className = "" }: AppIconProps) {
  const key = name.trim();
  const baseClass = `inline-block shrink-0 align-middle w-[1em] h-[1em] leading-none ${className}`;

  const renderSvg = () => {
    switch (key) {
      // 1. Escrow Shield = B (Rosette Seal - Bold Solid)
      case "verified":
      case "verified_user":
      case "gpp_good":
      case "shield":
      case "shield_with_heart":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M12 1.75c.9 0 1.72.46 2.2 1.2l.48.75c.33.52.9.84 1.52.86l.89.03c.88.03 1.67.53 2.05 1.32l.39.8c.27.56.8.95 1.41 1.04l.88.14c.87.14 1.56.81 1.7 1.68l.14.88c.1.61.49 1.14 1.05 1.41l.8.39c.79.38 1.29 1.17 1.32 2.05l.03.89c.02.62.34 1.19.86 1.52l.75.48c.74.48 1.2 1.3 1.2 2.2" opacity="0" />
            <path d="M21.48 10.22 20.1 8.84a1.5 1.5 0 0 1-.44-1.06V5.82c0-1.05-.85-1.9-1.9-1.9h-1.96c-.4 0-.78-.16-1.06-.44L13.36 2.1a1.9 1.9 0 0 0-2.72 0L9.26 3.48c-.28.28-.66.44-1.06.44H6.24c-1.05 0-1.9.85-1.9 1.9v1.96c0 .4-.16.78-.44 1.06l-1.38 1.38a1.9 1.9 0 0 0 0 2.72l1.38 1.38c.28.28.44.66.44 1.06v1.96c0 1.05.85 1.9 1.9 1.9H8.2c.4 0 .78.16 1.06.44l1.38 1.38a1.9 1.9 0 0 0 2.72 0l1.38-1.38c.28-.28.66-.44 1.06-.44h1.96c1.05 0 1.9-.85 1.9-1.9v-1.96c0-.4.16-.78.44-1.06l1.38-1.38a1.9 1.9 0 0 0 0-2.72Zm-5.16.47-4.8 4.8a1 1 0 0 1-1.42 0l-2.4-2.4a1 1 0 1 1 1.42-1.42l1.69 1.7 4.09-4.1a1 1 0 1 1 1.42 1.42Z" />
          </svg>
        );

      // 2. Escrow Lock = C (Timed Escrow Lock - Bold Solid)
      case "lock":
      case "lock_clock":
      case "lock_person":
      case "shield_locked":
      case "security":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M12.5 2A4.5 4.5 0 0 0 8 6.5V9H6.5A2.5 2.5 0 0 0 4 11.5v7A2.5 2.5 0 0 0 6.5 21h5.84a6.5 6.5 0 0 1 5.66-9.7V6.5A4.5 4.5 0 0 0 13.5 2h-1Zm2.5 7H10V6.5a2.5 2.5 0 0 1 5 0V9Z" />
            <path d="M18 12.5a4.75 4.75 0 1 0 0 9.5 4.75 4.75 0 0 0 0-9.5Zm1.45 5.95a.75.75 0 0 1-1.06 0l-1.14-1.14V15a.75.75 0 0 1 1.5 0v1.69l.7.7a.75.75 0 0 1 0 1.06Z" />
          </svg>
        );

      // 3. Hostel Building = A (Multi-Story Hostel - Bold Solid)
      case "apartment":
      case "domain":
      case "gite":
      case "hotel":
      case "add_business":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M17.5 2h-11A2.5 2.5 0 0 0 4 4.5V21a1 1 0 0 0 1 1h4.5v-4.25a.75.75 0 0 1 .75-.75h3.5a.75.75 0 0 1 .75.75V22H19a1 1 0 0 0 1-1V4.5A2.5 2.5 0 0 0 17.5 2ZM9.5 14H8v-1.75h1.5V14Zm0-4H8V8.25h1.5V10Zm0-4H8V4.25h1.5V6Zm3.25 8h-1.5v-1.75h1.5V14Zm0-4h-1.5V8.25h1.5V10Zm0-4h-1.5V4.25h1.5V6ZM16 14h-1.5v-1.75H16V14Zm0-4h-1.5V8.25H16V10Zm0-4h-1.5V4.25H16V6Z" />
          </svg>
        );

      case "home":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M12.64 2.5a1 1 0 0 0-1.28 0l-8 6.67A1 1 0 0 0 3 9.94V20a2 2 0 0 0 2 2h4.25a.75.75 0 0 0 .75-.75v-5.5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v5.5c0 .41.34.75.75.75H19a2 2 0 0 0 2-2V9.94a1 1 0 0 0-.36-.77l-8-6.67Z" />
          </svg>
        );

      // 4. Room & Bed = A (Single Headboard Bed - Bold Solid)
      case "bed":
      case "single_bed":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M3 5a1 1 0 0 1 1 1v5h3V8.5A1.5 1.5 0 0 1 8.5 7h10A3.5 3.5 0 0 1 22 10.5V19a1 1 0 1 1-2 0v-2H4v2a1 1 0 1 1-2 0V6a1 1 0 0 1 1-1Zm17 7.5V15H4v-2.5h16Z" />
          </svg>
        );

      // 5. Campus Agent = A (Verified Person Badge - Bold Solid)
      case "support_agent":
      case "badge":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M9.5 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8Zm0 10c3.6 0 6.5 2.13 6.5 5.25V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-1.75C3 15.13 5.9 13 9.5 13Zm12.28-3.72a1 1 0 0 0-1.41-1.41L17.5 10.7l-1.12-1.12a1 1 0 1 0-1.41 1.42l1.82 1.82a1 1 0 0 0 1.42 0l3.57-3.54Z" />
          </svg>
        );

      // 6. MoMo & Payouts Wallet = A (Mobile Money Phone - Bold Solid)
      case "account_balance_wallet":
      case "payments":
      case "account_balance":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M7.5 2h9A2.5 2.5 0 0 1 19 4.5v15a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 5 19.5v-15A2.5 2.5 0 0 1 7.5 2ZM12 18.25a1 1 0 1 0 0 2 1 1 0 0 0 0-2Zm-.75-11.4v.6c-1.15.23-2 .99-2 2.02 0 1.24.97 1.84 2.41 2.18 1.07.25 1.39.55 1.39.96 0 .45-.45.77-1.16.77-.78 0-1.26-.31-1.45-.82a.85.85 0 0 0-1.59.58c.33.94 1.15 1.54 2.29 1.72v.64a.75.75 0 0 0 1.5 0v-.64c1.21-.23 2.05-1.01 2.05-2.1 0-1.35-.98-1.93-2.46-2.27-1.03-.24-1.34-.48-1.34-.9 0-.4.38-.68 1.02-.68.62 0 1.04.24 1.22.66a.85.85 0 1 0 1.56-.67c-.32-.75-.99-1.25-1.89-1.44v-.61a.75.75 0 0 0-1.5 0Z" />
          </svg>
        );

      // 7. Porter Key / Check-In = C (Key + Door Lock - Bold Solid)
      case "key":
      case "vpn_key":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M13.5 3.1a2 2 0 0 0-2.46-.45l-5.5 2.2A2 2 0 0 0 4.25 6.7V19H3a1 1 0 1 0 0 2h18a1 1 0 1 0 0-2h-2V6a2 2 0 0 0-2-2h-2.5v15h-1V3.1ZM10 13.25a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5Z" />
          </svg>
        );

      // 8. Short Video Walkthrough = B (Play Frame - Bold Solid)
      case "videocam":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M4.5 4h15A2.5 2.5 0 0 1 22 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-15A2.5 2.5 0 0 1 2 17.5v-11A2.5 2.5 0 0 1 4.5 4Zm5.6 4.7a.85.85 0 0 0-1.28.74v5.12a.85.85 0 0 0 1.28.74l4.4-2.56a.85.85 0 0 0 0-1.48L10.1 8.7Z" />
          </svg>
        );

      // 9. WhatsApp / Agent Chat = B (WhatsApp Phone-in-Bubble - Bold Solid)
      case "chat":
      case "chat_bubble_outline":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M12.04 2a9.9 9.9 0 0 0-8.57 14.88L2.2 21.5a.8.8 0 0 0 .99.98l4.74-1.24A9.9 9.9 0 1 0 12.04 2Zm4.75 13.73c-.2.56-1.15 1.07-1.59 1.13-.41.06-.93.09-1.5-.09-.35-.11-.8-.26-1.37-.51-2.4-1.04-3.97-3.48-4.09-3.64-.12-.16-.97-1.29-.97-2.46s.61-1.75.83-1.99c.22-.24.48-.3.64-.3h.46c.15 0 .35-.06.55.42.2.49.69 1.69.75 1.81.06.12.1.26.02.42-.08.16-.12.26-.24.4-.12.14-.25.31-.36.42-.12.12-.24.25-.1.49.14.24.62 1.02 1.33 1.65.91.81 1.68 1.06 1.92 1.18.24.12.38.1.52-.06.14-.16.6-.7.76-.94.16-.24.32-.2.54-.12.22.08 1.4.66 1.64.78.24.12.4.18.46.28.06.1.06.58-.14 1.14Z" />
          </svg>
        );

      // 10. Digital Move-In QR Pass = C (Scan Frame - Bold Solid)
      case "qr_code_2":
      case "qr_code_scanner":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M4.5 2A2.5 2.5 0 0 0 2 4.5V8a1 1 0 1 0 2 0V4.5a.5.5 0 0 1 .5-.5H8a1 1 0 1 0 0-2H4.5ZM16 2a1 1 0 1 0 0 2h3.5a.5.5 0 0 1 .5.5V8a1 1 0 1 0 2 0V4.5A2.5 2.5 0 0 0 19.5 2H16ZM3 15a1 1 0 0 0-1 1v3.5A2.5 2.5 0 0 0 4.5 22H8a1 1 0 1 0 0-2H4.5a.5.5 0 0 1-.5-.5V16a1 1 0 0 0-1-1Zm18 0a1 1 0 0 0-1 1v3.5a.5.5 0 0 1-.5.5H16a1 1 0 1 0 0 2h3.5a2.5 2.5 0 0 0 2.5-2.5V16a1 1 0 0 0-1-1ZM6 11a1 1 0 1 0 0 2h12a1 1 0 1 0 0-2H6Z" />
          </svg>
        );

      // Utility & UI Icons (Bold Rounded Solid style)
      case "search":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M10.5 3a7.5 7.5 0 0 1 5.96 12.04l4.25 4.25a1.25 1.25 0 0 1-1.77 1.77l-4.25-4.25A7.5 7.5 0 1 1 10.5 3Zm0 2.5a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z" />
          </svg>
        );

      case "add":
      case "add_circle":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm1 11v3a1 1 0 1 1-2 0v-3H8a1 1 0 1 1 0-2h3V8a1 1 0 1 1 2 0v3h3a1 1 0 1 1 0 2h-3Z" />
          </svg>
        );

      case "edit":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M16.86 2.93a2.75 2.75 0 0 1 3.89 3.89L8.97 18.6a2.5 2.5 0 0 1-1.13.65l-3.79.95a1 1 0 0 1-1.21-1.21l.95-3.79a2.5 2.5 0 0 1 .65-1.13L16.86 2.93Z" />
          </svg>
        );

      case "delete":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M9.5 2.5A1.5 1.5 0 0 0 8 4v.5H4.5a1 1 0 0 0 0 2h15a1 1 0 1 0 0-2H16V4a1.5 1.5 0 0 0-1.5-1.5h-5ZM5.5 8h13l-.92 11.1A2.5 2.5 0 0 1 15.09 21.5H8.91a2.5 2.5 0 0 1-2.49-2.4L5.5 8Z" />
          </svg>
        );

      case "refresh":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M12 4a8 8 0 0 1 6.76 3.72l-1.95.65A1 1 0 0 0 17.13 10h4.37a1 1 0 0 0 1-1V4.63a1 1 0 0 0-1.7-.71l-.78.78A10 10 0 1 0 21.8 14a1.25 1.25 0 1 0-2.44-.53A7.5 7.5 0 1 1 12 4Z" />
          </svg>
        );

      case "download":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M12 3a1 1 0 0 1 1 1v9.09l2.3-2.3a1 1 0 1 1 1.4 1.42l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.42l2.3 2.3V4a1 1 0 0 1 1-1ZM4.5 17a1 1 0 0 1 1 1v1.5h13V18a1 1 0 1 1 2 0v2A1.5 1.5 0 0 1 19 21.5H5A1.5 1.5 0 0 1 3.5 20v-2a1 1 0 0 1 1-1Z" />
          </svg>
        );

      case "content_copy":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M9 2a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H9ZM5 7a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-1H8a3 3 0 0 1-3-3V7Z" />
          </svg>
        );

      case "share":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M18 16a3 3 0 0 0-2.42 1.24l-6.64-3.32a3.1 3.1 0 0 0 0-3.84l6.64-3.32A3 3 0 1 0 15 5c0 .31.05.61.14.9L8.5 9.22a3 3 0 1 0 0 5.56l6.64 3.32A3 3 0 1 0 18 16Z" />
          </svg>
        );

      case "call":
      case "phone_in_talk":
      case "phonelink_ring":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M6.62 3.16a2 2 0 0 1 2.27.49l2.14 2.14a2 2 0 0 1 .27 2.52l-1.08 1.62a11.05 11.05 0 0 0 3.85 3.85l1.62-1.08a2 2 0 0 1 2.52.27l2.14 2.14a2 2 0 0 1 .49 2.27c-.56 1.54-1.97 2.62-3.67 2.62C9.8 20 4 14.2 4 6.83c0-1.7 1.08-3.11 2.62-3.67Z" />
          </svg>
        );

      case "sms":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M4.5 3h15A2.5 2.5 0 0 1 22 5.5v10a2.5 2.5 0 0 1-2.5 2.5H8l-4.29 3.43A.75.75 0 0 1 2.5 20.8V5.5A2.5 2.5 0 0 1 5 3h-.5ZM8.5 9a1.25 1.25 0 1 0 0 2.5A1.25 1.25 0 0 0 8.5 9Zm3.5 0a1.25 1.25 0 1 0 0 2.5A1.25 1.25 0 0 0 12 9Zm3.5 0a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5Z" />
          </svg>
        );

      case "location_on":
      case "pin_drop":
      case "near_me":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M12 2a7 7 0 0 0-7 7c0 4.63 5.2 10.8 6.32 12.06a.9.9 0 0 0 1.36 0C13.8 19.8 19 13.63 19 9a7 7 0 0 0-7-7Zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5Z" />
          </svg>
        );

      case "directions_walk":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M13.5 5.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM9.8 8.9 7 22h2.2l1.6-7 2.2 2v5h2v-6.4l-2.1-2 .6-3c1.2 1.4 3 2.4 5 2.4v-2c-1.7 0-3.1-.9-3.9-2.2l-.9-1.5a2 2 0 0 0-2.3-.9L6 8.3V13h2V9.7l1.8-.8Z" />
          </svg>
        );

      case "school":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M12 3 1.5 8.5 12 14l8.5-4.45V16h2V8.5L12 3Zm-6.5 8.85V16c0 2.21 2.91 4 6.5 4s6.5-1.79 6.5-4v-4.15L12 15.25l-6.5-3.4Z" />
          </svg>
        );

      case "water_drop":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M12.7 2.42a.9.9 0 0 0-1.4 0C9.43 4.74 5 10.46 5 14.5a7 7 0 1 0 14 0c0-4.04-4.43-9.76-6.3-12.08Z" />
          </svg>
        );

      case "bolt":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M13.4 2.1a.85.85 0 0 0-1.48-.18L4.7 12.1a.85.85 0 0 0 .7 1.35h4.76l-1.56 8.45a.85.85 0 0 0 1.49.7l7.91-10.7a.85.85 0 0 0-.69-1.35h-4.7l.79-8.45Z" />
          </svg>
        );

      case "wifi":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M12 4.5a15.2 15.2 0 0 0-10.7 4.4 1.1 1.1 0 0 0 0 1.56l.78.78a1.1 1.1 0 0 0 1.55 0A12.1 12.1 0 0 1 12 7.8c3.25 0 6.2 1.29 8.37 3.44a1.1 1.1 0 0 0 1.55 0l.78-.78a1.1 1.1 0 0 0 0-1.56A15.2 15.2 0 0 0 12 4.5Zm0 5.3a9.9 9.9 0 0 0-6.95 2.86 1.1 1.1 0 0 0 0 1.56l.78.78a1.1 1.1 0 0 0 1.54 0 6.8 6.8 0 0 1 9.26 0 1.1 1.1 0 0 0 1.54 0l.78-.78a1.1 1.1 0 0 0 0-1.56A9.9 9.9 0 0 0 12 9.8Zm0 6.2a2.25 2.25 0 1 0 0 4.5 2.25 2.25 0 0 0 0-4.5Z" />
          </svg>
        );

      case "wifi_off":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M3.28 2.22a1 1 0 0 0-1.41 1.41l2.14 2.15A14.4 14.4 0 0 0 1.3 8.1a1.1 1.1 0 0 0 .06 1.52l.75.72a1.1 1.1 0 0 0 1.48.04c.89-.77 1.87-1.4 2.91-1.87l2.03 2.03a8.8 8.8 0 0 0-3.3 1.92 1.1 1.1 0 0 0 .04 1.54l.75.73a1.1 1.1 0 0 0 1.49.03c1.05-.89 2.32-1.41 3.66-1.54l6.2 6.2a1 1 0 0 0 1.42-1.41L3.28 2.22ZM12 16.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm10.7-6.88a14.4 14.4 0 0 0-12.5-4.53l2.22 2.22a11.8 11.8 0 0 1 8.4 3.68 1.1 1.1 0 0 0 1.48-.04l.46-.45a1.1 1.1 0 0 0-.06-.88Z" />
          </svg>
        );

      case "star":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M12.74 2.53a.82.82 0 0 0-1.48 0L8.8 7.52l-5.5.8a.82.82 0 0 0-.46 1.4l3.98 3.88-.94 5.48a.82.82 0 0 0 1.2.86L12 17.35l4.92 2.59a.82.82 0 0 0 1.2-.86l-.94-5.48 3.98-3.88a.82.82 0 0 0-.46-1.4l-5.5-.8-2.46-4.99Z" />
          </svg>
        );

      case "check_circle":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm4.7 8.7-5.25 5.25a1 1 0 0 1-1.42 0l-2.75-2.75a1 1 0 1 1 1.42-1.42l2.04 2.04 4.54-4.54a1 1 0 1 1 1.42 1.42Z" />
          </svg>
        );

      case "check":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M9.55 18.2a1.25 1.25 0 0 1-.88-.36l-4.5-4.5a1.25 1.25 0 1 1 1.76-1.77l3.62 3.61 8.52-8.52a1.25 1.25 0 1 1 1.77 1.77l-9.4 9.4a1.25 1.25 0 0 1-.89.37Z" />
          </svg>
        );

      case "radio_button_unchecked":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 2.5a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15Z" />
          </svg>
        );

      case "error":
      case "cancel":
      case "emergency":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 5a1.15 1.15 0 0 1 1.15 1.15v5a1.15 1.15 0 0 1-2.3 0v-5A1.15 1.15 0 0 1 12 7Zm0 10.5a1.3 1.3 0 1 1 0-2.6 1.3 1.3 0 0 1 0 2.6Z" />
          </svg>
        );

      case "close":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M6.7 5.3a1 1 0 0 0-1.4 1.4L10.6 12l-5.3 5.3a1 1 0 1 0 1.4 1.4l5.3-5.3 5.3 5.3a1 1 0 0 0 1.4-1.4L13.4 12l5.3-5.3a1 1 0 1 0-1.4-1.4L12 10.6 6.7 5.3Z" />
          </svg>
        );

      case "menu":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M4 6.25A1.25 1.25 0 0 1 5.25 5h13.5a1.25 1.25 0 1 1 0 2.5H5.25A1.25 1.25 0 0 1 4 6.25ZM4 12a1.25 1.25 0 0 1 1.25-1.25h13.5a1.25 1.25 0 1 1 0 2.5H5.25A1.25 1.25 0 0 1 4 12Zm1.25 4.5a1.25 1.25 0 1 0 0 2.5h13.5a1.25 1.25 0 1 0 0-2.5H5.25Z" />
          </svg>
        );

      case "arrow_back":
      case "arrow_back_ios_new":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M10.7 5.3a1 1 0 0 1 0 1.4L6.42 11H19a1 1 0 1 1 0 2H6.41l4.3 4.3a1 1 0 0 1-1.42 1.4l-6-6a1 1 0 0 1 0-1.4l6-6a1 1 0 0 1 1.41 0Z" />
          </svg>
        );

      case "arrow_forward":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M13.3 5.3a1 1 0 0 1 1.4 0l6 6a1 1 0 0 1 0 1.4l-6 6a1 1 0 0 1-1.4-1.4l4.29-4.3H5a1 1 0 1 1 0-2h12.59l-4.3-4.3a1 1 0 0 1 0-1.4Z" />
          </svg>
        );

      case "arrow_outward":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M8 5a1 1 0 1 0 0 2h7.59L5.3 17.3a1 1 0 1 0 1.4 1.4L17 8.42V16a1 1 0 1 0 2 0V6a1 1 0 0 0-1-1H8Z" />
          </svg>
        );

      case "expand_more":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M6.3 8.8a1 1 0 0 1 1.4 0L12 13.09l4.3-4.3a1 1 0 1 1 1.4 1.42l-5 5a1 1 0 0 1-1.4 0l-5-5a1 1 0 0 1 0-1.41Z" />
          </svg>
        );

      case "login":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M12 4a1 1 0 0 1 1-1h5.5A2.5 2.5 0 0 1 21 5.5v13a2.5 2.5 0 0 1-2.5 2.5H13a1 1 0 1 1 0-2h5.5a.5.5 0 0 0 .5-.5v-13a.5.5 0 0 0-.5-.5H13a1 1 0 0 1-1-1Zm-1.7 3.3a1 1 0 0 1 1.4 0l4 4a1 1 0 0 1 0 1.4l-4 4a1 1 0 1 1-1.4-1.4l2.29-2.3H4a1 1 0 1 1 0-2h8.59l-2.3-2.3a1 1 0 0 1 0-1.4Z" />
          </svg>
        );

      case "logout":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M5.5 3A2.5 2.5 0 0 0 3 5.5v13A2.5 2.5 0 0 0 5.5 21H11a1 1 0 1 0 0-2H5.5a.5.5 0 0 1-.5-.5v-13a.5.5 0 0 1 .5-.5H11a1 1 0 1 0 0-2H5.5Zm9.8 4.3a1 1 0 0 0-1.4 1.4l2.29 2.3H8.5a1 1 0 1 0 0 2h7.69l-2.3 2.3a1 1 0 0 0 1.42 1.4l4-4a1 1 0 0 0 0-1.4l-4-4Z" />
          </svg>
        );

      case "checklist":
      case "fact_check":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M5 3a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2H5Zm2.5 5.25h4.25a.75.75 0 0 1 0 1.5H7.5a.75.75 0 0 1 0-1.5Zm0 3.75h4.25a.75.75 0 0 1 0 1.5H7.5a.75.75 0 0 1 0-1.5Zm0 3.75h3.5a.75.75 0 0 1 0 1.5H7.5a.75.75 0 0 1 0-1.5Zm10.78-6.47a.85.85 0 0 1 0 1.2l-3.03 3.03a.85.85 0 0 1-1.2 0l-1.33-1.33a.85.85 0 1 1 1.2-1.2l.73.73 2.43-2.43a.85.85 0 0 1 1.2 0Z" />
          </svg>
        );

      case "balance":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M12 3a1 1 0 0 1 1 1v1.08l6.25 1.56a1 1 0 0 1 .75.97V8a1 1 0 1 1-2 0v-.11l-5-1.25V19h4a1 1 0 1 1 0 2H7a1 1 0 1 1 0-2h4V6.64L6 7.89V8a1 1 0 1 1-2 0v-.39a1 1 0 0 1 .75-.97L11 5.08V4a1 1 0 0 1 1-1Zm-6.5 6.5 3.15 5.6A3.25 3.25 0 0 1 5.5 18a3.25 3.25 0 0 1-3.15-2.9L5.5 9.5Zm13 0 3.15 5.6A3.25 3.25 0 0 1 18.5 18a3.25 3.25 0 0 1-3.15-2.9l3.15-5.6Z" />
          </svg>
        );

      case "timer":
      case "hourglass_top":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M9.5 2a1 1 0 1 0 0 2h5a1 1 0 1 0 0-2h-5ZM12 6a7.5 7.5 0 1 0 7.5 7.5A7.5 7.5 0 0 0 12 6Zm1 3.5v4.1l2.35 1.4a1 1 0 0 1-1 1.72l-2.85-1.7A1 1 0 0 1 11 14V9.5a1 1 0 1 1 2 0Z" />
          </svg>
        );

      case "event":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M7.5 2a1 1 0 0 1 1 1v1h7V3a1 1 0 1 1 2 0v1H19a2.5 2.5 0 0 1 2.5 2.5v13A2.5 2.5 0 0 1 19 22H5a2.5 2.5 0 0 1-2.5-2.5v-13A2.5 2.5 0 0 1 5 4h1.5V3a1 1 0 0 1 1-1ZM4.5 9.5v10a.5.5 0 0 0 .5.5h14a.5.5 0 0 0 .5-.5v-10h-15Z" />
          </svg>
        );

      case "photo_library":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M7.5 3h11A2.5 2.5 0 0 1 21 5.5v11a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 5 16.5v-11A2.5 2.5 0 0 1 7.5 3Zm2.25 4.25a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Zm5.13 3.35-2.48 3.05-1.45-1.6a.75.75 0 0 0-1.12.02L7.5 14.8v1.7h11v-2.7l-2.46-3.16a.75.75 0 0 0-1.16-.04ZM3 7.5a1 1 0 0 0-1 1v11A2.5 2.5 0 0 0 4.5 22h11a1 1 0 1 0 0-2h-11a.5.5 0 0 1-.5-.5v-11a1 1 0 0 0-1-1Z" />
          </svg>
        );

      case "radar":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M12 2a10 10 0 1 0 10 10h-2.5a7.5 7.5 0 1 1-2.2-5.3l-3.65 3.65a2.5 2.5 0 1 0 1.41 1.41l5.2-5.2A9.97 9.97 0 0 0 12 2Z" />
          </svg>
        );

      case "touch_app":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <path d="M9.5 4a4.5 4.5 0 0 1 4.5 4.5v.82c.68.18 1.25.63 1.61 1.24.67.15 1.26.57 1.64 1.15.79.23 1.4.95 1.4 1.84v4.05A4.4 4.4 0 0 1 14.25 22h-3.6c-1.42 0-2.74-.69-3.56-1.85l-2.4-3.4a1.3 1.3 0 0 1 1.98-1.67L8.2 16.5V8.5A1.3 1.3 0 0 1 10.8 8.5v2.75a2.5 2.5 0 1 0-5 0A1 1 0 1 1 3.8 11.25a4.5 4.5 0 0 1 5.7-7.25Z" />
          </svg>
        );

      case "progress_activity":
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="none" stroke="currentColor" strokeWidth="2.75" strokeLinecap="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" strokeOpacity="0.2" />
            <path d="M21 12a9 9 0 0 0-9-9" />
          </svg>
        );

      default:
        return (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor" aria-hidden="true">
            <circle cx="12" cy="12" r="6" />
          </svg>
        );
    }
  };

  return <span className={baseClass}>{renderSvg()}</span>;
}
