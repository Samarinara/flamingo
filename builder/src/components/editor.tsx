import { ChevronRightIcon, PlusIcon, Trash2Icon, XIcon } from "lucide-react"
import { useRef, useState, type ComponentProps, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { BitBar } from "@/components/bit-bar"
import { Field, IconButton, InfoTip, More, NumInput, TextInput } from "@/components/form"
import { sanitize } from "@/lib/sanitize"
import { cn } from "@/lib/utils"
import {
  ENDIANNESS,
  WIDTHS,
  allImmediates,
  fieldWidth,
  fmtOf,
  fmtWidth,
  hasValue,
  immBits,
  immByField,
  mnemonicOf,
  num,
  operandsOf,
  regNames,
  sortedFields,
  xlenOf,
  type Format,
  type IsaState,
} from "@/lib/isa"

export type Update = (fn: (draft: IsaState) => void) => void
interface TabProps {
  S: IsaState
  update: Update
}

const Hint = ({ children }: { children: ReactNode }) => <p className="text-sm text-muted-foreground">{children}</p>
const Row = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap gap-3 *:flex-1 *:basis-36">{children}</div>

/** Table column heading with an explanation behind an info icon. */
const TipHead = ({ children, tip, className }: { children: ReactNode; tip: ReactNode; className?: string }) => (
  <TableHead className={className}>
    <span className="inline-flex items-center gap-1.5">
      {children}
      <InfoTip label={`About ${String(children).toLowerCase()}`}>{tip}</InfoTip>
    </span>
  </TableHead>
)

/**
 * Which card in a list is expanded. One at a time keeps long lists short; a list with a single
 * item starts with it open, and a newly added item opens.
 */
function useOpenItem(count: number) {
  const [open, setOpen] = useState<number | null>(count === 1 ? 0 : null)
  return {
    isOpen: (i: number) => open === i,
    toggle: (i: number) => setOpen((o) => (o === i ? null : i)),
    show: (i: number) => setOpen(i),
    /** Keep the same card open after item `i` is removed and the ones after it move up. */
    removed: (i: number) => setOpen((o) => (o === null || o === i ? null : o > i ? o - 1 : o)),
  }
}

const COLLAPSE_MS = 200 // keep in step with duration-200 below

interface ItemCardProps {
  title: string
  /** Short description shown next to the title, so a collapsed card still says what it is. */
  summary?: ReactNode
  /** Shown whether or not the card is expanded. */
  preview?: ReactNode
  open: boolean
  onToggle: () => void
  onRemove: () => void
  children: ReactNode
}

/** A collapsible list item. Removing collapses the card first, so the list closes the gap instead of jumping. */
function ItemCard({ title, summary, preview, open, onToggle, onRemove, children }: ItemCardProps) {
  const [removing, setRemoving] = useState(false)
  const remove = () => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return onRemove()
    setRemoving(true)
    window.setTimeout(() => {
      // Lists are keyed by index, so this card is reused for the next item: reset it in the same render.
      setRemoving(false)
      onRemove()
    }, COLLAPSE_MS)
  }
  return (
    <div
      className={cn(
        "grid",
        removing
          ? "pointer-events-none -mb-3 grid-rows-[0fr] opacity-0 transition-[grid-template-rows,margin,opacity] duration-200 ease-out"
          : "grid-rows-[1fr]",
      )}
    >
      <div className={cn("min-h-0", removing && "overflow-hidden")}>
        <Card size="sm" className="gap-3 py-2">
          <div className="flex items-center gap-1 pr-2 pl-2">
            <button
              type="button"
              aria-expanded={open}
              onClick={onToggle}
              className="flex min-w-0 flex-1 items-center gap-2 rounded-full px-2 py-1 text-left outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <ChevronRightIcon
                className={cn("size-4 flex-none text-muted-foreground transition-transform duration-150 ease-out", open && "rotate-90")}
              />
              <span className="flex-none font-mono text-sm font-medium">{title}</span>
              {summary && <span className="min-w-0 truncate font-mono text-xs text-muted-foreground">{summary}</span>}
            </button>
            <IconButton label={`Remove ${title}`} className="hover:text-destructive" onClick={remove}>
              <Trash2Icon />
            </IconButton>
          </div>
          {preview && <div className="px-4 pb-1">{preview}</div>}
          {open && <CardContent className="flex flex-col gap-4 pt-1 pb-2">{children}</CardContent>}
        </Card>
      </div>
    </div>
  )
}

