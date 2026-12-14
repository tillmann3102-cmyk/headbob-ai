import { motion, type HTMLMotionProps } from 'framer-motion';
import { forwardRef, type ReactNode } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'dark';
const variants: Record<Variant, string> = {
  primary: 'bg-brand text-white shadow-glow hover:brightness-110',
  secondary: 'bg-white text-ink border border-line shadow-card hover:border-violet/40',
  ghost: 'bg-transparent text-ink-2 hover:bg-violet-soft hover:text-violet',
  danger: 'bg-white text-red-600 border border-red-200 hover:bg-red-50',
  dark: 'bg-white/12 text-white border border-white/15 hover:bg-white/20 backdrop-blur',
};

export interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  variant?: Variant;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  icon?: ReactNode;
  children?: ReactNode;
}

const sizes = {
  sm: 'h-9 px-3.5 text-[13px] rounded-xl gap-1.5',
  md: 'h-11 px-4.5 text-[15px] rounded-2xl gap-2',
  lg: 'h-13 px-6 text-[16px] rounded-2xl gap-2.5',
  xl: 'h-16 px-8 text-[17px] rounded-[22px] gap-3 tracking-wide',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', icon, children, className = '', disabled, ...rest },
  ref,
) {
  return (
    <motion.button
      ref={ref}
      whileTap={disabled ? undefined : { scale: 0.96 }}
      whileHover={disabled ? undefined : { y: -1 }}
      transition={{ type: 'spring', stiffness: 500, damping: 30 }}
      disabled={disabled}
      className={`inline-flex shrink-0 items-center justify-center font-semibold whitespace-nowrap transition-[filter,background,border-color,color,opacity] disabled:cursor-not-allowed disabled:opacity-45 ${sizes[size]} ${variants[variant]} ${className}`}
      {...rest}
    >
      {icon}
      {children}
    </motion.button>
  );
});

export function IconButton({ label, children, className = '', active, ...rest }: Omit<HTMLMotionProps<'button'>, 'children'> & { label: string; children: ReactNode; active?: boolean }) {
  return (
    <motion.button
      whileTap={{ scale: 0.9 }}
      aria-label={label}
      title={label}
      aria-pressed={active}
      className={`inline-flex size-11 shrink-0 items-center justify-center rounded-2xl transition-colors ${className}`}
      {...rest}
    >
      {children}
    </motion.button>
  );
}

export function Toggle({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  return (
    <label className={`flex min-h-12 items-center justify-between gap-4 py-1 ${disabled ? 'opacity-50' : ''}`}>
      <span>
        <span className="block text-[15px] font-medium text-ink">{label}</span>
        {hint && <span className="block text-[13px] text-ink-3">{hint}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative h-8 w-[52px] shrink-0 rounded-full transition-colors ${checked ? 'bg-brand' : 'bg-[#e4e1ee]'}`}
      >
        <motion.span
          layout
          transition={{ type: 'spring', stiffness: 600, damping: 35 }}
          className="absolute top-1 size-6 rounded-full bg-white shadow-md"
          style={{ left: checked ? 24 : 4 }}
        />
      </button>
    </label>
  );
}

export function Segmented<T extends string | number>({ value, options, onChange, label, size = 'md' }: { value: T; options: { value: T; label: string; hint?: string; disabled?: boolean }[]; onChange: (v: T) => void; label: string; size?: 'sm' | 'md' }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex w-full gap-1 rounded-2xl bg-[#efedf6] p-1">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={o.disabled}
            onClick={() => onChange(o.value)}
            className={`relative flex-1 rounded-xl px-2 font-semibold transition-colors disabled:opacity-40 ${size === 'sm' ? 'h-9 text-[13px]' : 'h-11 text-[14px]'} ${active ? 'text-ink' : 'text-ink-3 hover:text-ink-2'}`}
          >
            {active && <motion.span layoutId={`seg-${label}`} className="absolute inset-0 rounded-xl bg-white shadow-card" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
            <span className="relative">{o.label}</span>
            {o.hint && <span className="relative ml-1 text-[11px] font-medium text-ink-3">{o.hint}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function Slider({ label, value, min = 0, max = 100, step = 1, onChange, onReset, format, icon, bipolar }: { label: string; value: number; min?: number; max?: number; step?: number; onChange: (v: number) => void; onReset?: () => void; format?: (v: number) => string; icon?: ReactNode; bipolar?: boolean }) {
  const pct = ((value - min) / (max - min)) * 100;
  const anchor = bipolar ? ((0 - min) / (max - min)) * 100 : 0;
  const id = `s-${label.replace(/\W+/g, '-').toLowerCase()}`;
  return (
    <div className="py-0.5">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="flex items-center gap-2 text-[15px] font-medium text-ink">
          {icon && <span className="text-violet">{icon}</span>}
          {label}
        </label>
        <button
          type="button"
          onClick={onReset}
          title="Tap to reset to the style default"
          className="min-w-12 rounded-lg px-2 py-1 text-right text-[14px] font-semibold tabular-nums text-ink-2 hover:bg-violet-soft hover:text-violet"
        >
          {format ? format(value) : bipolar && value > 0 ? `+${value}` : value}
        </button>
      </div>
      <input
        id={id}
        className="range -mt-1.5"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ ['--p' as string]: `${pct}%`, ['--a' as string]: `${anchor}%` }}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between">
      <h3 className="font-display text-[13px] font-semibold tracking-wide text-ink-3 uppercase">{children}</h3>
      {action}
    </div>
  );
}
