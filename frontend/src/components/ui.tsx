import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  Car,
  ChevronDown,
  ChevronUp,
  GraduationCap,
  HeartPulse,
  Home,
  Receipt,
  Shield,
  ShoppingCart,
  Sparkles,
  Utensils,
  Wallet,
  X,
  Zap,
} from 'lucide-react';

export const SW_CHART_COLORS = [
  '#10B981',
  '#D7B56D',
  '#E77F77',
  '#4DA6A9',
  '#76B89A',
  '#8B9E95',
  '#B89758',
];

export const TOOLTIP_CONTENT_STYLE: React.CSSProperties = {
  backgroundColor: '#1B2721',
  border: '1px solid rgba(255,255,255,0.12)',
  borderRadius: '10px',
  color: '#F1F3EF',
  fontSize: '12px',
  fontFamily: 'Poppins, sans-serif',
  boxShadow: '0 12px 28px rgba(0, 0, 0, 0.45)',
};

type BadgeTone = 'emerald' | 'gold' | 'coral' | 'neutral' | 'muted';

interface BadgeProps {
  tone?: BadgeTone;
  children: React.ReactNode;
  className?: string;
}

const BADGE_CLASSES: Record<BadgeTone, string> = {
  emerald: 'bg-[#10B981]/15 text-[#46C98A] border-[#10B981]/30',
  gold: 'bg-[#D7B56D]/12 text-[#D7B56D] border-[#D7B56D]/30',
  coral: 'bg-[#E77F77]/14 text-[#E77F77] border-[#E77F77]/30',
  neutral: 'bg-[#1B2721] text-[#F1F3EF] border-white/10',
  muted: 'bg-white/[0.04] text-[#A5B1AB] border-white/[0.08]',
};

export const Badge: React.FC<BadgeProps> = ({ tone = 'neutral', children, className = '' }) => (
  <span
    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${BADGE_CLASSES[tone]} ${className}`}
  >
    {children}
  </span>
);

interface ProgressBarProps {
  value: number;
  tone?: 'emerald' | 'gold' | 'coral';
  height?: 'sm' | 'md';
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  value,
  tone = 'emerald',
  height = 'md',
}) => {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  const barColor =
    tone === 'gold' ? 'bg-[#D7B56D]' : tone === 'coral' ? 'bg-[#E77F77]' : 'bg-[#10B981]';
  return (
    <div className={`w-full overflow-hidden rounded-full bg-white/[0.08] ${height === 'sm' ? 'h-1.5' : 'h-2'}`}>
      <div
        className={`h-full rounded-full transition-all duration-300 ${barColor}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
};

