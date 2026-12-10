import type { ReactNode } from "react";

export default function Window({
  title,
  onClose,
  className = "",
  children,
}: {
  title: ReactNode;
  onClose?: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`section-w-taskbar ${className}`}>
      <div className="section-taskbar">
        {title}
        <div className="flex gap-1.5">
          <div className="task-btn" />
          <div className="task-btn" />
          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              className="task-btn-close"
              aria-label="Close"
              title="Close"
            />
          ) : (
            <div className="task-btn" />
          )}
        </div>
      </div>
      {children}
    </section>
  );
}
