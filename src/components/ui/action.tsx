import type { ComponentProps, ReactNode } from "react";
import Link from "next/link";

export function ActionLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="action">{children}</Link>;
}

export function ActionButton(props: Omit<ComponentProps<"button">, "className" | "type">) {
  return <button {...props} type="button" className="action" />;
}
