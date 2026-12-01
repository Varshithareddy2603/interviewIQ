import React, { useState } from 'react';
import { Bell, Lock, RotateCcw, Save, Shield, Trash2, User, Volume2 } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { Button } from '../../components/ui/Button';
import { GlassCard } from '../../components/ui/GlassCard';
import { ModalDialog } from '../../components/ui/ModalDialog';
import { useApp } from '../../context/AppContext';

export function SettingsPage() {
  const {
    candidateProfile,
    settings,
    updateCandidateProfile,
    updateSettings,
    resetAccountPassword,
    clearMyHistory,
    pushToast,
  } = useApp();

  const [name, setName] = useState(candidateProfile.name);
  const [email, setEmail] = useState(candidateProfile.email);
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const handleSaveAccount = (e: React.FormEvent) => {
    e.preventDefault();
    updateCandidateProfile({ name, email });
  };

  const handlePasswordUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPw.length < 6) {
      pushToast('Password too short', 'Minimum 6 characters required.', 'warning');
      return;
    }
    const res = resetAccountPassword(candidateProfile.email, newPw);
    if (!res.ok) {
      pushToast('Password update skipped', res.error || 'No local credential record found for this account.', 'warning');
      return;
    }
    setCurrentPw('');
    setNewPw('');
    pushToast('Password updated', 'Your saved login password has been updated.', 'success');
  };

  return (
    <DashboardLayout
      title="Account, Voice & Privacy Settings"
      subtitle="Configure AI interviewer voice playback, captions, retention, and account details."
    >
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-6">
          <GlassCard className="p-6">
            <div className="mb-4 flex items-center gap-2">
              <User className="h-4 w-4 text-[#22D3EE]" />
              <h2 className="text-base font-semibold">Candidate Account</h2>
            </div>
            <form onSubmit={handleSaveAccount} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs text-[#94A3B8]">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#080D1A]/80 px-3.5 py-2.5 text-sm text-[#F8FAFC] outline-none focus:border-[#8B5CF6]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#94A3B8]">Email Address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#080D1A]/80 px-3.5 py-2.5 text-sm text-[#F8FAFC] outline-none focus:border-[#8B5CF6]"
                />
              </div>
              <Button type="submit" size="sm">
                <Save className="h-4 w-4" />
                Save Account
              </Button>
            </form>
          </GlassCard>

          <GlassCard className="p-6">
            <div className="mb-4 flex items-center gap-2">
              <Lock className="h-4 w-4 text-[#C4B5FD]" />
              <h2 className="text-base font-semibold">Password Management</h2>
            </div>
            <form onSubmit={handlePasswordUpdate} className="space-y-3">
              <input
                type="password"
                value={currentPw}
                onChange={(e) => setCurrentPw(e.target.value)}
                placeholder="Current password"
                className="w-full rounded-xl border border-white/15 bg-[#080D1A]/80 px-3.5 py-2.5 text-sm text-[#F8FAFC] outline-none"
              />
              <input
                type="password"
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                placeholder="New password (min 6 characters)"
                className="w-full rounded-xl border border-white/15 bg-[#080D1A]/80 px-3.5 py-2.5 text-sm text-[#F8FAFC] outline-none"
              />
              <Button type="submit" size="sm" variant="secondary">
                Update Password
              </Button>
            </form>
          </GlassCard>
        </div>

        <div className="space-y-6 lg:col-span-6">
          <GlassCard className="space-y-4 p-6">
            <div className="flex items-center gap-2">
              <Volume2 className="h-4 w-4 text-[#22D3EE]" />
              <h2 className="text-base font-semibold">AI Interviewer Voice &amp; Captions</h2>
            </div>

            <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#080D1A]/75 p-3.5">
              <div>
                <p className="text-xs font-semibold text-[#F8FAFC]">Auto-Speak AI Questions Aloud</p>
                <p className="text-[11px] text-[#94A3B8]">
                  Aria reads introductions, questions, and follow-ups aloud automatically.
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.voiceAutoPlay}
                onChange={(e) => updateSettings({ voiceAutoPlay: e.target.checked })}
                className="h-4 w-4 accent-[#8B5CF6]"
              />
            </label>

            <div className="flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#080D1A]/75 p-3.5">
              <div>
                <p className="text-xs font-semibold text-[#F8FAFC]">Voice Playback Speed</p>
                <p className="text-[11px] text-[#94A3B8]">Adjust how fast the AI interviewer speaks.</p>
              </div>
              <select
                value={settings.voiceRate}
                onChange={(e) => updateSettings({ voiceRate: Number(e.target.value) })}
                className="rounded-lg border border-white/15 bg-[#10182B] px-3 py-1.5 text-xs text-[#F8FAFC]"
              >
                <option value={0.9}>0.9x (Measured)</option>
                <option value={1}>1.0x (Natural)</option>
                <option value={1.15}>1.15x (Brisk)</option>
              </select>
            </div>

            <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#080D1A]/75 p-3.5">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-[#C4B5FD]" />
                <div>
                  <p className="text-xs font-semibold text-[#F8FAFC]">Practice Reminders</p>
                  <p className="text-[11px] text-[#94A3B8]">Notify when a new report is ready.</p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.interviewReminders}
                onChange={(e) => updateSettings({ interviewReminders: e.target.checked })}
                className="h-4 w-4 accent-[#8B5CF6]"
              />
            </label>
          </GlassCard>

          <GlassCard className="space-y-4 p-6">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-[#22C55E]" />
              <h2 className="text-base font-semibold">Privacy &amp; History</h2>
            </div>

            <div className="flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#080D1A]/75 p-3.5">
              <div>
                <p className="text-xs font-semibold text-[#F8FAFC]">Data Retention Window</p>
                <p className="text-[11px] text-[#94A3B8]">How long transcripts &amp; reports stay saved.</p>
              </div>
              <select
                value={settings.dataRetentionDays}
                onChange={(e) =>
                  updateSettings({
                    dataRetentionDays: Number(e.target.value) as 30 | 90 | 180 | 365,
                  })
                }
                className="rounded-lg border border-white/15 bg-[#10182B] px-3 py-1.5 text-xs text-[#F8FAFC]"
              >
                <option value={30}>30 days</option>
                <option value={90}>90 days</option>
                <option value={180}>180 days</option>
                <option value={365}>365 days</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
              <Button size="sm" variant="secondary" onClick={clearMyHistory}>
                <RotateCcw className="h-3.5 w-3.5" />
                Clear My Interview History
              </Button>
              <Button size="sm" variant="danger" onClick={() => setDeleteDialogOpen(true)}>
                <Trash2 className="h-3.5 w-3.5" />
                Request Data Deletion
              </Button>
            </div>
          </GlassCard>
        </div>
      </div>

      <ModalDialog
        open={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        title="Confirm Data Deletion Request"
        subtitle="Permanently erase your mock interview transcripts, resume, and reports."
      >
        <p className="text-sm text-[#94A3B8]">
          Submitting this clears your saved mock interview history and schedules profile erasure.
        </p>
        <div className="mt-5 flex justify-end gap-2.5">
          <Button variant="secondary" onClick={() => setDeleteDialogOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              clearMyHistory();
              setDeleteDialogOpen(false);
            }}
          >
            Confirm &amp; Clear Data
          </Button>
        </div>
      </ModalDialog>
    </DashboardLayout>
  );
}
