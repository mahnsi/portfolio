import { useEffect, useRef } from "react";

/** Calls `onEscape` when Escape is pressed, while `active` is true. */
export default function useEscapeKey(onEscape: () => void, active = true) {
  // keep the latest callback without re-binding the listener every render
  const cb = useRef(onEscape);
  cb.current = onEscape;

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") cb.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);
}
