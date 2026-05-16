import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch } from '../lib/api';

// ── Types ──────────────────────────────────────────────────────────────────────

type PlanTab = 'monthly' | 'advisor';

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

  return (
    <div className="flex flex-col gap-4">
      {/* Journey sections */}
      {journeys.length === 0 ? (
        <div className="bg-white rounded-xl shadow-[0_4px_12px_rgba(27,58,92,0.08)] border border-[#e0e3e5] p-8 text-center">
          <span className="material-symbols-outlined text-[#c3c6cf] text-5xl mb-3 block">savings</span>
          <p style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-base font-semibold text-[#191c1e] mb-1">No SIPs planned yet</p>
          <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#73777f] mb-4">
            Add a monthly SIP to a component in Investments, or add one below.
          </p>
        </div>
      ) : (
        journeys.map(journey => {
          const pct = journey.target_amount > 0
            ? Math.min((journey.current_total / journey.target_amount) * 100, 100)
            : 0;
          const atTarget = journey.target_amount > 0 && journey.current_total >= journey.target_amount;

          return (
            <div key={journey.id} className="bg-white rounded-xl shadow-[0_4px_12px_rgba(27,58,92,0.08)] border border-[#e0e3e5] overflow-hidden">
              {/* Journey header */}
              <div className="px-6 py-4 flex items-center gap-3">
                <div className="bg-[#1B3A5C]/8 p-2 rounded-lg text-[#1B3A5C]">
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
                        onClick={() => setResetJourney(journey)}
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
                <div className="text-right">
                  <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm font-semibold text-[#1B3A5C]">
                    {formatINR(journey.total_monthly_sip)}/mo
                  </p>
                  <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs text-[#73777f]">total SIP</p>
                </div>
              </div>

              {/* Component rows */}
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
            </div>
          );
        })
      )}

      {/* Add Investment button */}
      <button
        onClick={openAdd}
        style={{ fontFamily: "'Inter', sans-serif" }}
        className="flex items-center justify-center gap-2 border border-dashed border-[#1B3A5C]/40 text-[#1B3A5C] py-3 rounded-xl text-sm font-medium hover:bg-[#1B3A5C]/5 transition-colors"
      >
        <span className="material-symbols-outlined text-[18px]">add</span>
        Add Investment
      </button>

      {/* Running totals */}
      <div className="bg-white rounded-xl shadow-[0_4px_12px_rgba(27,58,92,0.08)] border border-[#e0e3e5] overflow-hidden">
        <div className="px-6 py-3 border-b border-[#f2f4f6] flex justify-between items-center">
          <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">Total income</span>
          <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm font-medium text-[#191c1e]">{formatINR(total_income)}/mo</span>
        </div>
        <div className="px-6 py-3 border-b border-[#f2f4f6] flex justify-between items-center">
          <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">Loan EMIs</span>
          <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm font-medium text-[#ba1a1a]">− {formatINR(total_emi)}/mo</span>
        </div>
        <div className="px-6 py-3 border-b border-[#f2f4f6] flex justify-between items-center">
          <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">Wish savings</span>
          <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm font-medium text-[#ba1a1a]">− {formatINR(total_wish_savings)}/mo</span>
        </div>
        <div className="px-6 py-3 border-b border-[#f2f4f6] flex justify-between items-center">
          <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm font-semibold text-[#191c1e]">Total monthly investment</span>
          <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm font-bold text-[#1B3A5C]">− {formatINR(total_monthly_sip)}/mo</span>
        </div>
        <div className={`px-6 py-4 flex justify-between items-center ${monthly_surplus < 0 ? 'bg-[#ba1a1a]/5' : 'bg-[#f7f9fb]'}`}>
          <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-base font-semibold text-[#191c1e]">Monthly surplus</span>
          <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className={`text-base font-bold ${monthly_surplus < 0 ? 'text-[#ba1a1a]' : 'text-[#16a34a]'}`}>
            {monthly_surplus < 0 ? '−' : ''}{formatINR(Math.abs(monthly_surplus))}/mo
          </span>
        </div>
      </div>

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
      {tab === 'advisor' && <AdvisorTab />}
    </div>
  );
}
