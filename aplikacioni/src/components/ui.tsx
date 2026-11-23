import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { AlertTriangle, BadgeCheck, CheckCircle2, ClipboardCheck, FileText, Info, ShieldAlert, XCircle } from "lucide-react";

export function cn(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}

/* ───────── layout ───────── */

export function Container({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8", className)} {...props} />;
}

export function PageHeader({
  title,
  subtitle,
  eyebrow,
  actions,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  eyebrow?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-4 pb-6 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="min-w-0">
        {eyebrow && <div className="eyebrow mb-2">{eyebrow}</div>}
        <h1 className="text-2xl font-bold text-ink-950 sm:text-[28px]">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-2xl text-[15px] text-ink-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("card", className)} {...props} />;
}

export function CardHeader({ title, action, subtitle }: { title: ReactNode; action?: ReactNode; subtitle?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-ink-100 px-5 py-4">
      <div>
        <h2 className="text-[15px] font-semibold text-ink-950">{title}</h2>
        {subtitle && <p className="mt-0.5 text-sm text-ink-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

/* ───────── buttons ───────── */

type Variant = "primary" | "brand" | "secondary" | "ghost" | "danger" | "outline";
type Size = "sm" | "md" | "lg";

const variants: Record<Variant, string> = {
  primary: "bg-ink-950 text-white hover:bg-ink-800 active:bg-ink-700 shadow-sm",
  brand: "bg-brand text-ink-950 hover:bg-brand-600 active:bg-brand-700 shadow-sm font-semibold",
  secondary: "bg-white text-ink-900 border border-ink-200 hover:border-ink-300 hover:bg-ink-50 shadow-sm",
  outline: "border border-white/25 text-white hover:bg-white/10",
  ghost: "text-ink-700 hover:bg-ink-100",
  danger: "bg-danger text-white hover:bg-danger/90 shadow-sm",
};
const sizes: Record<Size, string> = {
  sm: "h-8 px-3 text-[13px] gap-1.5 rounded-md",
  md: "h-10 px-4 text-sm gap-2 rounded-lg",
  lg: "h-12 px-6 text-[15px] gap-2 rounded-lg",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", className?: string) {
  return cn(
    "inline-flex select-none items-center justify-center whitespace-nowrap font-medium transition-[background-color,border-color,transform] active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50",
    variants[variant],
    sizes[size],
    className,
  );
}

export function Button({
  variant,
  size,
  className,
  ...props
}: ComponentProps<"button"> & { variant?: Variant; size?: Size }) {
  return <button className={buttonClass(variant, size, className)} {...props} />;
}

export function ButtonLink({
  variant,
  size,
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) {
  return <Link className={buttonClass(variant, size, className)} {...props} />;
}

/* ───────── badges ───────── */

type Tone = "neutral" | "brand" | "success" | "danger" | "warning" | "info" | "dark";
const tones: Record<Tone, string> = {
  neutral: "bg-ink-100 text-ink-700 ring-ink-200",
  brand: "bg-brand-100 text-ink-900 ring-brand-600/30",
  success: "bg-success-50 text-success ring-success/20",
  danger: "bg-danger-50 text-danger ring-danger/20",
  warning: "bg-warning-50 text-warning ring-warning/20",
  info: "bg-info-50 text-info ring-info/20",
  dark: "bg-ink-950 text-white ring-ink-950",
};

export function Badge({ tone = "neutral", className, ...props }: ComponentProps<"span"> & { tone?: Tone }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-semibold ring-1 ring-inset",
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}

export function VerifiedBadge({ label, title, compact }: { label: string; title?: string; compact?: boolean }) {
  return (
    <span title={title ?? label} className="inline-flex items-center gap-1 text-[12px] font-semibold text-success">
      <BadgeCheck className="size-4" aria-hidden />
      {!compact && label}
      {compact && <span className="sr-only">{label}</span>}
    </span>
  );
}

export function InspectionBadge({ label, independent }: { label: string; independent?: boolean }) {
  return (
    <Badge tone={independent ? "info" : "neutral"}>
      <ClipboardCheck className="size-3.5" aria-hidden />
      {label}
    </Badge>
  );
}

export function DocumentsBadge({ label }: { label: string }) {
  return (
    <Badge tone="neutral">
      <FileText className="size-3.5" aria-hidden />
      {label}
    </Badge>
  );
}

const conditionTone: Record<string, Tone> = {
  VERY_GOOD: "success",
  GOOD: "success",
  USED: "neutral",
  NEEDS_REPAIR: "warning",
  PARTS_DONOR: "danger",
};
export function ConditionBadge({ condition, label }: { condition: string; label: string }) {
  return <Badge tone={conditionTone[condition] ?? "neutral"}>{label}</Badge>;
}

/* ───────── forms ───────── */

export function Label({ className, ...props }: ComponentProps<"label">) {
  return <label className={cn("mb-1.5 block text-[13px] font-semibold text-ink-800", className)} {...props} />;
}

export function Field({
  label,
  name,
  help,
  error,
  optional,
  children,
  className,
}: {
  label: ReactNode;
  name?: string;
  help?: ReactNode;
  error?: string;
  optional?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <Label htmlFor={name}>
        {label}
        {optional && <span className="ml-1 font-normal text-ink-400">({optional})</span>}
      </Label>
      {children}
      {error ? (
        <p className="mt-1.5 text-[13px] text-danger" role="alert">
          {error}
        </p>
      ) : help ? (
        <p className="mt-1.5 text-[13px] text-ink-500">{help}</p>
      ) : null}
    </div>
  );
}

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input id={props.id ?? props.name} className={cn("field-input", className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea id={props.id ?? props.name} className={cn("field-input min-h-28 resize-y", className)} {...props} />;
}

export function Select({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <select
      id={props.id ?? props.name}
      className={cn(
        "field-input appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%2212%22 fill=%22none%22 stroke=%22%2362696f%22 stroke-width=%222%22 viewBox=%220 0 24 24%22><path d=%22m6 9 6 6 6-6%22/></svg>')] bg-[right_12px_center] bg-no-repeat pr-9",
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function Checkbox({ label, className, ...props }: ComponentProps<"input"> & { label: ReactNode }) {
  return (
    <label className={cn("flex cursor-pointer items-start gap-2.5 text-sm text-ink-700", className)}>
      <input type="checkbox" className="mt-0.5 size-4 shrink-0 rounded border-ink-300 accent-ink-950" {...props} />
      <span>{label}</span>
    </label>
  );
}

/* ───────── feedback ───────── */

const alertStyles: Record<"info" | "success" | "warning" | "danger", { cls: string; Icon: typeof Info }> = {
  info: { cls: "border-info/20 bg-info-50 text-ink-800", Icon: Info },
  success: { cls: "border-success/20 bg-success-50 text-ink-800", Icon: CheckCircle2 },
  warning: { cls: "border-warning/25 bg-warning-50 text-ink-800", Icon: AlertTriangle },
  danger: { cls: "border-danger/20 bg-danger-50 text-ink-800", Icon: XCircle },
};

export function Alert({
  tone = "info",
  title,
  children,
  className,
  action,
}: {
  tone?: keyof typeof alertStyles;
  title?: ReactNode;
  children?: ReactNode;
  className?: string;
  action?: ReactNode;
}) {
  const { cls, Icon } = alertStyles[tone];
  const iconColor = { info: "text-info", success: "text-success", warning: "text-warning", danger: "text-danger" }[tone];
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cn("flex gap-3 rounded-xl border px-4 py-3 text-sm", cls, className)}>
      <Icon className={cn("mt-0.5 size-4.5 shrink-0", iconColor)} aria-hidden />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold text-ink-950">{title}</p>}
        {children && <div className={cn(!!title && "mt-0.5", "text-ink-700")}>{children}</div>}
      </div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </div>
  );
}

export function EmptyState({
  icon: Icon = ShieldAlert,
  title,
  text,
  action,
  className,
}: {
  icon?: typeof Info;
  title: ReactNode;
  text?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-2xl border border-dashed border-ink-200 bg-white px-6 py-14 text-center", className)}>
      <div className="mb-4 grid size-12 place-items-center rounded-xl bg-ink-50 ring-1 ring-ink-150">
        <Icon className="size-5.5 text-ink-500" aria-hidden />
      </div>
      <p className="font-semibold text-ink-950">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-ink-500">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Stat({
  label,
  value,
  hint,
  icon: Icon,
  href,
  accent,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: typeof Info;
  href?: string;
  accent?: boolean;
}) {
  const body = (
    <div
      className={cn(
        "card flex h-full flex-col justify-between gap-3 p-4 transition",
        href && "hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]",
        accent && "border-brand-600/40 bg-brand-50",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-ink-500">{label}</span>
        {Icon && <Icon className="size-4 text-ink-400" aria-hidden />}
      </div>
      <div>
        <div className="num font-display text-[26px] leading-none font-bold text-ink-950">{value}</div>
        {hint && <div className="mt-1.5 text-xs text-ink-500">{hint}</div>}
      </div>
    </div>
  );
  return href ? (
    <Link href={href} className="block h-full">
      {body}
    </Link>
  ) : (
    body
  );
}

export function CompanyAvatar({ name, logoUrl, size = 40 }: { name: string; logoUrl?: string | null; size?: number }) {
  const initials = name
    .replace(/GmbH|KG|AG|& Co\.|und|&/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  if (logoUrl) {
    return (
      <span
        className="grid shrink-0 place-items-center overflow-hidden rounded-lg bg-white ring-1 ring-ink-150"
        style={{ width: size, height: size }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoUrl} alt="" className="h-full w-full object-contain p-1" />
      </span>
    );
  }
  return (
    <span
      className="grid shrink-0 place-items-center rounded-lg bg-ink-900 font-display text-[13px] font-bold text-brand"
      style={{ width: size, height: size }}
      aria-hidden
    >
      {initials || "?"}
    </span>
  );
}

export function Divider({ className }: { className?: string }) {
  return <hr className={cn("border-ink-100", className)} />;
}

export function KeyValue({ items, className }: { items: { label: ReactNode; value: ReactNode }[]; className?: string }) {
  return (
    <dl className={cn("divide-y divide-ink-100", className)}>
      {items.map((item, i) => (
        <div key={i} className="flex items-baseline justify-between gap-4 py-2.5 text-sm">
          <dt className="text-ink-500">{item.label}</dt>
          <dd className="num text-right font-medium text-ink-900">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
