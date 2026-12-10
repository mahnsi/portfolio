import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import useEscapeKey from "../hooks/useEscapeKey";


//renders into #modal-root (in App's main window) rather than in place: the

export default function Modal({
  label,
  onClose,
  children,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEscapeKey(onClose);

  return createPortal(
    <div
      className="fixed inset-0 z-50 grid place-items-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={label}
      // only a click on the backdrop itself closes it, not one inside the popup
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      {children}
    </div>,
    document.getElementById("modal-root") ?? document.body
  );
}
