import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch } from '../lib/api';

// ── Types ──────────────────────────────────────────────────────────────────────

type PlanTab = 'monthly' | 'tracker' | 'advisor';

interface Journey {
  id: number;
  name: string;
  journey_type: 'long' | 'short';
}

interface PlanComponent {
  id: number;
  journey_id: number;
  contributor_id: number;
  contributor_name: string;
  instrument_name: string;
  instrument_type: string;
  monthly_sip: number;
  current_amount: number;
}

interface PlanJourney {
  id: number;
  name: string;
  journey_type: 'long' | 'short';
  target_amount: number;
  target_date: string | null;
  current_total: number;
  total_monthly_sip: number;
  components: PlanComponent[];
}

interface PlanData {
  journeys: PlanJourney[];
  total_income: number;
  total_emi: number;
  total_wish_savings: number;
  total_monthly_sip: number;
  monthly_surplus: number;
}

interface EditSipForm {
  componentId: number;
  instrumentName: string;
  monthly_sip: number;
}

interface AddInvForm {
  journey_id: number;
  component_id: number | null;
  monthly_sip: number;
}

interface ExistingComp {
  id: number;
  instrument_name: string;
  instrument_type: string;
  contributor_id: number;
  monthly_sip: number;
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function formatINR(v: number) {
  return '₹' + v.toLocaleString('en-IN');
}

// ── Shared UI ──────────────────────────────────────────────────────────────────

function inputCls(extra = '') {
  return `border border-[#c3c6cf] rounded-lg px-3 py-2 text-sm text-[#191c1e] focus:outline-none focus:border-[#1B3A5C] ${extra}`;
}

function ModalWrap({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-sm flex flex-col gap-5 p-6">
        <div className="flex justify-between items-center">
          <h2 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-lg font-semibold text-[#191c1e]">{title}</h2>
          <button onClick={onClose} className="text-[#73777f] hover:text-[#191c1e]">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function ModalActions({ onSave, onClose, isPending, saveLabel, disabled }: {
  onSave: () => void; onClose: () => void; isPending: boolean; saveLabel?: string; disabled?: boolean;
}) {
  return (
    <div className="flex gap-3">
      <button onClick={onSave} disabled={isPending || disabled} style={{ fontFamily: "'Inter', sans-serif" }}
        className="flex-1 bg-[#1B3A5C] text-white py-3 rounded-lg text-sm font-medium hover:bg-[#002444] transition-colors disabled:opacity-50">
        {isPending ? 'Saving…' : saveLabel ?? 'Save'}
      </button>
      <button onClick={onClose} disabled={isPending} style={{ fontFamily: "'Inter', sans-serif" }}
        className="flex-1 border border-[#c3c6cf] text-[#43474e] py-3 rounded-lg text-sm font-medium hover:bg-[#f2f4f6] transition-colors disabled:opacity-50">
        Cancel
      </button>
    </div>
  );
}

// ── Edit SIP Modal ─────────────────────────────────────────────────────────────

function EditSipModal({ form, onChange, isPending, isError, onSave, onClose }: {
  form: EditSipForm;
  onChange: (sip: number) => void;
  isPending: boolean;
  isError: boolean;
  onSave: () => void;
  onClose: () => void;
}) {
  return (
    <ModalWrap title="Edit Monthly SIP" onClose={onClose}>
      <div className="flex flex-col gap-3">
        <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">{form.instrumentName}</p>
        <div className="flex flex-col gap-1">
          <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">Monthly SIP Amount (₹)</label>
          <input
            type="number" min={0}
            value={form.monthly_sip}
            onChange={e => onChange(Number(e.target.value))}
            style={{ fontFamily: "'Inter', sans-serif" }}
            className={inputCls('w-full')}
          />
        </div>
        <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs text-[#73777f]">Set to 0 to remove this component from the Plan view.</p>
      </div>
      {isError && <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#ba1a1a]">Failed to save.</p>}
      <ModalActions onSave={onSave} onClose={onClose} isPending={isPending} />
    </ModalWrap>
  );
}

// ── Add Investment Modal ───────────────────────────────────────────────────────

function AddInvestmentModal({ form, setForm, journeys, existingComps, compsLoading, isPending, isError, onSave, onClose }: {
  form: AddInvForm;
  setForm: React.Dispatch<React.SetStateAction<AddInvForm>>;
  journeys: Journey[];
  existingComps: ExistingComp[];
  compsLoading: boolean;
  isPending: boolean;
  isError: boolean;
  onSave: () => void;
  onClose: () => void;
}) {
  const handleJourneyChange = (jid: number) => {
    setForm({ journey_id: jid, component_id: null, monthly_sip: 0 });
  };

  const handleCompSelect = (val: number) => {
    const comp = existingComps.find(c => c.id === val);
    setForm(p => ({ ...p, component_id: val || null, monthly_sip: comp?.monthly_sip ?? 0 }));
  };

  const selectedComp = existingComps.find(c => c.id === form.component_id);
  const valid = form.journey_id > 0 && form.component_id !== null && form.monthly_sip > 0;

  return (
    <ModalWrap title="Add SIP" onClose={onClose}>
      <div className="flex flex-col gap-3">
        {/* Journey */}
        <div className="flex flex-col gap-1">
          <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">Journey *</label>
          <select value={form.journey_id} onChange={e => handleJourneyChange(Number(e.target.value))}
            style={{ fontFamily: "'Inter', sans-serif" }} className={inputCls()}>
            <option value={0}>Select journey…</option>
            {journeys.map(j => <option key={j.id} value={j.id}>{j.name}</option>)}
          </select>
        </div>

        {/* Component */}
        {form.journey_id > 0 && (
          <div className="flex flex-col gap-1">
            <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">Component *</label>
            <select
              value={form.component_id ?? 0}
              onChange={e => handleCompSelect(Number(e.target.value))}
              disabled={compsLoading}
              style={{ fontFamily: "'Inter', sans-serif" }}
              className={inputCls()}
            >
              <option value={0}>Select component…</option>
              {existingComps.map(c => (
                <option key={c.id} value={c.id}>
                  {c.instrument_name}{c.monthly_sip > 0 ? ` · ₹${c.monthly_sip.toLocaleString('en-IN')}/mo` : ''}
                </option>
              ))}
            </select>
            {existingComps.length === 0 && !compsLoading && (
              <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs text-[#73777f]">
                No components in this journey. Add them on the Investments page first.
              </p>
            )}
          </div>
        )}

        {/* SIP amount — shown once a component is selected */}
        {selectedComp && (
          <>
            <div className="flex flex-col gap-1">
              <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">Monthly SIP (₹) *</label>
              <input type="number" min={1}
                value={form.monthly_sip}
                onChange={e => setForm(p => ({ ...p, monthly_sip: Number(e.target.value) }))}
                style={{ fontFamily: "'Inter', sans-serif" }}
                className={inputCls()} />
            </div>
            <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs text-[#73777f]">
              Set to 0 to remove this component from the Plan view.
            </p>
          </>
        )}
      </div>
      {isError && <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#ba1a1a]">Failed to save.</p>}
      <ModalActions onSave={onSave} onClose={onClose} isPending={isPending} saveLabel="Save SIP" disabled={!valid} />
    </ModalWrap>
  );
}

// ── Reset Cycle Confirmation ───────────────────────────────────────────────────

function ResetCycleModal({ journeyName, isPending, isError, onConfirm, onClose }: {
  journeyName: string;
  isPending: boolean;
  isError: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <ModalWrap title="Start New Cycle" onClose={onClose}>
      <div className="flex flex-col gap-3">
        <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">
          This will reset all component balances in <strong>{journeyName}</strong> to ₹0 and set a new 3-month target date.
        </p>
        <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs text-[#73777f]">
          Apply your accumulated savings to the loan manually in the Liabilities page before proceeding.
        </p>
      </div>
      {isError && <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#ba1a1a]">Failed to reset cycle.</p>}
      <ModalActions onSave={onConfirm} onClose={onClose} isPending={isPending} saveLabel="Start New Cycle" />
    </ModalWrap>
  );
}

// ── Monthly Investments Tab ────────────────────────────────────────────────────

function MonthlyInvestmentsTab({ userId, isAdmin }: { userId: number; isAdmin: boolean }) {
  const qc = useQueryClient();

  const { data, isLoading, isError } = useQuery<PlanData>({
    queryKey: ['plan'],
    queryFn: () => apiFetch<PlanData>('/plan'),
  });

  const { data: allJourneys = [] } = useQuery<Journey[]>({
    queryKey: ['journeys'],
    queryFn: () => apiFetch<Journey[]>('/journeys'),
  });

  // Edit SIP
  const [editSipForm, setEditSipForm] = useState<EditSipForm | null>(null);
  const updateSip = useMutation({
    mutationFn: ({ id, monthly_sip }: { id: number; monthly_sip: number }) =>
      apiFetch(`/components/${id}`, { method: 'PATCH', body: JSON.stringify({ monthly_sip }) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['plan'] });
      qc.invalidateQueries({ queryKey: ['dashboard-v2'] });
      setEditSipForm(null);
    },
  });

  // Add SIP
  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState<AddInvForm>({ journey_id: 0, component_id: null, monthly_sip: 0 });

  const sipPatch = useMutation({
    mutationFn: ({ id, monthly_sip }: { id: number; monthly_sip: number }) =>
      apiFetch(`/components/${id}`, { method: 'PATCH', body: JSON.stringify({ monthly_sip }) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['plan'] });
      qc.invalidateQueries({ queryKey: ['inv-journeys'] });
      qc.invalidateQueries({ queryKey: ['dashboard-v2'] });
      setAddOpen(false);
    },
  });

  const { data: journeyComps = [], isFetching: compsLoading } = useQuery<ExistingComp[]>({
    queryKey: ['journey-comps', addForm.journey_id],
    queryFn: () => apiFetch<ExistingComp[]>(`/components?journey_id=${addForm.journey_id}`),
    enabled: addOpen && addForm.journey_id > 0,
  });
  const visibleComps = isAdmin ? journeyComps : journeyComps.filter(c => c.contributor_id === userId);

  // Reset cycle
  const [resetJourney, setResetJourney] = useState<PlanJourney | null>(null);
  const resetCycle = useMutation({
    mutationFn: (journeyId: number) =>
      apiFetch(`/plan/journeys/${journeyId}/reset-cycle`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['plan'] });
      qc.invalidateQueries({ queryKey: ['inv-journeys'] });
      qc.invalidateQueries({ queryKey: ['dashboard-v2'] });
      setResetJourney(null);
    },
  });

  // Accordion state — all collapsed by default
  const [expandedJourneys, setExpandedJourneys] = useState<Set<number>>(new Set());
  const toggleJourney = (id: number) => setExpandedJourneys(prev => {
    const next = new Set(prev);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });

  const openAdd = () => {
    setAddForm({ journey_id: 0, component_id: null, monthly_sip: 0 });
    setAddOpen(true);
  };

  const saveAdd = () => {
    if (addForm.component_id !== null) {
      sipPatch.mutate({ id: addForm.component_id, monthly_sip: addForm.monthly_sip });
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <span className="material-symbols-outlined text-[#1B3A5C] animate-spin text-4xl">progress_activity</span>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="text-center py-20">
        <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-[#ba1a1a] text-sm">Failed to load plan data.</p>
      </div>
    );
  }

  const { journeys, total_income, total_emi, total_wish_savings, total_monthly_sip, monthly_surplus } = data;

  const afterWishes = total_income - total_wish_savings;
  const afterInvestments = afterWishes - total_monthly_sip;

  return (
    <div className="flex flex-col gap-4">

      {/* Ledger card */}
      <div className="bg-white rounded-xl shadow-[0_4px_12px_rgba(27,58,92,0.08)] border border-[#e0e3e5] overflow-hidden">
        {/* Card header */}
        <div className="flex justify-between items-center px-6 py-4 border-b border-[#e0e3e5]">
          <div>
            <h3 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-base font-semibold text-[#191c1e]">Monthly Snapshot</h3>
            <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs text-[#73777f]">Where your income goes</p>
          </div>
          <button
            onClick={openAdd}
            style={{ fontFamily: "'Inter', sans-serif" }}
            className="flex items-center gap-1.5 bg-[#1B3A5C] text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-[#002444] transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">add</span>
            Add SIP
          </button>
        </div>

        {/* Ledger rows */}
        <div className="px-6 py-1">
          {/* Total Income */}
          <div className="flex justify-between items-center py-3 border-b border-[#e0e3e5]">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[16px] text-[#16a34a]">trending_up</span>
              <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm font-semibold text-[#191c1e]">Total Income</span>
            </div>
            <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-base font-bold text-[#16a34a]">
              {formatINR(total_income)}<span style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-normal text-[#73777f]">/mo</span>
            </span>
          </div>

          {/* Wish Savings */}
          <div className="flex justify-between items-center pt-3 pb-1">
            <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#505f76] pl-6">− Wish Savings</span>
            <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#ba1a1a]">
              −{formatINR(total_wish_savings)}<span className="text-xs text-[#73777f]">/mo</span>
            </span>
          </div>
          <div className="flex justify-between items-center pb-3 border-b border-[#e0e3e5]">
            <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs text-[#73777f] pl-6">After wishes</span>
            <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold text-[#43474e]">
              {formatINR(afterWishes)}/mo
            </span>
          </div>

          {/* Monthly Investments */}
          <div className="flex justify-between items-center pt-3 pb-1">
            <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#505f76] pl-6">− Monthly Investments</span>
            <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#ba1a1a]">
              −{formatINR(total_monthly_sip)}<span className="text-xs text-[#73777f]">/mo</span>
            </span>
          </div>
          <div className="flex justify-between items-center pb-3 border-b border-[#e0e3e5]">
            <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs text-[#73777f] pl-6">After investments</span>
            <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold text-[#43474e]">
              {formatINR(afterInvestments)}/mo
            </span>
          </div>

          {/* Loan EMIs */}
          <div className="flex justify-between items-center py-3 border-b border-[#e0e3e5]">
            <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#505f76] pl-6">− Loan EMIs</span>
            <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#ba1a1a]">
              −{formatINR(total_emi)}<span className="text-xs text-[#73777f]">/mo</span>
            </span>
          </div>

          {/* Monthly Surplus */}
          <div className="flex justify-between items-center py-4">
            <div className="flex items-center gap-2">
              <span className={`material-symbols-outlined text-[16px] ${monthly_surplus < 0 ? 'text-[#ba1a1a]' : 'text-[#16a34a]'}`}>
                {monthly_surplus < 0 ? 'trending_down' : 'savings'}
              </span>
              <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-base font-bold text-[#191c1e]">Monthly Surplus</span>
            </div>
            <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className={`text-lg font-bold ${monthly_surplus < 0 ? 'text-[#ba1a1a]' : 'text-[#16a34a]'}`}>
              {monthly_surplus < 0 ? '−' : ''}{formatINR(Math.abs(monthly_surplus))}<span style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm font-normal text-[#73777f]">/mo</span>
            </span>
          </div>
        </div>
      </div>

      {/* Journey accordions */}
      {journeys.length === 0 ? (
        <div className="bg-white rounded-xl shadow-[0_4px_12px_rgba(27,58,92,0.08)] border border-[#e0e3e5] p-8 text-center">
          <span className="material-symbols-outlined text-[#c3c6cf] text-5xl mb-3 block">savings</span>
          <p style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-base font-semibold text-[#191c1e] mb-1">No SIPs planned yet</p>
          <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#73777f] mb-4">
            Set a monthly SIP on a component in the Investments page to get started.
          </p>
        </div>
      ) : (
        journeys.map(journey => {
          const pct = journey.target_amount > 0
            ? Math.min((journey.current_total / journey.target_amount) * 100, 100)
            : 0;
          const atTarget = journey.target_amount > 0 && journey.current_total >= journey.target_amount;
          const isExpanded = expandedJourneys.has(journey.id);

          return (
            <div key={journey.id} className="bg-white rounded-xl shadow-[0_4px_12px_rgba(27,58,92,0.08)] border border-[#e0e3e5] overflow-hidden">
              {/* Accordion header — click to expand/collapse */}
              <button
                onClick={() => toggleJourney(journey.id)}
                className="w-full px-6 py-4 flex items-center gap-3 text-left hover:bg-[#f7f9fb] transition-colors"
              >
                <div className="bg-[#1B3A5C]/8 p-2 rounded-lg text-[#1B3A5C] shrink-0">
                  <span className="material-symbols-outlined text-[18px]">
                    {journey.journey_type === 'long' ? 'landscape' : 'star'}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-base font-semibold text-[#191c1e]">
                      {journey.name}
                    </h3>
                    <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-medium text-[#505f76] bg-[#f2f4f6] px-2 py-0.5 rounded border border-[#c3c6cf]/50">
                      {journey.journey_type === 'long' ? 'Long-term' : 'Short-term'}
                    </span>
                    {atTarget && journey.journey_type === 'short' && (
                      <button
                        onClick={e => { e.stopPropagation(); setResetJourney(journey); }}
                        style={{ fontFamily: "'Inter', sans-serif" }}
                        className="text-xs font-semibold text-white bg-[#16a34a] px-2 py-0.5 rounded hover:bg-[#15803d] transition-colors flex items-center gap-1"
                      >
                        <span className="material-symbols-outlined text-[12px]">refresh</span>
                        Start New Cycle
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-3 mt-1.5">
                    <div className="flex-1 bg-[#e6e8ea] h-1.5 rounded-full overflow-hidden">
                      <div className="bg-[#1B3A5C] h-full rounded-full transition-all" style={{ width: `${pct}%` }} />
                    </div>
                    <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs text-[#73777f] whitespace-nowrap">
                      {pct.toFixed(0)}%
                    </span>
                  </div>
                </div>
                <div className="text-right shrink-0 mr-1">
                  <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm font-semibold text-[#1B3A5C]">
                    {formatINR(journey.total_monthly_sip)}/mo
                  </p>
                  <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs text-[#73777f]">total SIP</p>
                </div>
                <span
                  className="material-symbols-outlined text-[#73777f] text-[20px] shrink-0 transition-transform duration-200"
                  style={{ transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)' }}
                >
                  expand_more
                </span>
              </button>

              {/* Component rows — shown when expanded */}
              {isExpanded && (
                <div className="border-t border-[#e0e3e5]">
                  {journey.components.map((comp, idx) => (
                    <div
                      key={comp.id}
                      className={`flex items-center gap-4 px-6 py-3 ${idx < journey.components.length - 1 ? 'border-b border-[#f2f4f6]' : ''}`}
                    >
                      <div className="flex-1 min-w-0">
                        <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm font-medium text-[#191c1e] truncate">
                          {comp.instrument_name}
                        </p>
                        <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs text-[#73777f]">
                          {comp.instrument_type}
                          {isAdmin && ` · ${comp.contributor_name}`}
                        </p>
                      </div>
                      <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm font-semibold text-[#191c1e] whitespace-nowrap">
                        {formatINR(comp.monthly_sip)}/mo
                      </span>
                      {(isAdmin || comp.contributor_id === userId) && (
                        <button
                          onClick={() => setEditSipForm({ componentId: comp.id, instrumentName: comp.instrument_name, monthly_sip: comp.monthly_sip })}
                          style={{ fontFamily: "'Inter', sans-serif" }}
                          className="text-xs text-[#1B3A5C] underline underline-offset-2 hover:text-[#002444] whitespace-nowrap"
                        >
                          edit SIP
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })
      )}

      {/* Modals */}
      {editSipForm && (
        <EditSipModal
          form={editSipForm}
          onChange={sip => setEditSipForm(p => p ? { ...p, monthly_sip: sip } : p)}
          isPending={updateSip.isPending}
          isError={updateSip.isError}
          onSave={() => updateSip.mutate({ id: editSipForm.componentId, monthly_sip: editSipForm.monthly_sip })}
          onClose={() => { setEditSipForm(null); updateSip.reset(); }}
        />
      )}
      {addOpen && (
        <AddInvestmentModal
          form={addForm}
          setForm={setAddForm}
          journeys={allJourneys}
          existingComps={visibleComps}
          compsLoading={compsLoading}
          isPending={sipPatch.isPending}
          isError={sipPatch.isError}
          onSave={saveAdd}
          onClose={() => { setAddOpen(false); sipPatch.reset(); }}
        />
      )}
      {resetJourney && (
        <ResetCycleModal
          journeyName={resetJourney.name}
          isPending={resetCycle.isPending}
          isError={resetCycle.isError}
          onConfirm={() => resetCycle.mutate(resetJourney.id)}
          onClose={() => { setResetJourney(null); resetCycle.reset(); }}
        />
      )}
    </div>
  );
}

// ── Monthly Tracker Types ──────────────────────────────────────────────────────

interface TrackerComponent {
  id: number;
  instrument_name: string;
  instrument_type: string;
  monthly_sip: number;
  contributor_id: number;
  contributor_name: string;
  journey_id: number;
  journey_name: string;
  done: boolean;
  invested_at: string | null;
}

interface TrackerContributor {
  contributor_id: number;
  contributor_name: string;
  components: TrackerComponent[];
}

interface TrackerJourney {
  journey_id: number;
  journey_name: string;
  contributors: TrackerContributor[];
}

interface TrackerSummary {
  month: string;
  journeys: TrackerJourney[];
}

interface TelegramLogEntry {
  id: number;
  received_at: string;
  raw_text: string;
  status: 'processed' | 'failed';
  reason: string | null;
  component_id: number | null;
  month: string | null;
  action: 'mark' | 'undo' | null;
  dismissed: 0 | 1;
  instrument_name: string | null;
  instrument_type: string | null;
  contributor_name: string | null;
}

// ── Month helpers ──────────────────────────────────────────────────────────────

function toYYYYMM(date: Date): string {
  // Use local date components, not toISOString() (UTC) — in timezones ahead of
  // UTC (e.g. IST, UTC+5:30), local midnight on the 1st of a month serializes to
  // 18:30 the previous day in UTC, which silently rolls the month back by one.
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function monthLabel(yyyyMM: string): string {
  const [year, month] = yyyyMM.split('-');
  const d = new Date(parseInt(year), parseInt(month) - 1, 1);
  return d.toLocaleString('en-IN', { month: 'long', year: 'numeric' });
}

function prevMonth(yyyyMM: string): string {
  const [year, month] = yyyyMM.split('-').map(Number);
  const d = new Date(year, month - 2, 1);
  return toYYYYMM(d);
}

function nextMonth(yyyyMM: string): string {
  const [year, month] = yyyyMM.split('-').map(Number);
  const d = new Date(year, month, 1);
  return toYYYYMM(d);
}

// ── Monthly Tracker Tab ────────────────────────────────────────────────────────

const MIN_TRACKER_MONTH = '2026-05'; // Tracker started — don't navigate before this month

function MonthlyTrackerTab({ isAdmin }: { isAdmin: boolean }) {
  const qc = useQueryClient();
  const currentM = toYYYYMM(new Date());
  const [selectedMonth, setSelectedMonth] = useState(currentM);
  const [expandedContributors, setExpandedContributors] = useState<Set<string>>(new Set());
  const [logOpen, setLogOpen] = useState(false);

  const { data, isLoading, isError } = useQuery<TrackerSummary>({
    queryKey: ['tracker-summary', selectedMonth],
    queryFn: () => apiFetch<TrackerSummary>(`/tracker/summary?month=${selectedMonth}`),
  });

  const { data: telegramLogRaw = [] } = useQuery<TelegramLogEntry[]>({
    queryKey: ['telegram-log'],
    queryFn: () => apiFetch<TelegramLogEntry[]>('/tracker/telegram-log'),
    refetchInterval: 30_000, // poll every 30s to catch new bot messages
  });
  // Server returns dismissed entries for up to 30 days; filter them out for display
  const telegramLog = telegramLogRaw.filter(e => e.dismissed === 0);

  const markMutation = useMutation({
    mutationFn: ({ component_id, month, undo }: { component_id: number; month: string; undo: boolean }) =>
      apiFetch('/tracker/mark', {
        method: undo ? 'DELETE' : 'POST',
        body: JSON.stringify({ component_id, month }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tracker-summary', selectedMonth] });
    },
  });

  const dismissMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/tracker/telegram-log/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['telegram-log'] }),
  });

  const toggleContributor = (key: string) => {
    setExpandedContributors(prev => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  };

  const isCurrentMonth = selectedMonth === currentM;
  const isMinMonth = selectedMonth === MIN_TRACKER_MONTH;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <span className="material-symbols-outlined text-[#1B3A5C] animate-spin text-4xl">progress_activity</span>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="text-center py-20">
        <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-[#ba1a1a] text-sm">Failed to load tracker data.</p>
      </div>
    );
  }

  const { journeys } = data;
  const allComponents = journeys.flatMap(j => j.contributors.flatMap(c => c.components));
  const doneCount = allComponents.filter(c => c.done).length;
  const totalCount = allComponents.length;

  return (
    <div className="flex flex-col gap-4">

      {/* Month selector */}
      <div className="bg-white rounded-xl shadow-[0_4px_12px_rgba(27,58,92,0.08)] border border-[#e0e3e5] px-4 py-3 flex items-center justify-between">
        <button
          onClick={() => setSelectedMonth(prevMonth(selectedMonth))}
          disabled={isMinMonth}
          className="p-2 rounded-lg hover:bg-[#f2f4f6] text-[#43474e] transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
        >
          <span className="material-symbols-outlined text-[20px]">chevron_left</span>
        </button>

        <div className="text-center">
          <p style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-base font-semibold text-[#191c1e]">
            {monthLabel(selectedMonth)}
          </p>
          <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs text-[#73777f]">
            {totalCount === 0 ? 'No SIP investments set' : `${doneCount} of ${totalCount} done`}
          </p>
        </div>

        <button
          onClick={() => setSelectedMonth(nextMonth(selectedMonth))}
          disabled={isCurrentMonth}
          className="p-2 rounded-lg hover:bg-[#f2f4f6] text-[#43474e] transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
        >
          <span className="material-symbols-outlined text-[20px]">chevron_right</span>
        </button>
      </div>

      {/* Progress bar */}
      {totalCount > 0 && (
        <div className="bg-white rounded-xl shadow-[0_4px_12px_rgba(27,58,92,0.08)] border border-[#e0e3e5] px-5 py-3">
          <div className="flex justify-between items-center mb-2">
            <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs text-[#73777f]">Monthly Progress</span>
            <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold text-[#43474e]">
              {Math.round((doneCount / totalCount) * 100)}%
            </span>
          </div>
          <div className="bg-[#e6e8ea] h-2 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${(doneCount / totalCount) * 100}%`,
                backgroundColor: doneCount === totalCount ? '#16a34a' : '#1B3A5C',
              }}
            />
          </div>
        </div>
      )}

      {/* Journey cards */}
      {journeys.length === 0 ? (
        <div className="bg-white rounded-xl shadow-[0_4px_12px_rgba(27,58,92,0.08)] border border-[#e0e3e5] p-8 text-center">
          <span className="material-symbols-outlined text-[#c3c6cf] text-5xl mb-3 block">check_circle</span>
          <p style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-base font-semibold text-[#191c1e] mb-1">No SIPs to track</p>
          <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#73777f]">
            Set monthly SIP amounts on the Monthly Investments tab first.
          </p>
        </div>
      ) : (
        journeys.map(journey => (
          <div key={journey.journey_id} className="bg-white rounded-xl shadow-[0_4px_12px_rgba(27,58,92,0.08)] border border-[#e0e3e5] overflow-hidden">
            {/* Journey header */}
            <div className="px-5 py-3.5 border-b border-[#e0e3e5] flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-[#1B3A5C]">savings</span>
              <h3 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-sm font-semibold text-[#191c1e]">
                {journey.journey_name}
              </h3>
              {/* Mini done count */}
              {(() => {
                const jComps = journey.contributors.flatMap(c => c.components);
                const jDone = jComps.filter(c => c.done).length;
                return (
                  <span style={{ fontFamily: "'Inter', sans-serif" }}
                    className={`ml-auto text-xs font-medium px-2 py-0.5 rounded-full ${
                      jDone === jComps.length ? 'bg-[#dcfce7] text-[#16a34a]' : 'bg-[#f2f4f6] text-[#73777f]'
                    }`}>
                    {jDone}/{jComps.length}
                  </span>
                );
              })()}
            </div>

            {/* Contributor accordions */}
            {journey.contributors.map(contrib => {
              const key = `${journey.journey_id}-${contrib.contributor_id}`;
              const isExpanded = !expandedContributors.has(key); // expanded by default
              const contribDone = contrib.components.filter(c => c.done).length;

              return (
                <div key={contrib.contributor_id} className="border-b border-[#f2f4f6] last:border-0">
                  {/* Contributor row — clickable to collapse */}
                  <button
                    onClick={() => toggleContributor(key)}
                    className="w-full flex items-center gap-3 px-5 py-2.5 hover:bg-[#f7f9fb] transition-colors text-left"
                  >
                    <div className="w-6 h-6 rounded-full bg-[#1B3A5C]/10 flex items-center justify-center shrink-0">
                      <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-[10px] font-bold text-[#1B3A5C]">
                        {contrib.contributor_name.charAt(0).toUpperCase()}
                      </span>
                    </div>
                    <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm font-medium text-[#43474e] flex-1">
                      {contrib.contributor_name}
                    </span>
                    <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs text-[#73777f]">
                      {contribDone}/{contrib.components.length}
                    </span>
                    <span
                      className="material-symbols-outlined text-[#73777f] text-[18px] transition-transform duration-200"
                      style={{ transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)' }}
                    >
                      expand_more
                    </span>
                  </button>

                  {/* Component checkboxes */}
                  {isExpanded && (
                    <div className="bg-[#fafbfc]">
                      {contrib.components.map((comp, idx) => (
                        <div
                          key={comp.id}
                          className={`flex items-center gap-3 px-5 py-3 ${
                            idx < contrib.components.length - 1 ? 'border-b border-[#f2f4f6]' : ''
                          }`}
                        >
                          {/* Checkbox */}
                          <button
                            onClick={() => markMutation.mutate({ component_id: comp.id, month: selectedMonth, undo: comp.done })}
                            disabled={markMutation.isPending}
                            className="shrink-0"
                          >
                            <span
                              className={`material-symbols-outlined text-[22px] transition-colors ${
                                comp.done ? 'text-[#16a34a]' : 'text-[#c3c6cf] hover:text-[#1B3A5C]'
                              }`}
                            >
                              {comp.done ? 'check_circle' : 'radio_button_unchecked'}
                            </span>
                          </button>

                          {/* Info */}
                          <div className="flex-1 min-w-0">
                            <p style={{ fontFamily: "'Inter', sans-serif" }}
                              className={`text-sm font-medium truncate ${comp.done ? 'text-[#73777f] line-through' : 'text-[#191c1e]'}`}>
                              {comp.instrument_name}
                            </p>
                            <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs text-[#73777f]">
                              {comp.instrument_type}
                              {comp.done && comp.invested_at && (
                                <span className="ml-1 text-[#16a34a]">
                                  · ✓ {new Date(comp.invested_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                                </span>
                              )}
                            </p>
                          </div>

                          {/* SIP amount */}
                          <span style={{ fontFamily: "'Inter', sans-serif" }}
                            className={`text-sm font-semibold whitespace-nowrap ${comp.done ? 'text-[#73777f]' : 'text-[#191c1e]'}`}>
                            ₹{comp.monthly_sip.toLocaleString('en-IN')}
                            <span className="text-xs font-normal text-[#73777f]">/mo</span>
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))
      )}

      {/* Telegram Log */}
      {(isAdmin || telegramLog.length > 0) && (
        <div className="bg-white rounded-xl shadow-[0_4px_12px_rgba(27,58,92,0.08)] border border-[#e0e3e5] overflow-hidden">
          <button
            onClick={() => setLogOpen(p => !p)}
            className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-[#f7f9fb] transition-colors text-left"
          >
            <span className="material-symbols-outlined text-[18px] text-[#73777f]">send</span>
            <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm font-medium text-[#43474e] flex-1">
              Telegram Log
            </span>
            {telegramLog.filter(m => m.status === 'failed').length > 0 && (
              <span className="bg-[#ba1a1a] text-white text-xs font-semibold px-2 py-0.5 rounded-full">
                {telegramLog.filter(m => m.status === 'failed').length} failed
              </span>
            )}
            {telegramLog.length > 0 && (
              <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs text-[#73777f]">
                {telegramLog.length} message{telegramLog.length !== 1 ? 's' : ''}
              </span>
            )}
            <span
              className="material-symbols-outlined text-[#73777f] text-[18px] transition-transform duration-200"
              style={{ transform: logOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}
            >
              expand_more
            </span>
          </button>

          {logOpen && (
            <div className="border-t border-[#e0e3e5]">
              {telegramLog.length === 0 ? (
                <div className="px-5 py-6 text-center">
                  <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#73777f]">
                    No Telegram messages yet. Configure the bot to get started.
                  </p>
                </div>
              ) : (
                telegramLog.map((entry, idx) => (
                  <div
                    key={entry.id}
                    className={`flex items-start gap-3 px-5 py-3.5 ${
                      idx < telegramLog.length - 1 ? 'border-b border-[#f2f4f6]' : ''
                    }`}
                  >
                    {/* Status icon */}
                    <span
                      className={`material-symbols-outlined text-[18px] shrink-0 mt-0.5 ${
                        entry.status === 'processed' ? 'text-[#16a34a]' : 'text-[#ba1a1a]'
                      }`}
                    >
                      {entry.status === 'processed' ? 'check_circle' : 'error'}
                    </span>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm font-medium text-[#191c1e]">
                        "{entry.raw_text}"
                      </p>
                      {entry.status === 'processed' && entry.instrument_name && (
                        <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs text-[#16a34a] mt-0.5">
                          {entry.action === 'undo' ? '↩️ Unmarked' : '✅ Marked'}: {entry.instrument_name}
                          {entry.contributor_name && ` (${entry.contributor_name})`}
                          {entry.month && ` · ${monthLabel(entry.month)}`}
                        </p>
                      )}
                      {entry.status === 'failed' && (
                        <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs text-[#ba1a1a] mt-0.5">
                          ❌ {entry.reason}
                        </p>
                      )}
                      <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs text-[#73777f] mt-0.5">
                        {new Date(entry.received_at).toLocaleString('en-IN', {
                          day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
                        })}
                      </p>
                    </div>

                    {/* Dismiss */}
                    <button
                      onClick={() => dismissMutation.mutate(entry.id)}
                      disabled={dismissMutation.isPending}
                      className="shrink-0 p-1 text-[#73777f] hover:text-[#ba1a1a] transition-colors rounded"
                      title="Dismiss"
                    >
                      <span className="material-symbols-outlined text-[16px]">close</span>
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Portfolio Advisor Tab ──────────────────────────────────────────────────────

function AdvisorTab() {
  return (
    <div className="bg-white rounded-xl shadow-[0_4px_12px_rgba(27,58,92,0.08)] border border-[#e0e3e5] p-10 text-center">
      <span className="material-symbols-outlined text-[#1B3A5C]/30 text-6xl mb-4 block">auto_awesome</span>
      <p style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-lg font-semibold text-[#191c1e] mb-2">
        Portfolio Advisor
      </p>
      <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#73777f] max-w-xs mx-auto">
        Connect with an AI advisor to review your portfolio, identify gaps, and refine your monthly investment plan.
      </p>
      <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs text-[#73777f] mt-4 font-medium tracking-wide uppercase">Coming soon</p>
    </div>
  );
}

// ── Plan Page ──────────────────────────────────────────────────────────────────

export default function Plan() {
  const { user, isAdmin } = useAuth();
  const userId = user?.id ?? 0;

  const [tab, setTab] = useState<PlanTab>('monthly');

  const tabs: { id: PlanTab; label: string }[] = [
    { id: 'monthly', label: 'Monthly Investments' },
    { id: 'tracker', label: 'Monthly Tracker' },
    { id: 'advisor', label: 'Portfolio Advisor' },
  ];

  return (
    <div className="px-4 pb-8 max-w-2xl mx-auto">
      {/* Page header */}
      <div className="pt-6 pb-4">
        <h1 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-2xl font-bold text-[#1B3A5C]">Plan</h1>
        <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#73777f] mt-0.5">Your monthly investment commitments and surplus</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-[#f2f4f6] p-1 rounded-xl mb-5">
        {tabs.map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            style={{ fontFamily: "'Inter', sans-serif" }}
            className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all ${
              tab === t.id
                ? 'bg-white text-[#1B3A5C] shadow-sm'
                : 'text-[#73777f] hover:text-[#43474e]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {tab === 'monthly' && <MonthlyInvestmentsTab userId={userId} isAdmin={isAdmin} />}
      {tab === 'tracker' && <MonthlyTrackerTab isAdmin={isAdmin} />}
      {tab === 'advisor' && <AdvisorTab />}
    </div>
  );
}
