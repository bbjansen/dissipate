/* eslint-disable jsx-a11y/label-has-associated-control, max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useState, useCallback } from 'react';
import {
  useSchedules,
  useCreateSchedule,
  useUpdateSchedule,
  useDeleteSchedule,
  type ReportSchedule,
  type CreateScheduleData,
} from './hooks/use-reports';

const TEMPLATES = [
  { value: 'executive_summary', label: 'Executive Summary' },
  { value: 'account_risk', label: 'Account Risk' },
  { value: 'alert_summary', label: 'Alert Summary' },
  { value: 'campaign_detail', label: 'Campaign Detail' },
] as const;

const SCHEDULE_PRESETS = [
  { value: '0 9 * * *', label: 'Daily (9:00 AM)' },
  { value: '0 9 * * 1', label: 'Weekly (Monday 9:00 AM)' },
  { value: '0 9 1 * *', label: 'Monthly (1st, 9:00 AM)' },
  { value: 'custom', label: 'Custom cron' },
] as const;

function cronToHuman(cron: string): string {
  const presetMatch = SCHEDULE_PRESETS.find((p) => p.value === cron);
  if (presetMatch) return presetMatch.label;

  const parts = cron.split(' ');
  if (parts.length !== 5) return cron;

  const [min, hour, dom, , dow] = parts;
  const timeStr = `${hour.padStart(2, '0')}:${min.padStart(2, '0')}`;

  if (dom === '1' && dow === '*') return `Monthly (1st, ${timeStr})`;
  if (dom === '*' && dow === '*') return `Daily (${timeStr})`;
  if (dom === '*' && dow !== '*') {
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const dayName = days[Number(dow)] ?? dow;
    return `Weekly (${dayName}, ${timeStr})`;
  }
  return cron;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return '--';
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function templateLabel(value: string): string {
  return TEMPLATES.find((t) => t.value === value)?.label ?? value;
}

interface ScheduleFormState {
  name: string;
  template: string;
  schedulePreset: string;
  customCron: string;
  enabled: boolean;
}

const EMPTY_FORM: ScheduleFormState = {
  name: '',
  template: 'executive_summary',
  schedulePreset: '0 9 * * 1',
  customCron: '',
  enabled: true,
};

export function ReportScheduleManager() {
  const { data: schedules, isLoading } = useSchedules();
  const createSchedule = useCreateSchedule();
  const updateSchedule = useUpdateSchedule();
  const deleteSchedule = useDeleteSchedule();

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ScheduleFormState>(EMPTY_FORM);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const resetForm = useCallback(() => {
    setForm(EMPTY_FORM);
    setEditingId(null);
    setShowForm(false);
  }, []);

  const handleNew = useCallback(() => {
    setForm(EMPTY_FORM);
    setEditingId(null);
    setShowForm(true);
  }, []);

  const handleEdit = useCallback((schedule: ReportSchedule) => {
    const matchedPreset = SCHEDULE_PRESETS.find((p) => p.value === schedule.schedule);
    setForm({
      name: schedule.name,
      template: schedule.template,
      schedulePreset: matchedPreset ? matchedPreset.value : 'custom',
      customCron: matchedPreset ? '' : schedule.schedule,
      enabled: schedule.enabled,
    });
    setEditingId(schedule.id);
    setShowForm(true);
  }, []);

  const handleSubmit = useCallback(() => {
    const cronValue = form.schedulePreset === 'custom' ? form.customCron : form.schedulePreset;
    if (!form.name.trim() || !cronValue.trim()) return;

    const data: CreateScheduleData = {
      name: form.name.trim(),
      template: form.template,
      schedule: cronValue.trim(),
      enabled: form.enabled,
    };

    if (editingId) {
      updateSchedule.mutate({ id: editingId, data }, { onSuccess: resetForm });
    } else {
      createSchedule.mutate(data, { onSuccess: resetForm });
    }
  }, [form, editingId, createSchedule, updateSchedule, resetForm]);

  const handleDelete = useCallback(
    (id: string) => {
      deleteSchedule.mutate(id, {
        onSuccess: () => setConfirmDeleteId(null),
      });
    },
    [deleteSchedule]
  );

  const handleToggleEnabled = useCallback(
    (schedule: ReportSchedule) => {
      updateSchedule.mutate({
        id: schedule.id,
        data: { enabled: !schedule.enabled },
      });
    },
    [updateSchedule]
  );

  return (
    <div className="rounded-xl border border-border/60 bg-surface-card p-5">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-xs font-semibold text-content uppercase tracking-wider">
            Scheduled Reports
          </h2>
          <p className="mt-0.5 text-xs text-content-muted">
            Configure automated report generation on a recurring schedule
          </p>
        </div>
        <button
          onClick={handleNew}
          className="flex items-center gap-1.5 rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-cyan-500"
        >
          <svg
            className="h-3.5 w-3.5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
          New Schedule
        </button>
      </div>

      {/* Schedule Form */}
      {showForm && (
        <div className="mb-5 rounded-lg border border-border/60 bg-gray-800/40 p-4">
          <h3 className="mb-3 text-xs font-semibold text-content uppercase tracking-wider">
            {editingId ? 'Edit Schedule' : 'New Schedule'}
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-content-secondary">Name</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Weekly Executive Summary"
                className="w-full rounded-md border border-border bg-surface-secondarypx-3 py-1.5 text-xs text-content placeholder-content-muted focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-content-secondary">
                Template
              </label>
              <select
                value={form.template}
                onChange={(e) => setForm((f) => ({ ...f, template: e.target.value }))}
                className="w-full rounded-md border border-border bg-surface-secondarypx-3 py-1.5 text-xs text-content focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500"
              >
                {TEMPLATES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-content-secondary">
                Schedule
              </label>
              <select
                value={form.schedulePreset}
                onChange={(e) => setForm((f) => ({ ...f, schedulePreset: e.target.value }))}
                className="w-full rounded-md border border-border bg-surface-secondarypx-3 py-1.5 text-xs text-content focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500"
              >
                {SCHEDULE_PRESETS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            {form.schedulePreset === 'custom' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-content-secondary">
                  Cron Expression
                </label>
                <input
                  type="text"
                  value={form.customCron}
                  onChange={(e) => setForm((f) => ({ ...f, customCron: e.target.value }))}
                  placeholder="0 9 * * 1"
                  className="w-full rounded-md border border-border bg-surface-secondarypx-3 py-1.5 text-xs text-content placeholder-content-muted font-mono focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500"
                />
              </div>
            )}
            <div className="flex items-end">
              <label className="flex items-center gap-2 text-sm text-content cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.enabled}
                  onChange={(e) => setForm((f) => ({ ...f, enabled: e.target.checked }))}
                  className="h-4 w-4 rounded border-gray-600 bg-gray-800 text-cyan-500 focus:ring-cyan-500 focus:ring-offset-0"
                />
                Enabled
              </label>
            </div>
          </div>
          <div className="mt-4 flex items-center gap-2">
            <button
              onClick={handleSubmit}
              disabled={createSchedule.isPending || updateSchedule.isPending}
              className="rounded-lg bg-cyan-600 px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-cyan-500 disabled:opacity-50"
            >
              {createSchedule.isPending || updateSchedule.isPending
                ? 'Saving...'
                : editingId
                  ? 'Update'
                  : 'Create'}
            </button>
            <button
              onClick={resetForm}
              className="rounded-lg border border-border px-4 py-1.5 text-xs font-medium text-content-secondary transition-colors hover:border-gray-600 hover:text-content"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Schedules Table */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-gray-600 border-t-cyan-400" />
        </div>
      ) : !schedules || schedules.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <svg
            className="mb-3 h-10 w-10 text-gray-700"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          <p className="text-xs text-content-muted">No scheduled reports configured</p>
          <p className="mt-1 text-xs text-content-muted">
            Create a schedule to automate report generation
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border/60 text-xs font-medium uppercase tracking-wider text-content-muted">
                <th className="pb-2 pr-4">Name</th>
                <th className="pb-2 pr-4">Template</th>
                <th className="pb-2 pr-4">Schedule</th>
                <th className="pb-2 pr-4">Enabled</th>
                <th className="pb-2 pr-4">Last Run</th>
                <th className="pb-2 pr-4">Next Run</th>
                <th className="pb-2">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800/40">
              {schedules.map((s) => (
                <tr key={s.id} className="group">
                  <td className="py-3 pr-4 text-content font-medium">{s.name}</td>
                  <td className="py-3 pr-4">
                    <span className="inline-flex rounded-full bg-gray-800 px-2 py-0.5 text-xs font-medium text-content">
                      {templateLabel(s.template)}
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-xs text-content-secondary font-mono">
                    {cronToHuman(s.schedule)}
                  </td>
                  <td className="py-3 pr-4">
                    <button
                      onClick={() => handleToggleEnabled(s)}
                      className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                        s.enabled ? 'bg-cyan-600' : 'bg-gray-700'
                      }`}
                      title={s.enabled ? 'Disable' : 'Enable'}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                          s.enabled ? 'translate-x-4' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </td>
                  <td className="py-3 pr-4 text-xs text-content-muted tabular-nums">
                    {formatDateTime(s.last_run_at)}
                  </td>
                  <td className="py-3 pr-4 text-xs text-content-muted tabular-nums">
                    {formatDateTime(s.next_run_at)}
                  </td>
                  <td className="py-3">
                    <div className="flex items-center gap-2 opacity-0 transition-opacity group-hover:opacity-100">
                      <button
                        onClick={() => handleEdit(s)}
                        className="rounded px-2 py-1 text-xs text-content-secondary transition-colors hover:bg-white/[0.04] hover:text-content"
                        title="Edit schedule"
                      >
                        Edit
                      </button>
                      {confirmDeleteId === s.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleDelete(s.id)}
                            disabled={deleteSchedule.isPending}
                            className="rounded px-2 py-1 text-xs text-red-400 transition-colors hover:bg-red-900/30"
                          >
                            Confirm
                          </button>
                          <button
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded px-2 py-1 text-xs text-content-muted transition-colors hover:bg-white/[0.04]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setConfirmDeleteId(s.id)}
                          className="rounded px-2 py-1 text-xs text-content-secondary transition-colors hover:bg-white/[0.04] hover:text-red-400"
                          title="Delete schedule"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
