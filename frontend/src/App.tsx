import React, { useCallback, useEffect, useState } from 'react';
import {
  ChevronDown,
  Database,
  Home,
  type LucideIcon,
  Leaf,
  Lightbulb,
  Menu,
  MessageSquare,
  Settings,
  ShieldCheck,
  Target,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { AnalysisSessionBar } from './components/AnalysisSessionBar';
import { ChatDrawer } from './components/ChatDrawer';
import { CsvUploadModal } from './components/CsvUploadModal';
import { GoalsTab } from './components/GoalsTab';
import { HomeTab } from './components/HomeTab';
import { InsightsTab } from './components/InsightsTab';
import { InvestmentsTab } from './components/InvestmentsTab';
import { MoneyTab } from './components/MoneyTab';
import { ProfileSettingsModal } from './components/ProfileSettingsModal';
import { SaveBenefitsTab } from './components/SaveBenefitsTab';
import { api, setAuthRefreshHandler, setAuthTokenGetter, setUnauthorizedHandler } from './lib/api';
import {
  getValidAccessToken,
  isSupabaseClientConfigured,
  isValidJwtStructure,
  refreshAccessToken,
  supabase,
} from './lib/supabase';
import type {
  AnalysisSessionSummary,
  Bill,
  Goal,
  Household,
  HouseholdSummary,
  Iou,
  Loan,
  MainTab,
  Profile,
  ServiceStatus,
  Transaction,
  UnifiedAnalysisResponse,
} from './types/finance';

const MAIN_NAV: Array<{ tab: MainTab; label: string; icon: LucideIcon }> = [
  { tab: 'Home', label: 'Home', icon: Home },
  { tab: 'Money', label: 'Money', icon: Wallet },
  { tab: 'Goals', label: 'Goals', icon: Target },
  { tab: 'Save & Benefits', label: 'Save & Benefits', icon: ShieldCheck },
  { tab: 'Investments', label: 'Investments', icon: TrendingUp },
  { tab: 'Insights', label: 'Insights', icon: Lightbulb },
];

export function App() {
  const [activeTab, setActiveTab] = useState<MainTab>(() =>
    window.location.hash === '#forecast' ? 'Insights' : 'Home'
  );
  const [insightsFocus, setInsightsFocus] = useState<'forecast' | null>(() =>
    window.location.hash === '#forecast' ? 'forecast' : null
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [profileModal, setProfileModal] = useState<'family' | 'settings' | null>(null);
  const [chatOpen, setChatOpen] = useState(false);

  const [serviceStatus, setServiceStatus] = useState<ServiceStatus | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [household, setHousehold] = useState<Household | null>(null);
  const [summary, setSummary] = useState<HouseholdSummary | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [ious, setIous] = useState<Iou[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [analysisSessions, setAnalysisSessions] = useState<AnalysisSessionSummary[]>([]);
  const [unifiedAnalysis, setUnifiedAnalysis] = useState<UnifiedAnalysisResponse | null>(null);
  const [inputHubOpen, setInputHubOpen] = useState(false);
  const [inputHubMode, setInputHubMode] = useState<'choose' | 'upload'>('choose');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Supabase Auth UI state when Supabase is configured and user isn't signed in yet
  const [needsAuth, setNeedsAuth] = useState(false);
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authMsg, setAuthMsg] = useState<string | null>(null);

  const clearWorkspaceState = useCallback(() => {
    setProfile(null);
    setHousehold(null);
    setSummary(null);
    setTransactions([]);
    setBills([]);
    setLoans([]);
    setIous([]);
    setGoals([]);
    setAnalysisSessions([]);
    setUnifiedAnalysis(null);
    setInputHubOpen(false);
    setProfileModal(null);
    setChatOpen(false);
  }, []);

  const loadHouseholdWorkspace = useCallback(async (targetHouseholdId?: string) => {
    setError(null);
    const [statusRes, profRes, households] = await Promise.all([
      api.getStatus(),
      api.getProfile(),
      api.listHouseholds(),
    ]);
    setServiceStatus(statusRes);
    setProfile(profRes);

    let activeHousehold = households.find((h) => h.id === targetHouseholdId) || households[0];
    if (!activeHousehold) {
      activeHousehold = await api.createHousehold({ name: 'My Family Household', currency: 'INR' } as {
        name: string;
      });
    }
    setHousehold(activeHousehold);

    const [sumRes, txRes, billRes, loanRes, iouRes, goalRes, sessionsRes, unifiedRes] = await Promise.all([
      api.getSummary(activeHousehold.id),
      api.listTransactions(activeHousehold.id),
      api.listBills(activeHousehold.id),
      api.listLoans(activeHousehold.id),
      api.listIous(activeHousehold.id),
      api.listGoals(activeHousehold.id),
      api.listAnalysisSessions(activeHousehold.id),
      api.getUnifiedAnalysis(activeHousehold.id, 'active', false),
    ]);
    setSummary(sumRes);
    setTransactions(txRes);
    setBills(billRes);
    setLoans(loanRes);
    setIous(iouRes);
    setGoals(goalRes);
    setAnalysisSessions(sessionsRes);
    setUnifiedAnalysis(unifiedRes);

    if (import.meta.env.DEV) {
      api
        .getAiModelsStatus()
        .then((aiStatus) => {
          console.info('[SpendWise Dev] GET /api/v1/ai-models/status:', aiStatus);
        })
        .catch((aiErr) => {
          console.warn(
            '[SpendWise Dev] AI models status check failed:',
            aiErr instanceof Error ? aiErr.message : String(aiErr)
          );
        });
    }
  }, []);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const win = window as unknown as Record<string, unknown>;
    win.__spendwiseVerifyAiModels = async () => {
      const status = await api.getAiModelsStatus();
      console.info('[SpendWise Dev] GET /api/v1/ai-models/status:', status);
      return status;
    };
    return () => {
      delete win.__spendwiseVerifyAiModels;
    };
  }, []);

  useEffect(() => {
    let active = true;
    let subscription: { unsubscribe: () => void } | null = null;

    const init = async () => {
      setLoading(true);
      setError(null);
      try {
        const st = await api.getStatus();
        if (!active) return;
        setServiceStatus(st);

        if (st.demo_mode) {
          setAuthTokenGetter(async () => null);
          setAuthRefreshHandler(null);
          setUnauthorizedHandler(null);
          setNeedsAuth(false);
          await loadHouseholdWorkspace();
        } else if (isSupabaseClientConfigured && supabase) {
          setAuthTokenGetter(() => getValidAccessToken());
          setAuthRefreshHandler(() => refreshAccessToken());
          setUnauthorizedHandler(async () => {
            await supabase?.auth.signOut({ scope: 'local' });
            if (!active) return;
            clearWorkspaceState();
            setAuthMsg('Your session has expired. Please sign in again.');
            setNeedsAuth(true);
          });

          const { data: authListener } = supabase.auth.onAuthStateChange((event) => {
            if (!active) return;
            if (event === 'SIGNED_OUT') {
              clearWorkspaceState();
              setError(null);
              setNeedsAuth(true);
            }
          });
          subscription = authListener.subscription;

          const validToken = await getValidAccessToken();
          if (!active) return;
          if (!validToken) {
            await supabase.auth.signOut({ scope: 'local' });
            clearWorkspaceState();
            setNeedsAuth(true);
            return;
          }
          await loadHouseholdWorkspace();
        } else {
          setAuthTokenGetter(async () => null);
          setAuthRefreshHandler(null);
          setUnauthorizedHandler(null);
          clearWorkspaceState();
          setError(
            'Frontend Supabase configuration is missing. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to frontend/.env and restart Vite.'
          );
          setNeedsAuth(true);
        }
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to connect to SpendWise AI backend.');
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    init();
    return () => {
      active = false;
      subscription?.unsubscribe();
      setAuthRefreshHandler(null);
      setUnauthorizedHandler(null);
    };
  }, [clearWorkspaceState, loadHouseholdWorkspace]);

  // Close mobile drawer on Escape
  useEffect(() => {
    if (!mobileMenuOpen && !profileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setProfileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileMenuOpen, profileMenuOpen]);

  const handleSupabaseAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setAuthMsg(null);
    setError(null);
    if (authMode === 'signup') {
      const { data, error: signErr } = await supabase.auth.signUp({
        email: authEmail.trim(),
        password: authPassword,
      });
      if (signErr) {
        setError(signErr.message);
      } else if (isValidJwtStructure(data.session?.access_token)) {
        setNeedsAuth(false);
        setLoading(true);
        try {
          await loadHouseholdWorkspace();
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Unable to load household workspace.');
        } finally {
          setLoading(false);
        }
      } else {
        setAuthMsg('Account created. Check your email if confirmation is enabled, then sign in.');
      }
    } else {
      const { data, error: signErr } = await supabase.auth.signInWithPassword({
        email: authEmail.trim(),
        password: authPassword,
      });
      if (signErr) {
        setError(signErr.message);
      } else if (!isValidJwtStructure(data.session?.access_token)) {
        setError('Sign-in did not return a valid session token. Please try again.');
      } else {
        setNeedsAuth(false);
        setLoading(true);
        try {
          await loadHouseholdWorkspace();
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Unable to load household workspace.');
        } finally {
          setLoading(false);
        }
      }
    }
  };

  const handleSignOut = async () => {
    setProfileModal(null);
    if (serviceStatus?.demo_mode) {
      await loadHouseholdWorkspace();
      return;
    }
    if (supabase) {
      await supabase.auth.signOut();
      clearWorkspaceState();
      setError(null);
      setAuthMsg(null);
      setNeedsAuth(true);
    }
  };

  const refreshActive = async () => {
    if (!household) return;
    await loadHouseholdWorkspace(household.id);
  };

  const handleDeleteTransactionOnHome = async (txId: string) => {
    if (!household) return;
    await api.deleteTransaction(household.id, txId);
    await refreshActive();
  };

  const openInputHub = (mode: 'choose' | 'upload' = 'choose') => {
    setInputHubMode(mode);
    setInputHubOpen(true);
  };

  const handleNavigateToForecast = useCallback(() => {
    setActiveTab('Insights');
    setInsightsFocus('forecast');
    if (window.location.hash !== '#forecast') {
      window.history.pushState(null, '', '#forecast');
    }
  }, []);

  const handleSelectTab = useCallback((tab: MainTab) => {
    setActiveTab(tab);
    setInsightsFocus(null);
    if (window.location.hash === '#forecast' && tab !== 'Insights') {
      window.history.pushState(null, '', window.location.pathname + window.location.search);
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      if (window.location.hash === '#forecast') {
        setActiveTab('Insights');
        setInsightsFocus('forecast');
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleActivateSession = async (sessionId: string) => {
    if (!household) return;
    setUnifiedAnalysis(null);
    await api.activateAnalysisSession(household.id, sessionId);
    await loadHouseholdWorkspace(household.id);
  };

  const handleDeleteSession = async (sessionId: string) => {
    if (!household) return;
    await api.deleteAnalysisSession(household.id, sessionId);
    await loadHouseholdWorkspace(household.id);
  };

  const handleRunForecast = async (horizonMonths: number) => {
    if (!household) return;
    const activeSid = unifiedAnalysis?.session.session_id || 'active';
    const fcRes = await api.runSessionForecast(household.id, activeSid, horizonMonths);
    setUnifiedAnalysis(fcRes);
  };

  const activeSession = unifiedAnalysis?.session || analysisSessions.find((s) => s.is_active) || null;
  const userInitial = (profile?.display_name || 'A').trim().charAt(0).toUpperCase();
  const displayName = profile?.display_name || 'Household';

  const todayFormatted = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  if (needsAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0A0F0D] p-4">
        <div className="card-surface w-full max-w-md space-y-5 p-7 shadow-2xl">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#214D36] text-[#46C98A]">
              <Leaf className="h-5 w-5" strokeWidth={2} />
            </div>
            <div>
              <h1 className="text-xl font-semibold text-[#F1F3EF]">SpendWise AI</h1>
              <p className="text-xs text-[#7A867F]">Indian Household Finance</p>
            </div>
          </div>
          <p className="text-sm text-[#A5B1AB]">
            Sign in with your household account. We never store Aadhaar, PAN, UPI PINs, or card numbers.
          </p>
          {error && (
            <div className="rounded-lg border border-[#E77F77]/40 bg-[#E77F77]/10 p-3 text-xs text-[#E77F77]">
              {error}
            </div>
          )}
          {authMsg && (
            <div className="rounded-lg border border-[#10B981]/40 bg-[#10B981]/10 p-3 text-xs text-[#46C98A]">
              {authMsg}
            </div>
          )}
          <form onSubmit={handleSupabaseAuth} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Email address</label>
              <input
                type="email"
                required
                className="input-field"
                placeholder="you@example.com"
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Password</label>
              <input
                type="password"
                required
                className="input-field"
                placeholder="Enter your password"
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
              />
            </div>
            <button type="submit" className="btn-primary w-full py-2.5 text-sm">
              {authMode === 'signin' ? 'Sign In' : 'Create Account'}
            </button>
          </form>
          <button
            type="button"
            onClick={() => setAuthMode(authMode === 'signin' ? 'signup' : 'signin')}
            className="text-xs font-medium text-[#46C98A] hover:underline"
          >
            {authMode === 'signin' ? 'Need an account? Sign up' : 'Already have an account? Sign in'}
          </button>
        </div>
      </div>
    );
  }

  const sidebarNavContent = (onAfterSelect?: () => void) => (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div className="flex items-center justify-between px-5 pb-6 pt-6">
        <button
          type="button"
          onClick={() => {
            setActiveTab('Home');
            onAfterSelect?.();
          }}
          className="flex items-center gap-2.5 text-left"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#214D36] text-[#46C98A]">
            <Leaf className="h-5 w-5" strokeWidth={2} />
          </div>
          <div>
            <span className="block text-[17px] font-semibold tracking-tight text-[#F1F3EF]">
              SpendWise
            </span>
            <span className="block text-[10px] font-medium uppercase tracking-widest text-[#7A867F]">
              Household AI
            </span>
          </div>
        </button>
        {onAfterSelect && (
          <button
            type="button"
            onClick={onAfterSelect}
            className="rounded-lg p-1.5 text-[#A5B1AB] hover:bg-white/[0.06] hover:text-[#F1F3EF] lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Primary Nav */}
      <nav className="flex-1 space-y-1 px-3" aria-label="Main navigation">
        {MAIN_NAV.map(({ tab, label, icon: Icon }) => {
          const active = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => {
                handleSelectTab(tab);
                onAfterSelect?.();
              }}
              aria-current={active ? 'page' : undefined}
              className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                active
                  ? 'bg-[#214D36] text-[#F1F3EF]'
                  : 'text-[#A5B1AB] hover:bg-white/[0.04] hover:text-[#F1F3EF]'
              }`}
            >
              <Icon
                className={`h-[18px] w-[18px] shrink-0 ${active ? 'text-[#46C98A]' : 'text-[#7A867F]'}`}
                strokeWidth={1.75}
              />
              <span className="truncate">{label}</span>
            </button>
          );
        })}

        <div className="my-4 border-t border-white/[0.07]" />

        <button
          type="button"
          onClick={() => {
            setChatOpen(true);
            onAfterSelect?.();
          }}
          className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#A5B1AB] transition-colors hover:bg-white/[0.04] hover:text-[#F1F3EF]"
        >
          <MessageSquare className="h-[18px] w-[18px] shrink-0 text-[#D7B56D]" strokeWidth={1.75} />
          <span>Ask AI</span>
        </button>

        <button
          type="button"
          onClick={() => {
            openInputHub('choose');
            onAfterSelect?.();
          }}
          className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#A5B1AB] transition-colors hover:bg-white/[0.04] hover:text-[#F1F3EF]"
        >
          <Database className="h-[18px] w-[18px] shrink-0 text-[#7A867F]" strokeWidth={1.75} />
          <span>Data & Uploads</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setProfileModal('family');
            onAfterSelect?.();
          }}
          className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#A5B1AB] transition-colors hover:bg-white/[0.04] hover:text-[#F1F3EF]"
        >
          <Users className="h-[18px] w-[18px] shrink-0 text-[#7A867F]" strokeWidth={1.75} />
          <span>Family Profile</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setProfileModal('settings');
            onAfterSelect?.();
          }}
          className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#A5B1AB] transition-colors hover:bg-white/[0.04] hover:text-[#F1F3EF]"
        >
          <Settings className="h-[18px] w-[18px] shrink-0 text-[#7A867F]" strokeWidth={1.75} />
          <span>Settings</span>
        </button>
      </nav>

      {/* Bottom tagline */}
      <div className="mt-auto px-5 pb-6 pt-4">
        <div className="rounded-xl border border-white/[0.06] bg-gradient-to-t from-[#16291F]/80 to-transparent px-3.5 py-3">
          <p className="text-xs font-medium italic leading-relaxed text-[#D7B56D]/85">
            Smarter Finances
            <br />
            for Your Household
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0A0F0D] text-[#F1F3EF]">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-white/[0.07] bg-[#101815] lg:block">
        {sidebarNavContent()}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 h-full w-64 max-w-[82vw] border-r border-white/[0.08] bg-[#101815] shadow-2xl">
            {sidebarNavContent(() => setMobileMenuOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-h-screen flex-col lg:pl-60">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 border-b border-white/[0.07] bg-[#0A0F0D]/90 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-[1380px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.09] bg-[#151E1A] text-[#F1F3EF] lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-medium uppercase tracking-wider text-[#7A867F]">
                  {todayFormatted}
                </p>
                <h1 className="truncate text-base font-semibold text-[#F1F3EF] sm:text-lg">
                  {activeTab === 'Home' ? 'Overview' : activeTab}
                </h1>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2.5">
              {serviceStatus?.demo_mode && (
                <span className="hidden items-center gap-1.5 rounded-full border border-[#D7B56D]/25 bg-[#D7B56D]/10 px-2.5 py-1 text-[11px] font-medium text-[#D7B56D] sm:inline-flex">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#D7B56D]" />
                  Demo Mode
                </span>
              )}

              <button
                type="button"
                onClick={() => setChatOpen(true)}
                className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
              >
                <MessageSquare className="h-3.5 w-3.5 text-[#46C98A]" />
                <span className="hidden sm:inline">Ask AI</span>
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((v) => !v)}
                  className="flex items-center gap-2 rounded-full border border-white/[0.09] bg-[#151E1A] py-1 pl-1 pr-2.5 text-xs font-medium text-[#F1F3EF] transition-colors hover:border-white/20"
                  aria-expanded={profileMenuOpen}
                  aria-label="Open profile menu"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#214D36] text-xs font-semibold text-[#46C98A]">
                    {userInitial}
                  </span>
                  <span className="hidden max-w-[200px] truncate sm:inline">{displayName}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-[#7A867F]" />
                </button>

                {profileMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-10"
                      onClick={() => setProfileMenuOpen(false)}
                    />
                    <div className="absolute right-0 z-20 mt-2 w-52 overflow-hidden rounded-xl border border-white/[0.1] bg-[#151E1A] p-1.5 shadow-2xl">
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          setProfileModal('family');
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#F1F3EF] hover:bg-[#1B2721]"
                      >
                        <Users className="h-4 w-4 text-[#46C98A]" />
                        Family Profile
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          setProfileModal('settings');
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#F1F3EF] hover:bg-[#1B2721]"
                      >
                        <Settings className="h-4 w-4 text-[#A5B1AB]" />
                        Settings & Privacy
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Subtle Dataset Session Bar */}
        {household && (
          <AnalysisSessionBar
            sessions={analysisSessions}
            activeSession={activeSession}
            onActivateSession={handleActivateSession}
            onDeleteSession={handleDeleteSession}
            onCompareSessions={(ids) => api.compareAnalysisSessions(household.id, ids)}
            onOpenInputHub={() => openInputHub('choose')}
          />
        )}

        {/* Page Content */}
        <main className="mx-auto w-full max-w-[1380px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {error && (
            <div className="mb-5 rounded-xl border border-[#E77F77]/40 bg-[#E77F77]/10 px-4 py-3 text-sm text-[#E77F77]">
              {error}
            </div>
          )}

          {loading ? (
            <div className="card-surface flex items-center justify-center gap-3 p-12 text-sm text-[#A5B1AB]">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#10B981]/30 border-t-[#10B981]" />
              Loading SpendWise AI...
            </div>
          ) : (
            household && (
              <>
                {activeTab === 'Home' && (
                  <HomeTab
                    displayName={displayName}
                    summary={summary}
                    unifiedAnalysis={unifiedAnalysis}
                    recentTransactions={transactions}
                    onDeleteTransaction={handleDeleteTransactionOnHome}
                    onNavigate={handleSelectTab}
                    onNavigateToForecast={handleNavigateToForecast}
                    onOpenChat={() => setChatOpen(true)}
                    onOpenInputHub={openInputHub}
                  />
                )}
                {activeTab === 'Money' && (
                  <MoneyTab
                    householdId={household.id}
                    members={household.members}
                    transactions={transactions}
                    bills={bills}
                    loans={loans}
                    ious={ious}
                    onRefresh={refreshActive}
                  />
                )}
                {activeTab === 'Goals' && (
                  <GoalsTab
                    householdId={household.id}
                    goals={goals}
                    members={household.members}
                    availableMonthlyBalance={
                      unifiedAnalysis?.summary_compatible.cashflow.available_balance ||
                      summary?.cashflow.available_balance ||
                      0
                    }
                    onRefresh={refreshActive}
                  />
                )}
                {activeTab === 'Save & Benefits' && <SaveBenefitsTab householdId={household.id} />}
                {activeTab === 'Investments' && <InvestmentsTab householdId={household.id} />}
                {activeTab === 'Insights' && (
                  <InsightsTab
                    householdId={household.id}
                    summary={summary}
                    unifiedAnalysis={unifiedAnalysis}
                    goals={goals}
                    loans={loans}
                    onRunForecast={handleRunForecast}
                    focusSection={insightsFocus}
                    onFocusSectionConsumed={() => setInsightsFocus(null)}
                  />
                )}
              </>
            )
          )}
        </main>
      </div>

      <ChatDrawer
        open={chatOpen}
        onOpen={() => setChatOpen(true)}
        onClose={() => setChatOpen(false)}
        householdId={household?.id || null}
        activeSession={activeSession}
        geminiConfigured={Boolean(serviceStatus?.gemini_configured)}
      />

      {household && (
        <CsvUploadModal
          open={inputHubOpen}
          initialMode={inputHubMode}
          householdId={household.id}
          onClose={() => setInputHubOpen(false)}
          onChooseManual={(tab) => setActiveTab(tab)}
          onApprovedAnalysis={async (unified) => {
            setUnifiedAnalysis(unified);
            await loadHouseholdWorkspace(household.id);
          }}
        />
      )}

      {profileModal && (
        <ProfileSettingsModal
          open={Boolean(profileModal)}
          initialView={profileModal}
          onClose={() => setProfileModal(null)}
          household={household}
          profile={profile}
          serviceStatus={serviceStatus}
          onRefresh={refreshActive}
          onSignOut={handleSignOut}
        />
      )}
    </div>
  );
}

export default App;
