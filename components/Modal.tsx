"use client";

import { useEffect, type ReactNode } from "react";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  ariaLabel: string;
  children: ReactNode;
  containerClassName?: string;
  backdropClassName?: string;
}

export function Modal({
  open,
  onClose,
  ariaLabel,
  children,
  containerClassName = "bg-surface-container-lowest rounded-2xl max-w-md w-full p-6 shadow-2xl border border-surface-container max-h-[90dvh] overflow-y-auto overscroll-contain",
  backdropClassName = "fixed inset-0 z-50 bg-primary-container/55 backdrop-blur-xs flex items-center justify-center p-4 overscroll-contain",
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className={backdropClassName}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        className={containerClassName}
      >
        {children}
      </div>
    </div>
  );
}
