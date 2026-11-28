import { ChevronRightIcon, InfoIcon } from "lucide-react"
import { useId, useState, type ComponentProps, type ReactElement, type ReactNode } from "react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { Num } from "@/lib/isa"

/** Show `text` when the child is hovered or focused. The child must accept a ref (a button, for example). */
export function Tip({ text, side, children }: { text: ReactNode; side?: "top" | "bottom" | "left" | "right"; children: ReactElement }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side={side} className="leading-relaxed text-pretty">
        {text}
      </TooltipContent>
    </Tooltip>
  )
}

/** Small "i" next to a label that explains it. */
export function InfoTip({ children, label = "More information" }: { children: ReactNode; label?: string }) {
  return (
    <Tip text={children}>
      <button
        type="button"
        aria-label={label}
        className="inline-flex rounded-full text-muted-foreground/70 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <InfoIcon className="size-3.5" />
      </button>
    </Tip>
  )
}

/** Icon-only button whose label shows as a tooltip. */
export function IconButton({ label, className, ...props }: ComponentProps<typeof Button> & { label: string }) {
  return (
    <Tip text={label}>
      <Button variant="ghost" size="icon-sm" aria-label={label} className={cn("text-muted-foreground", className)} {...props} />
    </Tip>
  )
}

/** Label above a control, with an optional explanation behind an info icon. `children` receives the id to put on the control. */
export function Field({
  label,
  tip,
  className,
  children,
}: {
  label: string
  tip?: ReactNode
  className?: string
  children: (id: string) => ReactNode
}) {
  const id = useId()
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <div className="flex items-center gap-1.5">
        <Label htmlFor={id} className="text-xs text-muted-foreground">
          {label}
        </Label>
        {tip && <InfoTip label={`About ${label.toLowerCase()}`}>{tip}</InfoTip>}
      </div>
      {children(id)}
    </div>
  )
}

/** Settings most people never need, behind a toggle. */
export function More({
  label = "More options",
  tip,
  defaultOpen = false,
  children,
}: {
  label?: string
  tip?: ReactNode
  defaultOpen?: boolean
  children: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  const id = useId()
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
          className="-ml-1 flex w-fit items-center gap-1 rounded-full px-1 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <ChevronRightIcon className={cn("size-4 transition-transform duration-150 ease-out", open && "rotate-90")} />
          {label}
        </button>
        {tip && <InfoTip label={`About ${label.toLowerCase()}`}>{tip}</InfoTip>}
      </div>
      {open && (
        <div id={id} className="flex flex-col gap-3">
          {children}
        </div>
      )}
    </div>
  )
}

type TextInputProps = Omit<ComponentProps<typeof Input>, "value" | "onChange"> & {
  value: string
  onValue: (v: string) => void
  clean?: (v: string) => string
}

/** Text input that can rewrite what is typed (keeping the caret in place). */
export function TextInput({ value, onValue, clean, className, ...props }: TextInputProps) {
  return (
    <Input
      {...props}
      className={className}
      value={value}
      onChange={(e) => {
        const t = e.target
        let v = t.value
        if (clean) {
          const s = clean(v)
          if (s !== v) {
            const pos = t.selectionStart
            t.value = s
            try {
              t.setSelectionRange(pos, pos)
            } catch {
              /* input types without selection */
            }
          }
          v = s
        }
        onValue(v)
      }}
    />
  )
}

type NumInputProps = Omit<ComponentProps<typeof Input>, "value" | "onChange" | "type"> & {
  value: Num
  onValue: (v: Num) => void
}

export function NumInput({ value, onValue, ...props }: NumInputProps) {
  return <Input {...props} type="number" value={value} onChange={(e) => onValue(e.target.value === "" ? "" : Number(e.target.value))} />
}
