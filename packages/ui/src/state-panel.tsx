import type { ReactNode } from "react";
import { clsx } from "clsx";

type StatePanelProps = {
  title: string;
  description?: string;
  tone?: "neutral" | "danger";
  children?: ReactNode;
};

export function StatePanel({ title, description, tone = "neutral", children }: StatePanelProps) {
  return (
    <section
      className={clsx(
        "rounded-md border bg-white p-6 shadow-sm",
        tone === "danger" ? "border-red-200" : "border-slate-200",
      )}
      aria-live={tone === "danger" ? "assertive" : "polite"}
    >
      <h2 className="text-lg font-semibold text-slate-950">{title}</h2>
      {description ? <p className="mt-2 text-sm text-slate-600">{description}</p> : null}
      {children ? <div className="mt-4">{children}</div> : null}
    </section>
  );
}
