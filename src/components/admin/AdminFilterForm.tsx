"use client";

import { useRouter } from "next/navigation";

interface AdminFilterFormProps {
  action: string;
  className?: string;
  children: React.ReactNode;
}

/**
 * Intercepts GET filter form submissions to navigate via Next.js App Router
 * (`history.pushState`), preventing full-document reloads that kick iOS
 * standalone PWAs out into SFSafariViewController.
 */
export function AdminFilterForm({
  action,
  className,
  children,
}: AdminFilterFormProps) {
  const router = useRouter();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const params = new URLSearchParams();
    for (const [key, value] of formData.entries()) {
      const str = String(value).trim();
      if (str) {
        params.set(key, str);
      }
    }
    const query = params.toString();
    router.push(query ? `${action}?${query}` : action);
  }

  return (
    <form method="GET" action={action} onSubmit={handleSubmit} className={className}>
      {children}
    </form>
  );
}
