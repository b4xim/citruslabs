import { Wrench } from "lucide-react";

export function MaintenanceScreen({ message }: { message: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0B0B0B] px-6 text-white">
      <div className="w-full max-w-lg rounded-[28px] border border-white/10 bg-[#141414] p-8 text-center shadow-2xl sm:p-10">
        <img
          src="/brand/logo-lockup.png"
          alt="CitrusLabs"
          className="mx-auto mb-6 h-8 w-auto"
        />
        <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#FF5416]/35 bg-[#FF5416]/15 text-[#FF7038]">
          <Wrench className="h-5 w-5" />
        </div>
        <p className="text-xs font-medium uppercase tracking-wider text-[#FF5A1F]">
          Scheduled Maintenance
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
          We&apos;ll Be Right Back
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-neutral-300">
          {message}
        </p>
        <p className="mt-6 text-xs text-neutral-500">
          Thank you for your patience. Existing member access remains safely
          preserved.
        </p>
      </div>
    </main>
  );
}
