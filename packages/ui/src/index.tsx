import * as RDialog from "@radix-ui/react-dialog";
import * as RTabs from "@radix-ui/react-tabs";
import * as RTooltip from "@radix-ui/react-tooltip";
import {
  type ButtonHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useState,
} from "react";

export function Button({
  variant,
  className = "",
  ...r
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "default" }) {
  return (
    <button
      type="button"
      data-variant={variant ?? "default"}
      className={`pl-btn ${className}`}
      {...r}
    />
  );
}
export function IconButton({
  label,
  children,
  ...r
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <Tooltip content={label}>
      <button type="button" aria-label={label} className="pl-btn pl-icon-btn" {...r}>
        {children}
      </button>
    </Tooltip>
  );
}

export function Tabs({
  tabs,
  defaultValue,
  value,
  onValueChange,
}: {
  tabs: { value: string; label: string; content: ReactNode }[];
  defaultValue?: string;
  /** Controlled mode: pass both `value` and `onValueChange`. */
  value?: string;
  onValueChange?: (v: string) => void;
}) {
  return (
    <RTabs.Root
      {...(value !== undefined
        ? { value, ...(onValueChange ? { onValueChange } : {}) }
        : { defaultValue: defaultValue ?? tabs[0]?.value })}
    >
      <RTabs.List className="pl-tabs-list">
        {tabs.map((t) => (
          <RTabs.Trigger key={t.value} value={t.value} className="pl-tab">
            {t.label}
          </RTabs.Trigger>
        ))}
      </RTabs.List>
      {tabs.map((t) => (
        <RTabs.Content key={t.value} value={t.value}>
          {t.content}
        </RTabs.Content>
      ))}
    </RTabs.Root>
  );
}

export function Tooltip({ content, children }: { content: string; children: ReactNode }) {
  return (
    <RTooltip.Provider delayDuration={300}>
      <RTooltip.Root>
        <RTooltip.Trigger asChild>{children}</RTooltip.Trigger>
        <RTooltip.Portal>
          <RTooltip.Content className="pl-tooltip" sideOffset={6}>
            {content}
          </RTooltip.Content>
        </RTooltip.Portal>
      </RTooltip.Root>
    </RTooltip.Provider>
  );
}

export function Dialog({
  open,
  onOpenChange,
  title,
  children,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  children: ReactNode;
}) {
  return (
    <RDialog.Root open={open} onOpenChange={onOpenChange}>
      <RDialog.Portal>
        <RDialog.Overlay className="pl-overlay" />
        <RDialog.Content className="pl-dialog" aria-describedby={undefined}>
          <RDialog.Title>{title}</RDialog.Title>
          {children}
          <RDialog.Close asChild>
            <Button>Close</Button>
          </RDialog.Close>
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

export function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (v: string) => void;
}) {
  const id = useId();
  return (
    <label htmlFor={id} style={{ display: "grid", gap: 4 }}>
      {label}
      <select id={id} className="pl-input" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </label>
  );
}

export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
}) {
  const id = useId();
  const clamp = (v: number) =>
    Math.min(max ?? Number.POSITIVE_INFINITY, Math.max(min ?? Number.NEGATIVE_INFINITY, v));
  return (
    <label htmlFor={id} style={{ display: "grid", gap: 4 }}>
      {label}
      <input
        id={id}
        className="pl-input"
        type="number"
        value={value}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (Number.isFinite(v)) onChange(clamp(v));
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp") {
            e.preventDefault();
            onChange(clamp(value + 1));
          }
          if (e.key === "ArrowDown") {
            e.preventDefault();
            onChange(clamp(value - 1));
          }
        }}
      />
    </label>
  );
}

export function InspectorSection({
  title,
  children,
  defaultOpen = true,
}: {
  title: string;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  return (
    <details className="pl-section" open={defaultOpen}>
      <summary>{title}</summary>
      <div style={{ display: "grid", gap: 8, paddingBottom: 12 }}>{children}</div>
    </details>
  );
}

export interface TreeItem {
  id: string;
  label: string;
  children?: TreeItem[];
}
export function TreeView({
  items,
  selectedId,
  onSelect,
}: {
  items: TreeItem[];
  selectedId?: string | null;
  onSelect: (id: string) => void;
}) {
  const flat: string[] = [];
  const collect = (xs: TreeItem[]) =>
    xs.forEach((x) => {
      flat.push(x.id);
      if (x.children) collect(x.children);
    });
  collect(items);
  const onKey = (e: KeyboardEvent) => {
    const i = flat.indexOf(selectedId ?? "");
    if (e.key === "ArrowDown") {
      e.preventDefault();
      const nx = flat[Math.min(flat.length - 1, i + 1)];
      if (nx) onSelect(nx);
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      const nx = flat[Math.max(0, i - 1)];
      if (nx) onSelect(nx);
    }
  };
  const render = (xs: TreeItem[], depth: number): ReactNode =>
    xs.map((x) => (
      <div key={x.id} role="none">
        <div
          role="treeitem"
          tabIndex={x.id === selectedId || (!selectedId && x.id === flat[0]) ? 0 : -1}
          aria-selected={x.id === selectedId}
          aria-level={depth + 1}
          className="pl-tree-item"
          style={{ paddingLeft: 6 + depth * 14 }}
          onClick={() => onSelect(x.id)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onSelect(x.id);
            }
          }}
        >
          {x.label}
        </div>
        {/* biome-ignore lint/a11y/useSemanticElements: the ARIA tree pattern requires role="group" for nested levels */}
        {x.children ? <div role="group">{render(x.children, depth + 1)}</div> : null}
      </div>
    ));
  return (
    <div role="tree" onKeyDown={onKey}>
      {render(items, 0)}
    </div>
  );
}

export function Toast({
  message,
  onDone,
  ms = 3000,
}: {
  message: string | null;
  onDone: () => void;
  ms?: number;
}) {
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(onDone, ms);
    return () => clearTimeout(t);
  }, [message, onDone, ms]);
  return message ? (
    <div role="status" className="pl-toast">
      {message}
    </div>
  ) : null;
}
export function useToast() {
  const [m, setM] = useState<string | null>(null);
  return { message: m, show: setM, clear: () => setM(null) };
}
