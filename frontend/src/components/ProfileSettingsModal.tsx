import React, { useEffect, useState } from 'react';
import { Trash2, UserPlus, Users, X } from 'lucide-react';
import { api } from '../lib/api';
import type { Household, Profile, ServiceStatus } from '../types/finance';
import { ConfirmDialog } from './ConfirmDialog';
import { Badge } from './ui';

interface ProfileSettingsModalProps {
  open: boolean;
  initialView: 'family' | 'settings';
  onClose: () => void;
  household: Household | null;
  profile: Profile | null;
  serviceStatus: ServiceStatus | null;
  onRefresh: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export const ProfileSettingsModal: React.FC<ProfileSettingsModalProps> = ({
  open,
  initialView,
  onClose,
  household,
  profile,
  serviceStatus,
  onRefresh,
  onSignOut,
}) => {
  const [view, setView] = useState<'family' | 'settings'>(initialView);
  const [memberName, setMemberName] = useState('');
  const [relationship, setRelationship] = useState('Spouse');
  const [ageGroup, setAgeGroup] = useState<'adult' | 'child' | 'senior'>('adult');
  const [isEarner, setIsEarner] = useState(false);
  const [shareWithHousehold, setShareWithHousehold] = useState(true);

  const [houseName, setHouseName] = useState(household?.name || '');
  const [houseState, setHouseState] = useState(household?.state || '');
  const [consentStorage, setConsentStorage] = useState(profile?.consent_financial_storage ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [confirmWipe, setConfirmWipe] = useState(false);

  useEffect(() => {
    setView(initialView);
  }, [initialView]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!household || !memberName.trim()) return;
    setBusy(true);
    setError(null);
    setSavedNotice(null);
    try {
      await api.addMember(household.id, {
        name: memberName.trim(),
        relationship,
        role: 'member',
        age_group: ageGroup,
        is_earner: isEarner,
        share_with_household: shareWithHousehold,
      });
      setMemberName('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add family member.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!household) return;
    setBusy(true);
    setError(null);
    setSavedNotice(null);
    try {
      await api.updateHousehold(household.id, {
        name: houseName.trim() || household.name,
        state: houseState.trim() || null,
      });
      await api.updateProfile({ consent_financial_storage: consentStorage });
      await onRefresh();
      setSavedNotice('Settings saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update settings.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/[0.1] bg-[#151E1A] shadow-2xl"
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-6 py-4">
          <div className="inline-flex rounded-xl border border-white/[0.08] bg-[#0A0F0D] p-1">
            <button
              type="button"
              onClick={() => setView('family')}
              className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors ${
                view === 'family' ? 'bg-[#214D36] text-[#F1F3EF]' : 'text-[#7A867F] hover:text-[#A5B1AB]'
              }`}
            >
              Family Profile
            </button>
            <button
              type="button"
              onClick={() => setView('settings')}
              className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors ${
                view === 'settings' ? 'bg-[#214D36] text-[#F1F3EF]' : 'text-[#7A867F] hover:text-[#A5B1AB]'
              }`}
            >
              Settings &amp; Privacy
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1B2721] text-[#A5B1AB] hover:text-[#F1F3EF]"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {error && (
            <div className="rounded-xl border border-[#E77F77]/40 bg-[#E77F77]/10 p-3 text-xs text-[#E77F77]">
              {error}
            </div>
          )}
          {savedNotice && (
            <div className="rounded-xl border border-[#10B981]/40 bg-[#10B981]/10 p-3 text-xs text-[#46C98A]">
              {savedNotice}
            </div>
          )}

          {view === 'family' && household && (
            <>
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#46C98A]" />
                  <h3 className="text-sm font-semibold text-[#F1F3EF]">Household Members</h3>
                </div>
                <p className="text-xs text-[#A5B1AB]">
                  Private member entries stay excluded unless included in shared totals.
                </p>
                <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-[#101815]">
                  {household.members.map((m) => (
                    <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 p-3.5 text-sm">
                      <div>
                        <p className="font-medium text-[#F1F3EF]">{m.name}</p>
                        <p className="text-xs capitalize text-[#7A867F]">
                          {m.relationship} · {m.age_group} · {m.role}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <label className="inline-flex items-center gap-2 text-xs text-[#A5B1AB]">
                          <input
                            type="checkbox"
                            checked={m.share_with_household}
                            onChange={async (e) => {
                              await api.updateMember(household.id, m.id, {
                                share_with_household: e.target.checked,
                              });
                              await onRefresh();
                            }}
                          />
                          Shared totals
                        </label>
                        {m.role !== 'organizer' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await api.deleteMember(household.id, m.id);
                              await onRefresh();
                            }}
                            className="text-xs font-medium text-[#E77F77] hover:underline"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <form onSubmit={handleAddMember} className="space-y-3 rounded-xl border border-white/[0.08] bg-[#101815] p-4">
                <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#F1F3EF]">
                  <UserPlus className="h-3.5 w-3.5 text-[#46C98A]" />
                  Add Family Member
                </h4>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <input
                    className="input-field text-xs"
                    required
                    placeholder="Full name"
                    value={memberName}
                    onChange={(e) => setMemberName(e.target.value)}
                  />
                  <input
                    className="input-field text-xs"
                    placeholder="Relationship (e.g. Father)"
                    value={relationship}
                    onChange={(e) => setRelationship(e.target.value)}
                  />
                  <select
                    className="input-field text-xs"
                    value={ageGroup}
                    onChange={(e) => setAgeGroup(e.target.value as 'adult' | 'child' | 'senior')}
                  >
                    <option value="adult">Adult</option>
                    <option value="senior">Senior Citizen (60+)</option>
                    <option value="child">Child</option>
                  </select>
                </div>
                <div className="flex flex-wrap gap-5 text-xs text-[#A5B1AB]">
                  <label className="inline-flex items-center gap-2">
                    <input type="checkbox" checked={isEarner} onChange={(e) => setIsEarner(e.target.checked)} />
                    Income earner
                  </label>
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={shareWithHousehold}
                      onChange={(e) => setShareWithHousehold(e.target.checked)}
                    />
                    Share entries with household totals
                  </label>
                </div>
                <button type="submit" disabled={busy} className="btn-primary px-4 py-2 text-xs">
                  Add Member
                </button>
              </form>
            </>
          )}

          {view === 'settings' && household && (
            <div className="space-y-5">
              <form onSubmit={handleSaveSettings} className="space-y-4">
                <h3 className="text-sm font-semibold text-[#F1F3EF]">Household &amp; Consent</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Household Name</label>
                    <input className="input-field text-xs" value={houseName} onChange={(e) => setHouseName(e.target.value)} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">State / UT (for schemes)</label>
                    <input className="input-field text-xs" value={houseState} onChange={(e) => setHouseState(e.target.value)} />
                  </div>
                </div>
                <label className="flex items-start gap-2.5 rounded-xl border border-white/[0.08] bg-[#101815] p-3.5 text-xs leading-relaxed text-[#A5B1AB]">
                  <input
                    type="checkbox"
                    checked={consentStorage}
                    onChange={(e) => setConsentStorage(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    I consent to storing household financial entries (SpendWise AI never collects Aadhaar, PAN, PINs, or passwords).
                  </span>
                </label>
                <div className="flex gap-2">
                  <button type="submit" disabled={busy} className="btn-primary px-4 py-2 text-xs">
                    Save Settings
                  </button>
                  <button type="button" onClick={onClose} className="btn-secondary px-4 py-2 text-xs">
                    Close
                  </button>
                </div>
              </form>

              {serviceStatus && (
                <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-[#101815] p-4 text-xs">
                  <p className="font-semibold text-[#F1F3EF]">Connected Services</p>
                  <div className="flex flex-wrap gap-2">
                    <Badge tone={serviceStatus.supabase_configured ? 'emerald' : 'gold'}>
                      Supabase: {serviceStatus.supabase_configured ? 'Connected' : 'Demo Mode'}
                    </Badge>
                    <Badge tone={serviceStatus.gemini_configured ? 'emerald' : 'muted'}>
                      Gemini AI: {serviceStatus.gemini_configured ? 'Active' : 'Fallback'}
                    </Badge>
                    <Badge tone="muted">Market Rates: Not connected</Badge>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-4">
                <button
                  type="button"
                  onClick={() => setConfirmWipe(true)}
                  className="btn-danger inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear All Household Data
                </button>
                <button type="button" onClick={onSignOut} className="btn-secondary px-4 py-2 text-xs">
                  Sign Out / Switch Mode
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmWipe}
        title="Clear All Household Data?"
        message="This permanently deletes all transactions, bills, loans, IOUs, goals, and chat history in this household."
        confirmLabel="Clear Data"
        loading={busy}
        onConfirm={async () => {
          if (!household) return;
          setBusy(true);
          try {
            await api.deleteAllHouseholdData(household.id);
            setConfirmWipe(false);
            await onRefresh();
          } finally {
            setBusy(false);
          }
        }}
        onCancel={() => setConfirmWipe(false)}
      />
    </div>
  );
};
