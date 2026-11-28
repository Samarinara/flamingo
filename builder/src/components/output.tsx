import { CheckIcon, CopyIcon } from "lucide-react"
import { useRef, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardHeader, CardTitle } from "@/components/ui/card"
import { Tip } from "@/components/form"
import { cn } from "@/lib/utils"
import type { Problems } from "@/lib/isa"

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`

async function copyText(text: string, fallback: HTMLTextAreaElement | null): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    /* fall through to execCommand */
  }
  if (!fallback) return false
  fallback.value = text
  fallback.select()
  try {
    return document.execCommand("copy")
  } catch {
    return false
  }
}

/** The generated TOML, with the results of the checks above it. */
export function TomlPanel({ text, problems }: { text: string; problems: Problems }) {
  const [label, setLabel] = useState<"idle" | "ok" | "fail">("idle")
  const clip = useRef<HTMLTextAreaElement>(null)
  const timer = useRef<number>(undefined)
  const { errors, warnings } = problems
  const items = [...errors.map((m) => ({ m, kind: "error" as const })), ...warnings.map((m) => ({ m, kind: "warn" as const }))]

  const copy = async () => {
    const ok = await copyText(text, clip.current)
    setLabel(ok ? "ok" : "fail")
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setLabel("idle"), 1600)
  }

  return (
    <Card size="sm" className="gap-0 pb-0">
      <CardHeader className="border-b pb-3">
        <CardTitle className="font-mono">isa.toml</CardTitle>
        <CardAction className="flex items-center gap-2">
          {items.length ? (
            <Badge variant="outline" className={errors.length ? "border-destructive/50 text-destructive" : "border-warn/50 text-warn"}>
              {errors.length ? plural(errors.length, "error") : plural(warnings.length, "warning")}
            </Badge>
          ) : (
            <Tip text="Formats cover every bit and no two encodings overlap.">
              <Badge variant="outline" tabIndex={0} className="border-ok/50 text-ok">
                <CheckIcon /> Valid
              </Badge>
            </Tip>
          )}
          <Tip text={label === "fail" ? "Copy failed. Select the text and copy it." : label === "ok" ? "Copied" : "Copy TOML"}>
            <Button size="icon-sm" aria-label="Copy TOML" onClick={copy}>
              {label === "ok" ? <CheckIcon /> : <CopyIcon />}
            </Button>
          </Tip>
        </CardAction>
      </CardHeader>
      {items.length > 0 && (
        <ul aria-label="Problems" className="flex max-h-[26vh] flex-col gap-1.5 overflow-auto border-b px-4 py-3 text-sm">
          {items.map(({ m, kind }, i) => (
            <li
              key={i}
              className={cn("rounded-2xl px-3 py-1", kind === "error" ? "bg-destructive/10 text-destructive" : "bg-warn/12 text-foreground")}
            >
              {m}
            </li>
          ))}
        </ul>
      )}
      <pre tabIndex={0} className="code-block max-h-[70vh] overflow-auto px-5 pt-4 pb-6 font-mono text-[12.5px] leading-relaxed [tab-size:2]">
        {text}
      </pre>
      <textarea ref={clip} aria-hidden="true" tabIndex={-1} className="sr-only" readOnly />
    </Card>
  )
}
