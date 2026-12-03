"use client";

import { useEffect, useRef, type KeyboardEventHandler, type ReactNode, type RefObject } from "react";
import { X } from "lucide-react";

export function Dialog({
  titleId,
  className,
  onClose,
  initialFocus,
  toolbar,
  closeLabel = "Close dialog",
  onKeyDown,
  onBack,
  children,
}: {
  titleId: string;
  className: string;
  onClose: () => void;
  initialFocus?: RefObject<HTMLElement | null>;
  toolbar?: ReactNode;
  closeLabel?: string;
  onKeyDown?: KeyboardEventHandler<HTMLDialogElement>;
  onBack?: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = document.activeElement;
    dialog.showModal();
    initialFocus?.current?.focus({ preventScroll: true });
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) {
        opener.focus({ preventScroll: true });
      }
    };
  }, [initialFocus]);

  const closeButton = (
    <button type="button" className="icon-button overlay-close" aria-label={closeLabel} onClick={() => onBack ? onBack() : ref.current?.close()}>
      <X size={19} strokeWidth={1.45} />
    </button>
  );

  return (
    <dialog
      ref={ref}
      className={`overlay ${className}`}
      aria-labelledby={titleId}
      onKeyDown={onKeyDown}
      onCancel={(event) => {
        if (!onBack) return;
        event.preventDefault();
        onBack();
      }}
      onClose={(event) => {
        if (!event.currentTarget.open) onClose();
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        if (onBack) onBack();
        else ref.current?.close();
      }}
    >
      <div className="overlay-content">
        {toolbar ? <div className="overlay-bar">{toolbar}{closeButton}</div> : closeButton}
        {children}
      </div>
    </dialog>
  );
}
