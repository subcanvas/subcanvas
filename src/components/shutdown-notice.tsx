import { shutdown } from "@/lib/shutdown"
import { SOURCE_URL } from "@/lib/source"
import { cn } from "@/lib/utils"

// One line at the top of the page while this server is closing
// (SHUTDOWN_DATE): when, and how to take your work out first.
export function ShutdownNotice({ className }: { className?: string }) {
  const closing = shutdown()
  if (!closing) return null
  return (
    <div role="status" className={cn("border-b border-rule bg-sheet px-4 py-2 text-center text-sm text-ink", className)}>
      Subcanvas is shutting down on {closing.label}. To keep your work, choose &ldquo;Export project…&rdquo; in
      each project&apos;s menu.{" "}
      <a
        href={`${SOURCE_URL}/blob/main/docs/EXPORTING.md`}
        className="rounded-sm text-cobalt underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
      >
        How exporting works
      </a>
    </div>
  )
}
