import type { ReactNode } from "react";

export function PageMessage({
  title,
  children,
  role,
}: {
  title: string;
  children?: ReactNode;
  role?: "status" | "alert";
}) {
  return (
    <div role={role} className="page-width py-16 sm:py-24">
      <div className="max-w-xl rounded-3xl border border-line bg-cream p-7 sm:p-10">
        <h1 className="section-title">{title}</h1>
        {children && <div className="mt-5 space-y-5 text-muted">{children}</div>}
      </div>
    </div>
  );
}