/** Adds an item, then scrolls just enough to keep the new card and this button on screen. */
function AddButton({ children, onClick, ...props }: ComponentProps<typeof Button>) {
  const ref = useRef<HTMLDivElement>(null)
  return (
    <div ref={ref}>
      <Button
        variant="outline"
        size="sm"
        {...props}
        onClick={(e) => {
          onClick?.(e)
          requestAnimationFrame(() => ref.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }))
        }}
      >
        <PlusIcon /> {children}
      </Button>
    </div>
  )
}

/** Choice of widths in bits. */
function WidthSelect({ id, value, onValue, variable }: { id: string; value: string; onValue: (v: string) => void; variable?: boolean }) {
  return (
    <Select value={value} onValueChange={onValue}>
      <SelectTrigger id={id} className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {WIDTHS.map((w) => (
          <SelectItem key={w} value={String(w)}>
            {w}-bit
          </SelectItem>
        ))}
        {variable && <SelectItem value="variable">Variable</SelectItem>}
      </SelectContent>
    </Select>
  )
}

/* ---------- Architecture ---------- */

export function ArchTab({ S, update }: TabProps) {
  return (
    <div className="flex flex-col gap-4">
      <Row>
        <Field label="Name">
          {(id) => <TextInput id={id} className="font-mono" value={S.name} clean={sanitize.id} onValue={(v) => update((d) => void (d.name = v))} />}
        </Field>
        <Field
          label="Instruction size"
          tip="Fixed: every instruction has this many bits. Variable: instructions take different numbers of bytes, as on most 8-bit CPUs (an opcode byte, then operand bytes); each format sets its own size."
        >
          {(id) => (
            <WidthSelect
              id={id}
              variable
              value={S.variable ? "variable" : String(S.width)}
              onValue={(v) =>
                update((d) => {
                  if (v === "variable") {
                    d.formats.forEach((fm) => (fm.width = hasValue(fm.width) && d.variable ? fm.width : d.width))
                    d.variable = true
                    return
                  }
                  const w = Number(v)
                  d.variable = false
                  d.width = w
                  d.formats.forEach((fm) =>
                    fm.fields.forEach((f) => {
                      f.hi = Math.min(num(f.hi), w - 1)
                      f.lo = Math.min(num(f.lo), w - 1)
                    }),
                  )
                })
              }
            />
          )}
        </Field>
      </Row>
      <More>
        <Field label="Description">
          {(id) => <TextInput id={id} placeholder="Optional" value={S.description} onValue={(v) => update((d) => void (d.description = v))} />}
        </Field>
        <Row>
          <Field label="Version">
            {(id) => <TextInput id={id} className="font-mono" value={S.version} onValue={(v) => update((d) => void (d.version = v))} />}
          </Field>
          <Field
            label="Data width (bits)"
            tip="The size of a machine word, such as 8 for an 8-bit CPU. A full-width unsigned immediate also accepts negative values, so 8-bit values may be written as -1 or 255."
          >
            {(id) => (
              <NumInput
                id={id}
                min={1}
                max={1024}
                placeholder={`${xlenOf({ ...S, xlen: "" })} (automatic)`}
                value={S.xlen}
                onValue={(v) => update((d) => void (d.xlen = v))}
              />
            )}
          </Field>
          <Field label="Byte order" tip="How multi-byte instructions and data are laid out in memory.">
            {(id) => (
              <Select value={S.endianness} onValueChange={(v) => update((d) => void (d.endianness = v))}>
                <SelectTrigger id={id} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ENDIANNESS.map((e) => (
                    <SelectItem key={e} value={e}>
                      {e === "bi" ? "Either (bi-endian)" : e === "little" ? "Little-endian" : "Big-endian"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </Field>
        </Row>
      </More>
    </div>
  )
}

/* ---------- Registers ---------- */

export function RegsTab({ S, update }: TabProps) {
  const items = useOpenItem(S.regfiles.length)
  return (
    <div className="flex flex-col gap-3">
      {!S.regfiles.length && <Hint>No registers yet. Accumulator machines can skip this.</Hint>}
      {S.regfiles.map((r, i) => (
        <ItemCard
          key={i}
          title={r.name || "registers"}
          summary={`${num(r.count)} × ${num(r.width)}-bit`}
          open={items.isOpen(i)}
          onToggle={() => items.toggle(i)}
          onRemove={() => {
            items.removed(i)
            update((d) => void d.regfiles.splice(i, 1))
          }}
        >
          <Row>
            <Field label="Name" tip="Used as the default register prefix: X gives x0, x1, x2 …">
              {(id) => (
                <TextInput
                  id={id}
                  className="font-mono"
                  value={r.name}
                  clean={sanitize.id}
                  onValue={(v) => update((d) => void (d.regfiles[i].name = v))}
                />
              )}
            </Field>
            <Field label="Count">
              {(id) => <NumInput id={id} min={1} max={4096} value={r.count} onValue={(v) => update((d) => void (d.regfiles[i].count = v))} />}
            </Field>
            <Field label="Width (bits)">
              {(id) => <NumInput id={id} min={1} max={1024} value={r.width} onValue={(v) => update((d) => void (d.regfiles[i].width = v))} />}
            </Field>
          </Row>
          <More defaultOpen={!!(r.names || r.abi || hasValue(r.zero))} label="Names and zero register">
            <Field
              label="Register names"
              tip="The names you type in assembly, in index order, separated by spaces or commas. Leave empty for the file name and index."
            >
              {(id) => (
                <TextInput
                  id={id}
                  className="font-mono"
                  placeholder={
                    regNames({ ...r, names: "" })
                      .slice(0, 4)
                      .join(" ") + " …"
                  }
                  value={r.names}
                  onValue={(v) => update((d) => void (d.regfiles[i].names = v))}
                />
              )}
            </Field>
            <Row>
              <Field label="ABI names" tip="Optional second set of names, such as zero ra sp. The assembler accepts both.">
                {(id) => (
                  <TextInput
                    id={id}
                    className="font-mono"
                    placeholder="zero ra sp …"
                    value={r.abi}
                    onValue={(v) => update((d) => void (d.regfiles[i].abi = v))}
                  />
                )}
              </Field>
              <Field label="Zero register" tip="Index of a register that always reads as 0, if there is one.">
                {(id) => (
                  <NumInput id={id} min={0} placeholder="None" value={r.zero ?? ""} onValue={(v) => update((d) => void (d.regfiles[i].zero = v))} />
                )}
              </Field>
            </Row>
          </More>
        </ItemCard>
      ))}
      <AddButton
        onClick={() => {
          items.show(S.regfiles.length)
          update((d) => void d.regfiles.push({ name: d.regfiles.length ? "F" : "X", count: 32, width: 32, zero: "", names: "", abi: "" }))
        }}
      >
        Add register file
      </AddButton>
    </div>
  )
}

/* ---------- Formats ---------- */

export function FormatsTab({ S, update }: TabProps) {
  const items = useOpenItem(S.formats.length)
  const firstByte = S.variable && S.endianness !== "big" ? " Bits [7:0] are the first byte in memory, so put the opcode there." : ""
  return (
    <div className="flex flex-col gap-3">
      {!S.formats.length && (
        <Hint>A format splits {S.variable ? "an instruction" : `the ${S.width}-bit instruction word`} into named fields. Add one to begin.</Hint>
      )}
      {S.formats.map((fm, i) => {
        const W = fmtWidth(S, fm)
        return (
          <ItemCard
            key={i}
            title={fm.name || "format"}
            summary={`${W}-bit · ${fm.fields.length} field${fm.fields.length === 1 ? "" : "s"}`}
            preview={<BitBar format={fm} width={W} />}
            open={items.isOpen(i)}
            onToggle={() => items.toggle(i)}
            onRemove={() => {
              items.removed(i)
              update((d) => {
                const n = d.formats[i].name
                d.formats.splice(i, 1)
                d.immediates = d.immediates.filter((im) => im.format !== n)
                d.instructions.forEach((x) => {
                  if (x.format === n) {
                    x.format = ""
                    x.f = {}
                  }
                })
              })
            }}
          >
            <div className="flex flex-wrap gap-3">
              <Field label="Name" className="w-52">
                {(id) => (
                  <TextInput
                    id={id}
                    className="font-mono"
                    value={fm.name}
                    clean={sanitize.id}
                    onValue={(v) =>
                      update((d) => {
                        const old = d.formats[i].name
                        d.instructions.forEach((it) => {
                          if (it.format === old) it.format = v
                        })
                        d.immediates.forEach((im) => {
                          if (im.format === old) im.format = v
                        })
                        d.formats[i].name = v
                      })
                    }
                  />
                )}
              </Field>
              {S.variable && (
                <Field label="Size" className="w-32" tip={`How many bits instructions in this format take.${firstByte}`}>
                  {(id) => (
                    <WidthSelect
                      id={id}
                      value={String(W)}
                      onValue={(v) =>
                        update((d) => {
                          const w = Number(v)
                          d.formats[i].width = w
                          d.formats[i].fields.forEach((f) => {
                            f.hi = Math.min(num(f.hi), w - 1)
                            f.lo = Math.min(num(f.lo), w - 1)
                          })
                        })
                      }
                    />
                  )}
                </Field>
              )}
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TipHead tip="Fields named imm… hold immediate values; other fields are opcodes or registers.">Field</TipHead>
                  <TipHead tip={`Inclusive bit range, from ${W - 1} (left) to 0 (right). Every bit must belong to exactly one field.`}>Bits</TipHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {fm.fields.map((f, j) => (
                  <TableRow key={j}>
                    <TableCell>
                      <TextInput
                        aria-label="Field name"
                        className="min-w-28 font-mono"
                        value={f.name}
                        clean={sanitize.id}
                        onValue={(v) => update((d) => void (d.formats[i].fields[j].name = v))}
                      />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5 font-mono text-muted-foreground">
                        <NumInput
                          aria-label={`High bit of ${f.name}`}
                          className="w-18"
                          min={0}
                          max={W - 1}
                          value={f.hi}
                          onValue={(v) => update((d) => void (d.formats[i].fields[j].hi = v))}
                        />
                        <span aria-hidden="true">–</span>
                        <NumInput
                          aria-label={`Low bit of ${f.name}`}
                          className="w-18"
                          min={0}
                          max={W - 1}
                          value={f.lo}
                          onValue={(v) => update((d) => void (d.formats[i].fields[j].lo = v))}
                        />
                      </div>
                    </TableCell>
                    <TableCell>
                      <IconButton
                        label={`Remove field ${f.name}`}
                        className="hover:text-destructive"
                        onClick={() => update((d) => void d.formats[i].fields.splice(j, 1))}
                      >
                        <XIcon />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => update((d) => void d.formats[i].fields.push({ name: "field" + (d.formats[i].fields.length + 1), hi: 0, lo: 0 }))}
              >
                <PlusIcon /> Add field
              </Button>
            </div>
            <ImmediatesEditor S={S} fm={fm} update={update} />
          </ItemCard>
        )
      })}
      <AddButton
        onClick={() => {
          items.show(S.formats.length)
          update((d) => void d.formats.push(newFormat(d)))
        }}
      >
        Add format
      </AddButton>
    </div>
  )
}

/* ---------- Instructions ---------- */

export function InstructionsTab({ S, update }: TabProps) {
  const items = useOpenItem(S.instructions.length)
  return (
    <div className="flex flex-col gap-3">
      {!S.formats.length && <Hint>Define a format first, then instructions can use it.</Hint>}
      {S.instructions.map((it, i) => {
        const fm = fmtOf(S, it.format)
        const fields = fm ? sortedFields(fm) : []
        const byField = immByField(S, it.format)
        const ops = operandsOf(S, it)
        const defaultTemplate = [it.name, ops.map((o) => `{${o.name}}`).join(", ")].join(" ").trim()
        return (
          <ItemCard
            key={i}
            title={it.name || "instruction"}
            summary={fm ? [fm.name, (it.assembly || defaultTemplate).replace(/^\S+\s*/, "")].filter(Boolean).join(" · ") : "no format"}
            open={items.isOpen(i)}
            onToggle={() => items.toggle(i)}
            onRemove={() => {
              items.removed(i)
              update((d) => void d.instructions.splice(i, 1))
            }}
          >
            <Row>
              <Field label="Mnemonic">
                {(id) => (
                  <TextInput
                    id={id}
                    className="font-mono"
                    value={it.name}
                    clean={sanitize.id}
                    onValue={(v) => update((d) => void (d.instructions[i].name = v))}
                  />
                )}
              </Field>
              <Field label="Format">
                {(id) => (
                  <Select
                    value={fm ? it.format : ""}
                    onValueChange={(v) =>
                      update((d) => {
                        d.instructions[i].format = v
                        d.instructions[i].f = {}
                      })
                    }
                  >
                    <SelectTrigger id={id} className="w-full font-mono">
                      <SelectValue placeholder="Choose…" />
                    </SelectTrigger>
                    <SelectContent>
                      {S.formats
                        .filter((f) => f.name)
                        .map((f, k) => (
                          <SelectItem key={k} value={f.name} className="font-mono">
                            {f.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                )}
              </Field>
            </Row>
            {fields.length > 0 && (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Field</TableHead>
                    <TipHead tip="Fixed bits are the same every time this instruction is used, such as its opcode. Operand bits come from what you write in assembly: a register or an immediate.">
                      Value
                    </TipHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {fields.map((f) => {
                    const c = it.f[f.name] ?? { m: "op", v: "" }
                    const w = num(f.hi) - num(f.lo) + 1
                    const cw = Math.min(Math.max(w, 1), 32)
                    return (
                      <TableRow key={f.name}>
                        <TableCell className="font-mono">
                          {f.name}
                          <span className="ml-2 text-xs text-muted-foreground">
                            [{num(f.hi)}:{num(f.lo)}]
                          </span>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-2">
                            <Select value={c.m} onValueChange={(v) => update((d) => void (d.instructions[i].f[f.name].m = v as "fixed" | "op"))}>
                              <SelectTrigger size="sm" aria-label={`Role of ${f.name}`} className="w-28">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="fixed">Fixed</SelectItem>
                                <SelectItem value="op">Operand</SelectItem>
                              </SelectContent>
                            </Select>
                            {c.m === "fixed" ? (
                              <TextInput
                                aria-label={`Fixed value of ${f.name}, in binary`}
                                className="h-7 font-mono"
                                style={{ width: `${cw + 4}ch` }}
                                maxLength={Math.max(w, 1)}
                                placeholder={"0".repeat(cw)}
                                value={c.v}
                                clean={sanitize.bin}
                                onValue={(v) => update((d) => void (d.instructions[i].f[f.name].v = v))}
                              />
                            ) : (
                              <OperandInfo
                                S={S}
                                field={f.name}
                                imm={byField.get(f.name)?.name}
                                file={c.file}
                                onFile={(v) => update((d) => void (d.instructions[i].f[f.name].file = v))}
                              />
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            )}
            <More defaultOpen={!!(it.assembly || it.semantics)} label="Syntax and semantics">
              <Field
                label="Assembly syntax"
                tip={
                  <>
                    How the instruction is written in source. Put each operand in braces:{" "}
                    {ops.map((o) => `{${o.name}}`).join(" ") || "this one has none"}. Leave empty for the default shown.
                  </>
                }
              >
                {(id) => (
                  <TextInput
                    id={id}
                    className="font-mono"
                    placeholder={defaultTemplate}
                    value={it.assembly}
                    onValue={(v) => update((d) => void (d.instructions[i].assembly = v))}
                  />
                )}
              </Field>
              <Field label="Semantics" tip="Optional pseudocode describing what the instruction does. Documentation only; the assembler ignores it.">
                {(id) => (
                  <Textarea
                    id={id}
                    rows={2}
                    className="font-mono"
                    placeholder="rd = rs1 + rs2"
                    value={it.semantics}
                    onChange={(e) => {
                      const v = e.target.value
                      update((d) => void (d.instructions[i].semantics = v))
                    }}
                  />
                )}
              </Field>
            </More>
          </ItemCard>
        )
      })}
      <AddButton
        disabled={!S.formats.length}
        onClick={() => {
          items.show(S.instructions.length)
          update(
            (d) =>
              void d.instructions.push({ name: "op" + (d.instructions.length + 1), format: d.formats[0].name, assembly: "", semantics: "", f: {} }),
          )
        }}
      >
        Add instruction
      </AddButton>
    </div>
  )
}

/* ---------- Operand details (instruction field table) ---------- */

function OperandInfo({ S, field, imm, file, onFile }: { S: IsaState; field: string; imm?: string; file?: string; onFile: (v: string) => void }) {
  if (imm || /^imm/.test(field)) {
    const name = imm ?? field
    return (
      <span className="font-mono text-sm text-muted-foreground">
        {`{${name}}`} <span className="font-sans">immediate{imm ? "" : ", signed"}</span>
      </span>
    )
  }
  if (S.regfiles.length <= 1)
    return (
      <span className="font-mono text-sm text-muted-foreground">
        {`{${field}}`} <span className="font-sans">register{S.regfiles[0] ? ` in ${S.regfiles[0].name}` : ""}</span>
      </span>
    )
  return (
    <div className="flex items-center gap-2">
      <span className="font-mono text-sm text-muted-foreground">{`{${field}}`}</span>
      <Select value={file || S.regfiles[0].name} onValueChange={onFile}>
        <SelectTrigger size="sm" aria-label={`Register file of ${field}`} className="font-mono">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {S.regfiles.map((r) => (
            <SelectItem key={r.name} value={r.name} className="font-mono">
              {r.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

/* ---------- Immediates (inside a format card) ---------- */

function ImmediatesEditor({ S, fm, update }: { S: IsaState; fm: Format; update: Update }) {
  const list = S.immediates.map((im, idx) => ({ im, idx })).filter(({ im }) => im.format === fm.name)
  const free = sortedFields(fm).filter(
    (f) => /^imm/.test(f.name) && !S.immediates.some((im) => im.format === fm.name && im.parts.some((p) => p.field === f.name)),
  )
  return (
    <div className="border-t pt-3">
      <More
        label={list.length ? `Immediates (${list.length})` : "Immediates"}
        defaultOpen={list.length > 0}
        tip={
          <>
            Only needed when a value is split across several fields, is unsigned, or is pc-relative. Fields named imm… that no immediate uses are each
            a signed value on their own{free.length ? ` (here: ${free.map((f) => f.name).join(", ")})` : ""}.
          </>
        }
      >
        {list.map(({ im, idx }) => {
          const bits = immBits(S, im)
          const set = (fn: (x: (typeof S.immediates)[number]) => void) => update((d) => fn(d.immediates[idx]))
          return (
            <div key={idx} className="flex flex-col gap-3 rounded-md border p-3">
              <div className="flex flex-wrap items-end gap-3 *:basis-32">
                <Field label="Name" className="flex-1">
                  {(id) => (
                    <TextInput
                      id={id}
                      className="font-mono"
                      value={im.name}
                      clean={sanitize.id}
                      onValue={(v) =>
                        update((d) => {
                          const old = d.immediates[idx].name
                          d.immediates[idx].name = v
                          d.instructions.forEach((it) => {
                            if (it.format === fm.name) it.assembly = it.assembly.replaceAll(`{${old}}`, `{${v}}`)
                          })
                        })
                      }
                    />
                  )}
                </Field>
                <Field label="Sign" className="flex-1">
                  {(id) => (
                    <Select value={im.signed ? "s" : "u"} onValueChange={(v) => set((x) => void (x.signed = v === "s"))}>
                      <SelectTrigger id={id} className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="s">Signed</SelectItem>
                        <SelectItem value="u">Unsigned</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                </Field>
                <Field
                  label="Implied zero bits"
                  className="flex-1"
                  tip="Low bits that are always 0 and so not stored, such as 1 for branch offsets that are always even."
                >
                  {(id) => <NumInput id={id} min={0} max={63} value={im.zeros} onValue={(v) => set((x) => void (x.zeros = v))} />}
                </Field>
                <Field
                  label="Relative to"
                  className="flex-1"
                  tip="PC-relative: you write a target address (usually a label) and the assembler encodes target − pc."
                >
                  {(id) => (
                    <Select value={im.pcrel ? "pc" : "abs"} onValueChange={(v) => set((x) => void (x.pcrel = v === "pc"))}>
                      <SelectTrigger id={id} className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="abs">Nothing (absolute)</SelectItem>
                        <SelectItem value="pc">PC (relative)</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                </Field>
                <div className="flex-none basis-auto">
                  <IconButton
                    label={`Remove ${im.name || "immediate"}`}
                    className="hover:text-destructive"
                    onClick={() => update((d) => void d.immediates.splice(idx, 1))}
                  >
                    <Trash2Icon />
                  </IconButton>
                </div>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Field</TableHead>
                    <TipHead tip="Which bits of the value this field holds. Enter the lowest one; the range follows from the field's width.">
                      Value bits
                    </TipHead>
                    <TableHead className="w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {im.parts.map((p, j) => {
                    const f = fm.fields.find((x) => x.name === p.field)
                    const w = f ? fieldWidth(f) : 0
                    return (
                      <TableRow key={j}>
                        <TableCell>
                          <Select value={f ? p.field : ""} onValueChange={(v) => set((x) => void (x.parts[j].field = v))}>
                            <SelectTrigger size="sm" aria-label="Field" className="min-w-28 font-mono">
                              <SelectValue placeholder="Choose…" />
                            </SelectTrigger>
                            <SelectContent>
                              {sortedFields(fm)
                                .filter((x) => x.name)
                                .map((x) => (
                                  <SelectItem key={x.name} value={x.name} className="font-mono">
                                    {x.name}
                                  </SelectItem>
                                ))}
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <NumInput
                              aria-label={`Lowest value bit of ${p.field}`}
                              className="w-20"
                              min={0}
                              value={p.lsb}
                              onValue={(v) => set((x) => void (x.parts[j].lsb = v))}
                            />
                            <span className="font-mono text-sm whitespace-nowrap text-muted-foreground">
                              {f ? (w > 1 ? `[${num(p.lsb) + w - 1}:${num(p.lsb)}]` : `[${num(p.lsb)}]`) : ""}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <IconButton
                            label={`Remove ${p.field || "field"} from ${im.name}`}
                            className="hover:text-destructive"
                            onClick={() => set((x) => void x.parts.splice(j, 1))}
                          >
                            <XIcon />
                          </IconButton>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    set((x) => {
                      const used = new Set(x.parts.map((p) => p.field))
                      const next = sortedFields(fm)
                        .reverse()
                        .find((f) => !used.has(f.name) && /^imm/.test(f.name))
                      x.parts.push({ field: next?.name ?? "", lsb: immBits(S, x) })
                    })
                  }
                >
                  <PlusIcon /> Add field
                </Button>
                <span className="text-sm text-muted-foreground">
                  {bits}-bit {im.signed ? "signed" : "unsigned"} value
                  {num(im.zeros) ? `, low ${num(im.zeros)} bit${num(im.zeros) > 1 ? "s" : ""} always 0` : ""}
                </span>
              </div>
            </div>
          )
        })}
        <div>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              update((d) => {
                const taken = new Set(allImmediates(d).map((x) => x.name))
                let name = `imm_${fm.name.toLowerCase()}`
                for (let k = 2; taken.has(name); k++) name = `imm_${fm.name.toLowerCase()}${k}`
                d.immediates.push({ name, format: fm.name, signed: true, zeros: 0, pcrel: false, parts: [] })
              })
            }
          >
            <PlusIcon /> Add immediate
          </Button>
        </div>
      </More>
    </div>
  )
}

/* ---------- Pseudo-instructions ---------- */

export function PseudoTab({ S, update }: TabProps) {
  const items = useOpenItem(S.pseudos.length)
  return (
    <div className="flex flex-col gap-3">
      {!S.pseudos.length && <Hint>Optional shorthands, such as mv for addi, that the assembler rewrites into real instructions.</Hint>}
      {S.pseudos.map((p, i) => (
        <ItemCard
          key={i}
          title={mnemonicOf(p.assembly) || "pseudo"}
          summary={p.expands.trim() ? `→ ${p.expands.trim().split("\n")[0]}${p.expands.trim().includes("\n") ? " …" : ""}` : undefined}
          open={items.isOpen(i)}
          onToggle={() => items.toggle(i)}
          onRemove={() => {
            items.removed(i)
            update((d) => void d.pseudos.splice(i, 1))
          }}
        >
          <Field label="Written as" tip="The shorthand as it appears in source. Its {operands} are copied as text into each expansion line.">
            {(id) => (
              <TextInput
                id={id}
                className="font-mono"
                placeholder="mv {rd}, {rs}"
                value={p.assembly}
                onValue={(v) => update((d) => void (d.pseudos[i].assembly = v))}
              />
            )}
          </Field>
          <Field label="Expands to" tip="One real instruction per line.">
            {(id) => (
              <Textarea
                id={id}
                rows={Math.max(2, p.expands.split("\n").length)}
                className="font-mono"
                placeholder="addi {rd}, {rs}, 0"
                value={p.expands}
                onChange={(e) => {
                  const v = e.target.value
                  update((d) => void (d.pseudos[i].expands = v))
                }}
              />
            )}
          </Field>
        </ItemCard>
      ))}
      <AddButton
        onClick={() => {
          items.show(S.pseudos.length)
          update((d) => void d.pseudos.push({ assembly: "", expands: "" }))
        }}
      >
        Add pseudo-instruction
      </AddButton>
    </div>
  )
}

/** A new format: an opcode byte first for byte-oriented ISAs, else a 7-bit opcode at the bottom. */
function newFormat(d: IsaState): Format {
  const name = "F" + (d.formats.length + 1)
  const w = d.variable ? 16 : d.width
  if (w === 8) return { name, width: w, fields: [{ name: "opcode", hi: 7, lo: 0 }] }
  if (d.variable || w <= 16)
    return {
      name,
      width: w,
      fields: [
        { name: "operand", hi: w - 1, lo: 8 },
        { name: "opcode", hi: 7, lo: 0 },
      ],
    }
  return {
    name,
    fields: [
      { name: "payload", hi: w - 1, lo: 7 },
      { name: "opcode", hi: 6, lo: 0 },
    ],
  }
}