interface ExpandableSectionProps {
  title: string;
  subtitle?: string;
  defaultOpen?: boolean;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export const ExpandableSection: React.FC<ExpandableSectionProps> = ({
  title,
  subtitle,
  defaultOpen = false,
  rightSlot,
  children,
  className = '',
}) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={`card-surface overflow-hidden ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-white/[0.02]"
      >
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[#F1F3EF]">{title}</p>
          {subtitle && <p className="mt-0.5 text-xs text-[#A5B1AB]">{subtitle}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {rightSlot}
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#1B2721] text-[#A5B1AB]">
            {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </span>
        </div>
      </button>
      {open && <div className="border-t border-white/[0.08] px-5 py-4">{children}</div>}
    </div>
  );
};

interface DetailDrawerProps {
  open: boolean;
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
}

export const DetailDrawer: React.FC<DetailDrawerProps> = ({
  open,
  title,
  subtitle,
  badge,
  onClose,
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="flex h-full w-full max-w-lg flex-col border-l border-white/[0.08] bg-[#101815] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] px-6 py-5">
          <div className="min-w-0 space-y-1.5">
            {badge && <div>{badge}</div>}
            <h2 className="text-lg font-semibold leading-snug text-[#F1F3EF]">{title}</h2>
            {subtitle && <p className="text-xs text-[#A5B1AB]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#1B2721] text-[#A5B1AB] transition-colors hover:text-[#F1F3EF]"
            aria-label="Close details"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  );
};

interface DrawerSectionProps {
  title: string;
  children: React.ReactNode;
}

export const DrawerSection: React.FC<DrawerSectionProps> = ({ title, children }) => (
  <div className="space-y-1.5 border-b border-white/[0.06] pb-4 last:border-b-0 last:pb-0">
    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#7A867F]">{title}</h3>
    <div className="text-sm leading-relaxed text-[#A5B1AB]">{children}</div>
  </div>
);

interface CategoryIconProps {
  category: string;
  type?: 'income' | 'expense';
  size?: 'sm' | 'md';
}

export const CategoryIcon: React.FC<CategoryIconProps> = ({ category, type, size = 'md' }) => {
  const norm = (category || '').toLowerCase();
  const boxCls = size === 'sm' ? 'h-8 w-8 rounded-lg' : 'h-10 w-10 rounded-xl';
  const iconCls = size === 'sm' ? 'h-4 w-4' : 'h-4 w-4';

  let Icon = Receipt;
  let tintCls = 'bg-[#1B2721] text-[#A5B1AB]';

  if (type === 'income' || norm.includes('salary') || norm.includes('income')) {
    Icon = Wallet;
    tintCls = 'bg-[#10B981]/15 text-[#46C98A]';
  } else if (norm.includes('business') || norm.includes('freelance')) {
    Icon = Briefcase;
    tintCls = 'bg-[#10B981]/15 text-[#46C98A]';
  } else if (norm.includes('grocer') || norm.includes('essential') || norm.includes('vegetable')) {
    Icon = ShoppingCart;
    tintCls = 'bg-[#46C98A]/12 text-[#46C98A]';
  } else if (norm.includes('housing') || norm.includes('rent') || norm.includes('home')) {
    Icon = Home;
    tintCls = 'bg-[#D7B56D]/12 text-[#D7B56D]';
  } else if (norm.includes('util') || norm.includes('electric') || norm.includes('bill') || norm.includes('wifi')) {
    Icon = Zap;
    tintCls = 'bg-[#D7B56D]/12 text-[#D7B56D]';
  } else if (norm.includes('dining') || norm.includes('food') || norm.includes('subscri')) {
    Icon = Utensils;
    tintCls = 'bg-[#E77F77]/14 text-[#E77F77]';
  } else if (norm.includes('transport') || norm.includes('fuel') || norm.includes('travel')) {
    Icon = Car;
    tintCls = 'bg-[#D7B56D]/12 text-[#D7B56D]';
  } else if (norm.includes('health') || norm.includes('medical')) {
    Icon = HeartPulse;
    tintCls = 'bg-[#E77F77]/14 text-[#E77F77]';
  } else if (norm.includes('education') || norm.includes('school')) {
    Icon = GraduationCap;
    tintCls = 'bg-[#46C98A]/12 text-[#46C98A]';
  } else if (norm.includes('insur')) {
    Icon = Shield;
    tintCls = 'bg-[#10B981]/12 text-[#46C98A]';
  } else if (norm.includes('goal') || norm.includes('saving')) {
    Icon = Sparkles;
    tintCls = 'bg-[#10B981]/15 text-[#46C98A]';
  }

  return (
    <div className={`flex shrink-0 items-center justify-center ${boxCls} ${tintCls}`}>
      <Icon className={iconCls} strokeWidth={1.75} />
    </div>
  );
};

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({ icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.12] bg-[#0A0F0D]/40 px-6 py-10 text-center">
    {icon && (
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[#1B2721] text-[#46C98A]">
        {icon}
      </div>
    )}
    <p className="text-sm font-semibold text-[#F1F3EF]">{title}</p>
    <p className="mt-1 max-w-sm text-xs text-[#A5B1AB]">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);

interface PageHeaderProps {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({ title, description, actions }) => (
  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
    <div>
      <h2 className="text-2xl font-semibold tracking-tight text-[#F1F3EF]">{title}</h2>
      {description && <p className="mt-0.5 text-sm text-[#A5B1AB]">{description}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
  </div>
);
