import { useState, useMemo, type Dispatch, type SetStateAction } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch } from '../lib/api';

// ── Types ──────────────────────────────────────────────────────────────────────

type Tab = 'ef' | 'life' | 'health' | 'investments';
type HealthStatus = 'healthy' | 'incomplete' | 'missing';

interface Contributor {
  id: number;
  name: string;
  role: 'admin' | 'contributor';
}

interface EmergencyFund {
  target_months: number;
  monthly_expenses: number;
  target_amount: number;
  current_amount: number;
}

interface EFComponent {
  id: number;
  contributor_id: number;
  contributor_name: string;
  instrument_type: 'savings_account' | 'fd' | 'liquid_mf' | 'other';
  institution_name: string | null;
  current_amount: number;
  maturity_amount: number | null;
  maturity_date: string | null;
  nominee_applicable: 0 | 1;
  nominee_name: string | null;
  nominee_relationship: string | null;
}

interface LifePolicy {
  id: number;
  contributor_id: number;
  contributor_name?: string;
  policy_name: string;
  insurer: string | null;
  sum_assured: number;
  annual_premium: number;
  premium_frequency: 'monthly' | 'quarterly' | 'half_yearly' | 'annually';
  start_date: string | null;
  maturity_date: string | null;
  nominee_name: string | null;
  nominee_relationship: string | null;
}

interface HealthPolicy {
  id: number;
  contributor_id: number;
  contributor_name: string;
  policy_name: string | null;
  insurer: string | null;
  sum_assured: number;
  annual_premium: number;
  renewal_date: string | null;
  members: string[];
}

interface InvJourney {
  id: number;
  name: string;
  journey_type: 'long' | 'short';
  target_amount: number;
  current_total: number;
  component_count: number;
  contributors: string | null;
}

interface InvComponent {
  id: number;
  journey_id: number;
  contributor_id: number;
  instrument_name: string;
  instrument_type: string;
  instrument_id: string | null;
  current_amount: number;
  monthly_sip: number;
  start_date: string | null;
  maturity_date: string | null;
  nominee_applicable: 0 | 1;
  nominee_status: 'done' | 'not_done' | 'not_applicable';
  nominee_name: string | null;
  nominee_relationship: string | null;
}

// ── Form types ─────────────────────────────────────────────────────────────────

interface EFConfigForm { target_months: number; monthly_expenses: number; }
interface EFCompForm {
  contributor_id: number;
  instrument_type: 'savings_account' | 'fd' | 'liquid_mf' | 'other';
  institution_name: string;
  current_amount: number;
  has_maturity_amount: boolean;
  maturity_amount: number;
  maturity_date: string;
  nominee_applicable: boolean;
  nominee_name: string;
  nominee_relationship: string;
}
interface LIForm {
  contributor_id: number; policy_name: string; insurer: string; sum_assured: number;
  annual_premium: number; premium_frequency: 'monthly' | 'quarterly' | 'half_yearly' | 'annually';
  start_date: string; maturity_date: string; nominee_name: string; nominee_relationship: string;
}
interface HIForm {
  contributor_id: number; policy_name: string; insurer: string; sum_assured: number;
  annual_premium: number; renewal_date: string; members_input: string;
}
interface JourneyForm {
  name: string; target_amount: number; journey_type: 'long' | 'short'; contributor_ids: number[];
}
interface CompForm {
  contributor_id: number; instrument_name: string; instrument_type: string; instrument_id: string;
  current_amount: number; has_monthly_sip: boolean; monthly_sip: number;
  start_date: string; maturity_date: string;
  nominee_applicable: boolean; nominee_name: string; nominee_relationship: string;
}

// ── Constants ──────────────────────────────────────────────────────────────────

const EF_TYPES: { value: EFComponent['instrument_type']; label: string }[] = [
  { value: 'savings_account', label: 'Savings Account' },
  { value: 'fd', label: 'Fixed Deposit (FD)' },
  { value: 'liquid_mf', label: 'Liquid Mutual Fund' },
  { value: 'other', label: 'Other' },
];
const EF_LABEL: Record<string, string> = Object.fromEntries(EF_TYPES.map(t => [t.value, t.label]));

const FREQ_SHORT: Record<string, string> = { monthly: 'mo', quarterly: 'qtr', half_yearly: 'half yr', annually: 'yr' };

const INV_INSTRUMENT_TYPES = ['Fixed Deposit (FD)', 'Mutual Fund', 'Stocks / Equity', 'PPF', 'EPF / PF', 'NPS', 'Bonds', 'Gold / Gold ETF', 'Real Estate'];

const LS_CUSTOM_TYPES = 'mj_custom_instrument_types';
function loadCustomTypes(): string[] {
  try { return JSON.parse(localStorage.getItem(LS_CUSTOM_TYPES) ?? '[]'); }
  catch { return []; }
}
function saveCustomType(t: string) {
  const existing = loadCustomTypes();
  if (t && !existing.includes(t))
    localStorage.setItem(LS_CUSTOM_TYPES, JSON.stringify([...existing, t]));
}

const ZERO_LI: LIForm = { contributor_id: 0, policy_name: '', insurer: '', sum_assured: 0, annual_premium: 0, premium_frequency: 'annually', start_date: '', maturity_date: '', nominee_name: '', nominee_relationship: '' };
const ZERO_HI = (cid: number): HIForm => ({ contributor_id: cid, policy_name: '', insurer: '', sum_assured: 0, annual_premium: 0, renewal_date: '', members_input: '' });
const ZERO_COMP = (cid: number): CompForm => ({ contributor_id: cid, instrument_name: '', instrument_type: '', instrument_id: '', current_amount: 0, has_monthly_sip: false, monthly_sip: 0, start_date: '', maturity_date: '', nominee_applicable: false, nominee_name: '', nominee_relationship: '' });

// ── Helpers ────────────────────────────────────────────────────────────────────

function formatINR(v: number) { return '₹' + v.toLocaleString('en-IN'); }
function daysUntil(d: string) {
  const today = new Date(); today.setHours(0,0,0,0);
  return Math.ceil((new Date(d).getTime() - today.getTime()) / 86400000);
}

// ── Shared sub-components ──────────────────────────────────────────────────────

function HealthIcon({ status }: { status: HealthStatus }) {
  if (status === 'healthy') return <span className="material-symbols-outlined text-[16px] text-[#16a34a]">check_circle</span>;
  if (status === 'incomplete') return <span className="material-symbols-outlined text-[16px] text-[#d97706]">warning</span>;
  return <span className="material-symbols-outlined text-[16px] text-[#ba1a1a]">error</span>;
}

function NomineeFlagBadge() {
  return (
    <span className="flex items-center gap-1 text-xs font-semibold text-[#ba1a1a] bg-[#ba1a1a]/10 px-2 py-0.5 rounded">
      <span className="material-symbols-outlined text-[13px]">flag</span>
      No Nominee
    </span>
  );
}

function FDExpiryBadge({ days }: { days: number }) {
  return (
    <span className="flex items-center gap-1 text-xs font-semibold text-[#d97706] bg-[#d97706]/10 px-2 py-0.5 rounded">
      <span className="material-symbols-outlined text-[13px]">schedule</span>
      FD expires in {days}d
    </span>
  );
}

function SectionLabel({ text }: { text: string }) {
  return (
    <div className="flex items-center gap-2 mb-3">
      <span className="material-symbols-outlined text-[#1B3A5C] text-[16px]">person</span>
      <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#505f76] uppercase">{text}</p>
    </div>
  );
}

function inputCls(extra = '') {
  return `border border-[#c3c6cf] rounded-lg px-3 py-2 text-sm text-[#191c1e] focus:outline-none focus:border-[#1B3A5C] ${extra}`;
}

function ModalWrap({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md max-h-[90vh] overflow-y-auto flex flex-col gap-5 p-6">
        <div className="flex justify-between items-center">
          <h2 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-xl font-semibold text-[#191c1e]">{title}</h2>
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
    <div className="flex gap-3 pt-1">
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

function NomineeFields({ applicable, name, relationship, onChange }: {
  applicable: boolean; name: string; relationship: string;
  onChange: (key: string, val: string | boolean) => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <input type="checkbox" id="nom-chk" checked={applicable} onChange={e => onChange('nominee_applicable', e.target.checked)}
          className="w-4 h-4 accent-[#1B3A5C]" />
        <label htmlFor="nom-chk" style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">Nominee applicable</label>
      </div>
      {applicable && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs text-[#43474e]">Nominee Name</label>
            <input type="text" value={name} onChange={e => onChange('nominee_name', e.target.value)} style={{ fontFamily: "'Inter', sans-serif" }} className={inputCls()} />
          </div>
          <div className="flex flex-col gap-1">
            <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs text-[#43474e]">Relationship</label>
            <input type="text" value={relationship} onChange={e => onChange('nominee_relationship', e.target.value)} style={{ fontFamily: "'Inter', sans-serif" }} className={inputCls()} />
          </div>
        </div>
      )}
    </div>
  );
}

// ── Emergency Fund ─────────────────────────────────────────────────────────────

function EFConfigModal({ form, setForm, isPending, isError, onSave, onClose }: {
  form: EFConfigForm; setForm: Dispatch<SetStateAction<EFConfigForm>>;
  isPending: boolean; isError: boolean; onSave: () => void; onClose: () => void;
}) {
  const computed = form.target_months * form.monthly_expenses;
  return (
    <ModalWrap title="Configure EF Target" onClose={onClose}>
      <div className="flex flex-col gap-3">
        {([{ label: 'Target Months', key: 'target_months' }, { label: 'Monthly Expenses (₹)', key: 'monthly_expenses' }] as { label: string; key: keyof EFConfigForm }[]).map(({ label, key }) => (
          <div key={key} className="flex justify-between items-center py-2 border-b border-[#c3c6cf]/30 gap-4">
            <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e] whitespace-nowrap">{label}</label>
            <input type="number" min={0} value={form[key]}
              onChange={e => setForm(p => ({ ...p, [key]: Number(e.target.value) }))}
              style={{ fontFamily: "'Inter', sans-serif" }}
              className="w-32 text-right border border-[#c3c6cf] rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-[#1B3A5C]" />
          </div>
        ))}
        <div className="flex justify-between items-center bg-[#f7f9fb] px-4 py-3 rounded-lg border border-[#abc9f2]/50">
          <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#002444] font-semibold">Target Amount</span>
          <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#002444] font-bold">{formatINR(computed)}</span>
        </div>
      </div>
      {isError && <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#ba1a1a]">Failed to save.</p>}
      <ModalActions onSave={onSave} onClose={onClose} isPending={isPending} />
    </ModalWrap>
  );
}

function EFComponentModal({ form, setForm, isEdit, contributors, isAdmin, isPending, isError, onSave, onClose }: {
  form: EFCompForm; setForm: Dispatch<SetStateAction<EFCompForm>>;
  isEdit: boolean; contributors: Contributor[]; isAdmin: boolean;
  isPending: boolean; isError: boolean; onSave: () => void; onClose: () => void;
}) {
  const set = (k: keyof EFCompForm, v: string | number | boolean) => setForm(p => ({ ...p, [k]: v }));
  return (
    <ModalWrap title={isEdit ? 'Edit Component' : 'Add EF Component'} onClose={onClose}>
      <div className="flex flex-col gap-3">
        {isAdmin && (
          <div className="flex flex-col gap-1">
            <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">Owner</label>
            <select value={form.contributor_id} onChange={e => set('contributor_id', Number(e.target.value))} style={{ fontFamily: "'Inter', sans-serif" }} className={inputCls()}>
              {contributors.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        )}
        <div className="flex flex-col gap-1">
          <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">Instrument Type *</label>
          <select value={form.instrument_type} onChange={e => set('instrument_type', e.target.value as EFCompForm['instrument_type'])} style={{ fontFamily: "'Inter', sans-serif" }} className={inputCls()}>
            {EF_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">Bank / Institution Name</label>
          <input type="text" placeholder="e.g. HDFC Bank" value={form.institution_name} onChange={e => set('institution_name', e.target.value)} style={{ fontFamily: "'Inter', sans-serif" }} className={inputCls()} />
        </div>
        <div className="flex flex-col gap-1">
          <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">Current Amount (₹) *</label>
          <input type="number" min={0} value={form.current_amount} onChange={e => set('current_amount', Number(e.target.value))} style={{ fontFamily: "'Inter', sans-serif" }} className={inputCls()} />
        </div>
        {form.instrument_type === 'fd' && (
          <>
            <div className="flex flex-col gap-1">
              <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">Maturity Date</label>
              <input type="date" value={form.maturity_date} onChange={e => set('maturity_date', e.target.value)} style={{ fontFamily: "'Inter', sans-serif" }} className={inputCls()} />
            </div>
            <div className="flex items-center gap-2">
              <input type="checkbox" id="mat-amt-chk" checked={form.has_maturity_amount} onChange={e => set('has_maturity_amount', e.target.checked)}
                className="w-4 h-4 accent-[#1B3A5C]" />
              <label htmlFor="mat-amt-chk" style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">Has maturity amount?</label>
            </div>
            {form.has_maturity_amount && (
              <div className="flex flex-col gap-1">
                <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">Maturity Amount (₹) *</label>
                <input type="number" min={0} value={form.maturity_amount} onChange={e => set('maturity_amount', Number(e.target.value))} style={{ fontFamily: "'Inter', sans-serif" }} className={inputCls()} />
              </div>
            )}
          </>
        )}
        <NomineeFields
          applicable={form.nominee_applicable} name={form.nominee_name} relationship={form.nominee_relationship}
          onChange={(k, v) => set(k as keyof EFCompForm, v)}
        />
      </div>
      {isError && <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#ba1a1a]">Failed to save.</p>}
      <ModalActions onSave={onSave} onClose={onClose} isPending={isPending} disabled={form.current_amount <= 0 || (form.instrument_type === 'fd' && form.has_maturity_amount && form.maturity_amount <= 0)} />
    </ModalWrap>
  );
}

function EFComponentCard({ comp, canEdit, onEdit, onDelete }: {
  comp: EFComponent; canEdit: boolean; onEdit: () => void; onDelete: () => void;
}) {
  const nomFlag = comp.nominee_applicable === 1 && !comp.nominee_name;
  const fdDays = comp.instrument_type === 'fd' && comp.maturity_date ? daysUntil(comp.maturity_date) : null;
  const fdFlag = fdDays !== null && fdDays <= 90;
  return (
    <div className={`bg-white rounded-xl p-5 shadow-[0_4px_12px_rgba(27,58,92,0.08)] border ${nomFlag || fdFlag ? 'border-[#ba1a1a]/30' : 'border-[#e0e3e5]'} flex flex-col gap-3`}>
      <div className="flex justify-between items-start">
        <div>
          <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#43474e] uppercase mb-1">
            {EF_LABEL[comp.instrument_type] ?? comp.instrument_type}
            {comp.institution_name ? ` • ${comp.institution_name}` : ''}
          </p>
          <p style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-xl font-semibold text-[#191c1e]">{formatINR(comp.current_amount)}</p>
          {comp.maturity_amount != null && comp.maturity_amount > 0 && (
            <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs text-[#505f76]">Maturity: {formatINR(comp.maturity_amount)}</p>
          )}
        </div>
        {canEdit && (
          <div className="flex gap-1">
            <button onClick={onEdit} className="text-[#73777f] hover:text-[#002444] p-1"><span className="material-symbols-outlined text-[18px]">edit</span></button>
            <button onClick={onDelete} className="text-[#73777f] hover:text-[#ba1a1a] p-1"><span className="material-symbols-outlined text-[18px]">delete</span></button>
          </div>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {nomFlag && <NomineeFlagBadge />}
        {fdFlag && fdDays !== null && <FDExpiryBadge days={fdDays} />}
        {comp.nominee_name && (
          <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs text-[#505f76] bg-[#f2f4f6] px-2 py-0.5 rounded">
            Nominee: {comp.nominee_name}{comp.nominee_relationship ? ` (${comp.nominee_relationship})` : ''}
          </span>
        )}
        {comp.instrument_type === 'fd' && comp.maturity_date && !fdFlag && (
          <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs text-[#505f76] bg-[#f2f4f6] px-2 py-0.5 rounded">
            Matures: {comp.maturity_date}
          </span>
        )}
      </div>
    </div>
  );
}

// ── Life Insurance ─────────────────────────────────────────────────────────────

function LIPolicyCard({ policy, canEdit, onEdit, onDelete }: {
  policy: LifePolicy; canEdit: boolean; onEdit: () => void; onDelete: () => void;
}) {
  return (
    <div className="bg-white rounded-xl p-5 shadow-[0_4px_12px_rgba(27,58,92,0.08)] border border-[#e0e3e5] relative">
      {canEdit && (
        <div className="absolute top-4 right-4 flex gap-1">
          <button onClick={onEdit} className="text-[#73777f] hover:text-[#002444] p-1"><span className="material-symbols-outlined text-[18px]">edit</span></button>
          <button onClick={onDelete} className="text-[#73777f] hover:text-[#ba1a1a] p-1"><span className="material-symbols-outlined text-[18px]">delete</span></button>
        </div>
      )}
      <div className={canEdit ? 'pr-16' : ''}>
        <h4 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-base font-semibold text-[#191c1e] mb-3">{policy.policy_name}</h4>
        <div className="flex flex-col gap-2 text-sm">
          {policy.insurer && <div className="flex justify-between border-b border-[#c3c6cf]/30 pb-2"><span className="text-[#73777f]">Insurer</span><span>{policy.insurer}</span></div>}
          <div className="flex justify-between border-b border-[#c3c6cf]/30 pb-2"><span className="text-[#73777f]">Sum Assured</span><span className="font-medium">{formatINR(policy.sum_assured)}</span></div>
          <div className="flex justify-between pb-2"><span className="text-[#73777f]">Premium</span><span className="font-medium">{formatINR(policy.annual_premium)}/{FREQ_SHORT[policy.premium_frequency]}</span></div>
          {policy.maturity_date && <div className="flex justify-between border-t border-[#c3c6cf]/30 pt-2"><span className="text-[#73777f]">Matures</span><span>{policy.maturity_date}</span></div>}
          {policy.nominee_name && <div className="flex justify-between border-t border-[#c3c6cf]/30 pt-2"><span className="text-[#73777f]">Nominee</span><span>{policy.nominee_name}{policy.nominee_relationship ? ` (${policy.nominee_relationship})` : ''}</span></div>}
        </div>
      </div>
    </div>
  );
}

function LifeInsuranceModal({ form, setForm, isEdit, contributors, isAdmin, isPending, isError, onSave, onClose }: {
  form: LIForm; setForm: Dispatch<SetStateAction<LIForm>>;
  isEdit: boolean; contributors: Contributor[]; isAdmin: boolean;
  isPending: boolean; isError: boolean; onSave: () => void; onClose: () => void;
}) {
  return (
    <ModalWrap title={isEdit ? 'Edit Policy' : 'Add Policy'} onClose={onClose}>
      <div className="flex flex-col gap-3">
        {isAdmin && !isEdit && (
          <div className="flex flex-col gap-1">
            <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">Contributor</label>
            <select value={form.contributor_id} onChange={e => setForm(p => ({ ...p, contributor_id: Number(e.target.value) }))} style={{ fontFamily: "'Inter', sans-serif" }} className={inputCls()}>
              {contributors.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        )}
        {(['policy_name', 'insurer'] as (keyof LIForm)[]).map(k => (
          <div key={k} className="flex flex-col gap-1">
            <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">{k === 'policy_name' ? 'Policy Name *' : 'Insurer / Provider'}</label>
            <input type="text" value={form[k] as string} onChange={e => setForm(p => ({ ...p, [k]: e.target.value }))} style={{ fontFamily: "'Inter', sans-serif" }} className={inputCls()} />
          </div>
        ))}
        <div className="flex gap-3">
          {(['sum_assured', 'annual_premium'] as (keyof LIForm)[]).map(k => (
            <div key={k} className="flex-1 flex flex-col gap-1">
              <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">{k === 'sum_assured' ? 'Sum Assured *' : 'Annual Premium'}</label>
              <div className="flex items-center border border-[#c3c6cf] rounded-lg px-3 py-2 gap-1">
                <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">₹</span>
                <input type="number" min={0} value={form[k] as number} onChange={e => setForm(p => ({ ...p, [k]: Number(e.target.value) }))} style={{ fontFamily: "'Inter', sans-serif" }} className="flex-1 text-sm text-[#191c1e] focus:outline-none" />
              </div>
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-1">
          <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">Premium Frequency</label>
          <select value={form.premium_frequency} onChange={e => setForm(p => ({ ...p, premium_frequency: e.target.value as LIForm['premium_frequency'] }))} style={{ fontFamily: "'Inter', sans-serif" }} className={inputCls()}>
            <option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="half_yearly">Half-yearly</option><option value="annually">Annually</option>
          </select>
        </div>
        <div className="flex gap-3">
          {(['start_date', 'maturity_date'] as (keyof LIForm)[]).map(k => (
            <div key={k} className="flex-1 flex flex-col gap-1">
              <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">{k === 'start_date' ? 'Start Date' : 'Maturity Date'}</label>
              <input type="date" value={form[k] as string} onChange={e => setForm(p => ({ ...p, [k]: e.target.value }))} style={{ fontFamily: "'Inter', sans-serif" }} className={inputCls()} />
            </div>
          ))}
        </div>
        <div className="flex gap-3">
          {(['nominee_name', 'nominee_relationship'] as (keyof LIForm)[]).map(k => (
            <div key={k} className="flex-1 flex flex-col gap-1">
              <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">{k === 'nominee_name' ? 'Nominee Name' : 'Relationship'}</label>
              <input type="text" value={form[k] as string} onChange={e => setForm(p => ({ ...p, [k]: e.target.value }))} style={{ fontFamily: "'Inter', sans-serif" }} className={inputCls()} />
            </div>
          ))}
        </div>
      </div>
      {isError && <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#ba1a1a]">Failed to save.</p>}
      <ModalActions onSave={onSave} onClose={onClose} isPending={isPending} disabled={!form.policy_name.trim() || form.sum_assured <= 0} />
    </ModalWrap>
  );
}

// ── Health Insurance ───────────────────────────────────────────────────────────

function HIPolicyCard({ policy, canEdit, onEdit, onDelete }: {
  policy: HealthPolicy; canEdit: boolean; onEdit: () => void; onDelete: () => void;
}) {
  const renewalDays = policy.renewal_date ? daysUntil(policy.renewal_date) : null;
  const renewingSoon = renewalDays !== null && renewalDays <= 30;
  return (
    <div className={`bg-white rounded-xl p-5 shadow-[0_4px_12px_rgba(27,58,92,0.08)] border ${renewingSoon ? 'border-2 border-[#d97706]' : 'border-[#e0e3e5]'} relative`}>
      {canEdit && (
        <div className="absolute top-4 right-4 flex gap-1">
          <button onClick={onEdit} className="text-[#73777f] hover:text-[#002444] p-1"><span className="material-symbols-outlined text-[18px]">edit</span></button>
          <button onClick={onDelete} className="text-[#73777f] hover:text-[#ba1a1a] p-1"><span className="material-symbols-outlined text-[18px]">delete</span></button>
        </div>
      )}
      <div className={canEdit ? 'pr-16' : ''}>
        <div className="flex items-center gap-2 mb-3">
          {renewingSoon && <span className="material-symbols-outlined text-[#d97706] text-[18px]">warning</span>}
          <h4 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-base font-semibold text-[#191c1e]">{policy.policy_name ?? 'Health Policy'}</h4>
        </div>
        <div className="flex flex-col gap-2 text-sm">
          {policy.insurer && <div className="flex justify-between border-b border-[#c3c6cf]/30 pb-2"><span className="text-[#73777f]">Insurer</span><span>{policy.insurer}</span></div>}
          <div className="flex justify-between border-b border-[#c3c6cf]/30 pb-2"><span className="text-[#73777f]">Sum Insured</span><span className="font-medium">{formatINR(policy.sum_assured)}</span></div>
          <div className="flex justify-between pb-2"><span className="text-[#73777f]">Annual Premium</span><span className="font-medium">{formatINR(policy.annual_premium)}</span></div>
          {policy.renewal_date && (
            <div className={`flex justify-between border-t border-[#c3c6cf]/30 pt-2 ${renewingSoon ? 'text-[#d97706] font-semibold' : ''}`}>
              <span className="text-[#73777f]">Renewal</span>
              <span>{policy.renewal_date}{renewingSoon && renewalDays !== null ? ` (${renewalDays}d)` : ''}</span>
            </div>
          )}
          {policy.members.length > 0 && (
            <div className="flex justify-between border-t border-[#c3c6cf]/30 pt-2"><span className="text-[#73777f]">Members</span><span>{policy.members.join(', ')}</span></div>
          )}
        </div>
      </div>
    </div>
  );
}

function HIModal({ form, setForm, isEdit, contributors, isAdmin, isPending, isError, onSave, onClose }: {
  form: HIForm; setForm: Dispatch<SetStateAction<HIForm>>;
  isEdit: boolean; contributors: Contributor[]; isAdmin: boolean;
  isPending: boolean; isError: boolean; onSave: () => void; onClose: () => void;
}) {
  return (
    <ModalWrap title={isEdit ? 'Edit Health Policy' : 'Add Health Policy'} onClose={onClose}>
      <div className="flex flex-col gap-3">
        {isAdmin && !isEdit && (
          <div className="flex flex-col gap-1">
            <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">Owner</label>
            <select value={form.contributor_id} onChange={e => setForm(p => ({ ...p, contributor_id: Number(e.target.value) }))} style={{ fontFamily: "'Inter', sans-serif" }} className={inputCls()}>
              {contributors.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        )}
        {(['policy_name', 'insurer'] as (keyof HIForm)[]).map(k => (
          <div key={k} className="flex flex-col gap-1">
            <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">{k === 'policy_name' ? 'Policy Name' : 'Insurer / Provider'}</label>
            <input type="text" value={form[k] as string} onChange={e => setForm(p => ({ ...p, [k]: e.target.value }))} style={{ fontFamily: "'Inter', sans-serif" }} className={inputCls()} />
          </div>
        ))}
        <div className="flex gap-3">
          {(['sum_assured', 'annual_premium'] as (keyof HIForm)[]).map(k => (
            <div key={k} className="flex-1 flex flex-col gap-1">
              <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">{k === 'sum_assured' ? 'Sum Insured (₹)' : 'Annual Premium (₹)'}</label>
              <div className="flex items-center border border-[#c3c6cf] rounded-lg px-3 py-2 gap-1">
                <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">₹</span>
                <input type="number" min={0} value={form[k] as number} onChange={e => setForm(p => ({ ...p, [k]: Number(e.target.value) }))} style={{ fontFamily: "'Inter', sans-serif" }} className="flex-1 text-sm focus:outline-none" />
              </div>
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-1">
          <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">Renewal Date</label>
          <input type="date" value={form.renewal_date} onChange={e => setForm(p => ({ ...p, renewal_date: e.target.value }))} style={{ fontFamily: "'Inter', sans-serif" }} className={inputCls()} />
        </div>
        <div className="flex flex-col gap-1">
          <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">Members Covered (comma-separated)</label>
          <input type="text" placeholder="e.g. Sandeep, Sneha, Daughter" value={form.members_input} onChange={e => setForm(p => ({ ...p, members_input: e.target.value }))} style={{ fontFamily: "'Inter', sans-serif" }} className={inputCls()} />
        </div>
      </div>
      {isError && <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#ba1a1a]">Failed to save.</p>}
      <ModalActions onSave={onSave} onClose={onClose} isPending={isPending} />
    </ModalWrap>
  );
}

// ── Investment Component Modal ─────────────────────────────────────────────────

function InvComponentModal({ form, setForm, isEdit, journeyName, contributors, isAdmin, isPending, isError, onSave, onClose }: {
  form: CompForm; setForm: Dispatch<SetStateAction<CompForm>>;
  isEdit: boolean; journeyName: string; contributors: Contributor[]; isAdmin: boolean;
  isPending: boolean; isError: boolean; onSave: () => void; onClose: () => void;
}) {
  const set = (k: keyof CompForm, v: string | number | boolean) => setForm(p => ({ ...p, [k]: v }));

  const [customTypes] = useState<string[]>(loadCustomTypes);
  const knownTypes = [...INV_INSTRUMENT_TYPES, ...customTypes.filter(t => !INV_INSTRUMENT_TYPES.includes(t))];

  const [selectVal, setSelectVal] = useState<string>(() => {
    if (!form.instrument_type) return '';
    return knownTypes.includes(form.instrument_type) ? form.instrument_type : '__other__';
  });
  const [customText, setCustomText] = useState<string>(() =>
    !knownTypes.includes(form.instrument_type) && !!form.instrument_type ? form.instrument_type : ''
  );

  const handleTypeSelect = (val: string) => {
    setSelectVal(val);
    if (val !== '__other__') {
      set('instrument_type', val);
      setCustomText('');
    } else {
      set('instrument_type', customText.trim() ? customText : '');
    }
  };

  const handleCustomText = (val: string) => {
    setCustomText(val);
    set('instrument_type', val);
  };

  return (
    <ModalWrap title={isEdit ? 'Edit Component' : `Add Component — ${journeyName}`} onClose={onClose}>
      <div className="flex flex-col gap-3">
        {isAdmin && (
          <div className="flex flex-col gap-1">
            <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">Owner *</label>
            <select value={form.contributor_id} onChange={e => set('contributor_id', Number(e.target.value))} style={{ fontFamily: "'Inter', sans-serif" }} className={inputCls()}>
              {contributors.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        )}
        <div className="flex flex-col gap-1">
          <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">Instrument Name *</label>
          <input type="text" placeholder="e.g. HDFC Nifty 50 Fund" value={form.instrument_name} onChange={e => set('instrument_name', e.target.value)} style={{ fontFamily: "'Inter', sans-serif" }} className={inputCls()} />
        </div>
        <div className="flex flex-col gap-1">
          <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">Instrument Type *</label>
          <select value={selectVal} onChange={e => handleTypeSelect(e.target.value)} style={{ fontFamily: "'Inter', sans-serif" }} className={inputCls()}>
            <option value="">Select type…</option>
            {knownTypes.map(t => <option key={t} value={t}>{t}</option>)}
            <option value="__other__">Other…</option>
          </select>
          {selectVal === '__other__' && (
            <input
              type="text"
              autoFocus
              placeholder="Enter instrument type (e.g. REIT)"
              value={customText}
              onChange={e => handleCustomText(e.target.value)}
              onBlur={() => { if (customText.trim()) saveCustomType(customText.trim()); }}
              style={{ fontFamily: "'Inter', sans-serif" }}
              className={inputCls('mt-1')}
            />
          )}
        </div>
        <div className="flex flex-col gap-1">
          <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">Instrument ID</label>
          <input type="text" placeholder="Folio / Account no." value={form.instrument_id} onChange={e => set('instrument_id', e.target.value)} style={{ fontFamily: "'Inter', sans-serif" }} className={inputCls()} />
        </div>
        <div className="flex flex-col gap-1">
          <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">Current Amount (₹) *</label>
          <input type="number" min={0} value={form.current_amount} onChange={e => set('current_amount', Number(e.target.value))} style={{ fontFamily: "'Inter', sans-serif" }} className={inputCls()} />
        </div>
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <input type="checkbox" id="sip-chk" checked={form.has_monthly_sip} onChange={e => set('has_monthly_sip', e.target.checked)}
              className="w-4 h-4 accent-[#1B3A5C]" />
            <label htmlFor="sip-chk" style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">This component has a monthly SIP</label>
          </div>
          {form.has_monthly_sip && (
            <div className="flex flex-col gap-1">
              <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">Monthly SIP Amount (₹)</label>
              <input type="number" min={0} value={form.monthly_sip} onChange={e => set('monthly_sip', Number(e.target.value))} style={{ fontFamily: "'Inter', sans-serif" }} className={inputCls()} />
            </div>
          )}
        </div>
        <div className="flex gap-3">
          {(['start_date', 'maturity_date'] as (keyof CompForm)[]).map(k => (
            <div key={k} className="flex-1 flex flex-col gap-1">
              <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">{k === 'start_date' ? 'Start Date' : 'Maturity Date'}</label>
              <input type="date" value={form[k] as string} onChange={e => set(k, e.target.value)} style={{ fontFamily: "'Inter', sans-serif" }} className={inputCls()} />
            </div>
          ))}
        </div>
        <NomineeFields applicable={form.nominee_applicable} name={form.nominee_name} relationship={form.nominee_relationship}
          onChange={(k, v) => set(k as keyof CompForm, v)} />
      </div>
      {isError && <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#ba1a1a]">Failed to save.</p>}
      <ModalActions onSave={onSave} onClose={onClose} isPending={isPending} disabled={!form.instrument_name.trim() || !form.instrument_type.trim()} />
    </ModalWrap>
  );
}

// ── Journey Accordion Item ─────────────────────────────────────────────────────

interface JourneyAccordionItemProps {
  journey: InvJourney;
  isExpanded: boolean;
  onToggle: () => void;
  contributors: Contributor[];
  isAdmin: boolean;
  userId: number;
  onEditJourney: () => void;
  onDeleteJourney: () => void;
}

function JourneyAccordionItem({ journey, isExpanded, onToggle, contributors, isAdmin, userId, onEditJourney, onDeleteJourney }: JourneyAccordionItemProps) {
  const qc = useQueryClient();
  const pct = journey.target_amount > 0 ? Math.min((journey.current_total / journey.target_amount) * 100, 100) : 0;

  const { data: components = [] } = useQuery<InvComponent[]>({
    queryKey: ['components', journey.id],
    queryFn: () => apiFetch<InvComponent[]>(`/components?journey_id=${journey.id}`),
    enabled: isExpanded,
  });

  const [compModalOpen, setCompModalOpen] = useState(false);
  const [editingComp, setEditingComp] = useState<InvComponent | null>(null);
  const [compForm, setCompForm] = useState<CompForm>(ZERO_COMP(userId));

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['components', journey.id] });
    qc.invalidateQueries({ queryKey: ['inv-journeys'] });
    qc.invalidateQueries({ queryKey: ['dashboard-v2'] });
    qc.invalidateQueries({ queryKey: ['plan'] });
  };

  const createComp = useMutation({
    mutationFn: (p: object) => apiFetch<InvComponent>('/components', { method: 'POST', body: JSON.stringify(p) }),
    onSuccess: () => { invalidate(); setCompModalOpen(false); },
  });
  const updateComp = useMutation({
    mutationFn: ({ id, ...p }: { id: number } & object) => apiFetch<InvComponent>(`/components/${id}`, { method: 'PATCH', body: JSON.stringify(p) }),
    onSuccess: () => { invalidate(); setCompModalOpen(false); },
  });
  const deleteComp = useMutation({
    mutationFn: (id: number) => apiFetch(`/components/${id}`, { method: 'DELETE' }),
    onSuccess: () => invalidate(),
  });

  const openAddComp = () => {
    setCompForm(ZERO_COMP(isAdmin ? (contributors[0]?.id ?? userId) : userId));
    setEditingComp(null);
    setCompModalOpen(true);
  };

  const openEditComp = (c: InvComponent) => {
    setCompForm({
      contributor_id: c.contributor_id,
      instrument_name: c.instrument_name,
      instrument_type: c.instrument_type,
      instrument_id: c.instrument_id ?? '',
      current_amount: c.current_amount,
      has_monthly_sip: c.monthly_sip > 0,
      monthly_sip: c.monthly_sip,
      start_date: c.start_date ?? '',
      maturity_date: c.maturity_date ?? '',
      nominee_applicable: c.nominee_applicable === 1,
      nominee_name: c.nominee_name ?? '',
      nominee_relationship: c.nominee_relationship ?? '',
    });
    setEditingComp(c);
    setCompModalOpen(true);
  };

  const saveComp = () => {
    const nominee_status = !compForm.nominee_applicable ? 'not_applicable' : compForm.nominee_name.trim() ? 'done' : 'not_done';
    const payload = {
      journey_id: journey.id,
      contributor_id: compForm.contributor_id,
      instrument_name: compForm.instrument_name,
      instrument_type: compForm.instrument_type,
      instrument_id: compForm.instrument_id || undefined,
      current_amount: compForm.current_amount,
      monthly_sip: compForm.has_monthly_sip ? compForm.monthly_sip : 0,
      start_date: compForm.start_date || undefined,
      maturity_date: compForm.maturity_date || undefined,
      nominee_applicable: compForm.nominee_applicable,
      nominee_status,
      nominee_name: compForm.nominee_name || undefined,
      nominee_relationship: compForm.nominee_relationship || undefined,
    };
    if (editingComp) {
      updateComp.mutate({ id: editingComp.id, ...payload });
    } else {
      createComp.mutate(payload);
    }
  };

  const handleDeleteComp = (c: InvComponent) => {
    if (!window.confirm(`Remove "${c.instrument_name}"?`)) return;
    deleteComp.mutate(c.id);
  };

  // Group components by contributor_id
  const byContributor = useMemo(() => {
    const map = new Map<number, InvComponent[]>();
    for (const c of components) {
      if (!map.has(c.contributor_id)) map.set(c.contributor_id, []);
      map.get(c.contributor_id)!.push(c);
    }
    return map;
  }, [components]);

  const compPending = createComp.isPending || updateComp.isPending;
  const compError = createComp.isError || updateComp.isError;

  return (
    <div className="bg-white rounded-xl shadow-[0_4px_12px_rgba(27,58,92,0.08)] border border-[#e0e3e5] overflow-hidden">
      {/* Accordion Header */}
      <div
        className="flex items-center gap-4 px-6 py-5 cursor-pointer hover:bg-[#f7f9fb] transition-colors"
        onClick={onToggle}
      >
        <div className="bg-[#1B3A5C]/8 p-2 rounded-lg text-[#1B3A5C]">
          <span className="material-symbols-outlined text-[20px]">{journey.journey_type === 'long' ? 'landscape' : 'star'}</span>
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <h3 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-lg font-semibold text-[#191c1e] truncate">{journey.name}</h3>
            <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-medium text-[#505f76] bg-[#f2f4f6] px-2 py-0.5 rounded border border-[#c3c6cf]/50 whitespace-nowrap">
              {journey.journey_type === 'long' ? 'Long-term' : 'Short-term'}
            </span>
            {journey.component_count === 0 && (
              <span className="text-xs font-semibold text-[#d97706] bg-[#d97706]/10 px-2 py-0.5 rounded flex items-center gap-1 whitespace-nowrap">
                <span className="material-symbols-outlined text-[13px]">warning</span>No components
              </span>
            )}
          </div>
          <div className="flex items-center gap-4">
            <div className="flex-1 bg-[#e6e8ea] h-1.5 rounded-full overflow-hidden">
              <div className="bg-[#1B3A5C] h-full rounded-full" style={{ width: `${pct}%` }} />
            </div>
            <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs text-[#73777f] whitespace-nowrap">
              {formatINR(journey.current_total)} / {formatINR(journey.target_amount)} · {pct.toFixed(0)}%
            </span>
          </div>
        </div>
        {isAdmin && (
          <div className="flex gap-1" onClick={e => e.stopPropagation()}>
            <button onClick={onEditJourney} className="text-[#73777f] hover:text-[#002444] p-1"><span className="material-symbols-outlined text-[18px]">edit</span></button>
            <button onClick={onDeleteJourney} className="text-[#73777f] hover:text-[#ba1a1a] p-1"><span className="material-symbols-outlined text-[18px]">delete</span></button>
          </div>
        )}
        <span className={`material-symbols-outlined text-[#73777f] transition-transform ${isExpanded ? 'rotate-180' : ''}`}>expand_more</span>
      </div>

      {/* Expanded Body */}
      {isExpanded && (
        <div className="border-t border-[#e0e3e5] px-6 py-5 flex flex-col gap-5 bg-[#f7f9fb]">
          {components.length === 0 ? (
            <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#73777f] text-center py-4">No components yet. Add one below.</p>
          ) : (
            contributors
              .filter(c => byContributor.has(c.id))
              .map(contrib => (
                <div key={contrib.id}>
                  <SectionLabel text={contrib.name} />
                  <div className="flex flex-col gap-3">
                    {(byContributor.get(contrib.id) ?? []).map(comp => {
                      const nomFlag = comp.nominee_applicable === 1 && comp.nominee_status === 'not_done';
                      return (
                        <div key={comp.id} className={`bg-white rounded-lg p-4 border ${nomFlag ? 'border-[#ba1a1a]/30' : 'border-[#e0e3e5]'} flex justify-between items-start`}>
                          <div className="flex flex-col gap-1">
                            <p style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-sm font-semibold text-[#191c1e]">{comp.instrument_name}</p>
                            <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs text-[#73777f]">{comp.instrument_type}{comp.instrument_id ? ` · ${comp.instrument_id}` : ''}</p>
                            <div className="flex flex-wrap gap-2 mt-1">
                              <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm font-medium text-[#191c1e]">{formatINR(comp.current_amount)}</span>
                              {comp.monthly_sip > 0 && (
                                <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-medium text-[#1B3A5C] bg-[#1B3A5C]/10 px-2 py-0.5 rounded">
                                  {formatINR(comp.monthly_sip)}/mo
                                </span>
                              )}
                              {nomFlag && <NomineeFlagBadge />}
                              {comp.maturity_date && <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs text-[#505f76] bg-[#f2f4f6] px-2 py-0.5 rounded">Matures: {comp.maturity_date}</span>}
                            </div>
                          </div>
                          {(isAdmin || comp.contributor_id === userId) && (
                            <div className="flex gap-1 ml-2">
                              <button onClick={() => openEditComp(comp)} className="text-[#73777f] hover:text-[#002444] p-1"><span className="material-symbols-outlined text-[16px]">edit</span></button>
                              <button onClick={() => handleDeleteComp(comp)} className="text-[#73777f] hover:text-[#ba1a1a] p-1"><span className="material-symbols-outlined text-[16px]">delete</span></button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
          )}
          <button onClick={openAddComp} style={{ fontFamily: "'Inter', sans-serif" }}
            className="flex items-center justify-center gap-2 border border-dashed border-[#1B3A5C]/40 text-[#1B3A5C] py-3 rounded-lg text-sm font-medium hover:bg-[#1B3A5C]/5 transition-colors">
            <span className="material-symbols-outlined text-[18px]">add</span>
            Add Component
          </button>
        </div>
      )}

      {compModalOpen && (
        <InvComponentModal form={compForm} setForm={setCompForm}
          isEdit={editingComp !== null} journeyName={journey.name}
          contributors={contributors} isAdmin={isAdmin}
          isPending={compPending} isError={compError}
          onSave={saveComp} onClose={() => { setCompModalOpen(false); createComp.reset(); updateComp.reset(); }} />
      )}
    </div>
  );
}

// ── Add / Edit Journey Modal ───────────────────────────────────────────────────

function JourneyModal({ form, setForm, isEdit, contributors, isPending, isError, onSave, onClose }: {
  form: JourneyForm; setForm: Dispatch<SetStateAction<JourneyForm>>;
  isEdit: boolean; contributors: Contributor[];
  isPending: boolean; isError: boolean; onSave: () => void; onClose: () => void;
}) {
  const toggleContributor = (id: number) => {
    setForm(p => ({
      ...p,
      contributor_ids: p.contributor_ids.includes(id) ? p.contributor_ids.filter(x => x !== id) : [...p.contributor_ids, id],
    }));
  };
  return (
    <ModalWrap title={isEdit ? 'Edit Journey' : 'Add Journey'} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">Journey Name *</label>
          <input type="text" placeholder="e.g. Retirement" value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} style={{ fontFamily: "'Inter', sans-serif" }} className={inputCls()} />
        </div>
        <div className="flex gap-3">
          <div className="flex-1 flex flex-col gap-1">
            <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">Target Amount (₹) *</label>
            <input type="number" min={0} value={form.target_amount} onChange={e => setForm(p => ({ ...p, target_amount: Number(e.target.value) }))} style={{ fontFamily: "'Inter', sans-serif" }} className={inputCls()} />
          </div>
          <div className="flex-1 flex flex-col gap-1">
            <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">Type *</label>
            <select value={form.journey_type} onChange={e => setForm(p => ({ ...p, journey_type: e.target.value as 'long' | 'short' }))} style={{ fontFamily: "'Inter', sans-serif" }} className={inputCls()}>
              <option value="long">Long-term</option>
              <option value="short">Short-term</option>
            </select>
          </div>
        </div>
        {!isEdit && (
          <div className="flex flex-col gap-2">
            <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">Contributors *</label>
            <div className="flex flex-col gap-2">
              {contributors.map(c => (
                <label key={c.id} className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={form.contributor_ids.includes(c.id)} onChange={() => toggleContributor(c.id)} className="w-4 h-4 accent-[#1B3A5C]" />
                  <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#191c1e]">{c.name}</span>
                </label>
              ))}
            </div>
          </div>
        )}
      </div>
      {isError && <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#ba1a1a]">Failed to save.</p>}
      <ModalActions onSave={onSave} onClose={onClose} isPending={isPending} saveLabel={isEdit ? 'Save Changes' : 'Add Journey'}
        disabled={!form.name.trim() || form.target_amount <= 0 || (!isEdit && form.contributor_ids.length === 0)} />
    </ModalWrap>
  );
}

// ── Main Component ─────────────────────────────────────────────────────────────

export default function Investments() {
  const { user, isAdmin } = useAuth();
  const qc = useQueryClient();

  const [activeTab, setActiveTab] = useState<Tab>('ef');
  const [expandedJourneyId, setExpandedJourneyId] = useState<number | null>(null);

  // EF state
  const [efConfigOpen, setEfConfigOpen] = useState(false);
  const [efConfigForm, setEfConfigForm] = useState<EFConfigForm>({ target_months: 6, monthly_expenses: 0 });
  const [efCompOpen, setEfCompOpen] = useState(false);
  const [efCompEditing, setEfCompEditing] = useState<EFComponent | null>(null);
  const [efCompForm, setEfCompForm] = useState<EFCompForm>({ contributor_id: user?.id ?? 0, instrument_type: 'savings_account', institution_name: '', current_amount: 0, has_maturity_amount: false, maturity_amount: 0, maturity_date: '', nominee_applicable: false, nominee_name: '', nominee_relationship: '' });

  // Life insurance state
  const [liModalOpen, setLiModalOpen] = useState(false);
  const [liEditingId, setLiEditingId] = useState<number | null>(null);
  const [liForm, setLiForm] = useState<LIForm>(ZERO_LI);

  // Health insurance state
  const [hiModalOpen, setHiModalOpen] = useState(false);
  const [hiEditingId, setHiEditingId] = useState<number | null>(null);
  const [hiForm, setHiForm] = useState<HIForm>(ZERO_HI(user?.id ?? 0));

  // Journey state
  const [journeyModalOpen, setJourneyModalOpen] = useState(false);
  const [journeyEditing, setJourneyEditing] = useState<InvJourney | null>(null);
  const [journeyForm, setJourneyForm] = useState<JourneyForm>({ name: '', target_amount: 0, journey_type: 'long', contributor_ids: [] });

  // ── Queries ──────────────────────────────────────────────────────────────────
  const { data: ef } = useQuery<EmergencyFund>({ queryKey: ['emergency-fund'], queryFn: () => apiFetch<EmergencyFund>('/emergency-fund') });
  const { data: efComponents = [] } = useQuery<EFComponent[]>({ queryKey: ['ef-components'], queryFn: () => apiFetch<EFComponent[]>('/ef-components') });
  const { data: lifePolicies = [] } = useQuery<LifePolicy[]>({ queryKey: ['life-insurance'], queryFn: () => apiFetch<LifePolicy[]>('/life-insurance') });
  const { data: healthPolicies = [] } = useQuery<HealthPolicy[]>({ queryKey: ['health-insurance'], queryFn: () => apiFetch<HealthPolicy[]>('/health-insurance') });
  const { data: journeys = [] } = useQuery<InvJourney[]>({ queryKey: ['inv-journeys'], queryFn: () => apiFetch<InvJourney[]>('/journeys/dashboard') });
  const { data: contributors = [] } = useQuery<Contributor[]>({ queryKey: ['contributors'], queryFn: () => apiFetch<Contributor[]>('/contributors') });

  const invalidateDash = () => qc.invalidateQueries({ queryKey: ['dashboard-v2'] });

  // ── Health status ─────────────────────────────────────────────────────────────
  const efCurrentAmount = efComponents.reduce((s, c) => s + c.current_amount, 0);
  const efTarget = ef?.target_amount ?? 0;
  const efHasExpiringFD = efComponents.some(c => c.instrument_type === 'fd' && c.maturity_date && daysUntil(c.maturity_date) <= 90);
  const efHealth: HealthStatus = efComponents.length === 0 ? 'missing' : efCurrentAmount >= efTarget && !efHasExpiringFD ? 'healthy' : 'incomplete';

  const liHealth: HealthStatus = lifePolicies.length === 0 ? 'missing' : 'healthy';

  const hiRenewingSoon = healthPolicies.some(p => p.renewal_date && daysUntil(p.renewal_date) <= 30);
  const hiHealth: HealthStatus = healthPolicies.length === 0 ? 'missing' : hiRenewingSoon ? 'incomplete' : 'healthy';

  const invHealth: HealthStatus = journeys.length === 0 ? 'missing' : journeys.some(j => j.component_count === 0) ? 'incomplete' : 'healthy';

  // ── EF mutations ──────────────────────────────────────────────────────────────
  const efConfigMutation = useMutation({
    mutationFn: (p: EFConfigForm) => apiFetch<EmergencyFund>('/emergency-fund', { method: 'PUT', body: JSON.stringify(p) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['emergency-fund'] }); invalidateDash(); setEfConfigOpen(false); },
  });

  const efCompCreate = useMutation({
    mutationFn: (p: object) => apiFetch<EFComponent>('/ef-components', { method: 'POST', body: JSON.stringify(p) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['ef-components'] }); qc.invalidateQueries({ queryKey: ['emergency-fund'] }); invalidateDash(); setEfCompOpen(false); },
  });
  const efCompUpdate = useMutation({
    mutationFn: ({ id, ...p }: { id: number } & object) => apiFetch<EFComponent>(`/ef-components/${id}`, { method: 'PATCH', body: JSON.stringify(p) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['ef-components'] }); qc.invalidateQueries({ queryKey: ['emergency-fund'] }); invalidateDash(); setEfCompOpen(false); },
  });
  const efCompDelete = useMutation({
    mutationFn: (id: number) => apiFetch(`/ef-components/${id}`, { method: 'DELETE' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['ef-components'] }); qc.invalidateQueries({ queryKey: ['emergency-fund'] }); invalidateDash(); },
  });

  const openEFCompAdd = () => {
    setEfCompForm({ contributor_id: isAdmin ? (contributors[0]?.id ?? user?.id ?? 0) : (user?.id ?? 0), instrument_type: 'savings_account', institution_name: '', current_amount: 0, has_maturity_amount: false, maturity_amount: 0, maturity_date: '', nominee_applicable: false, nominee_name: '', nominee_relationship: '' });
    setEfCompEditing(null);
    setEfCompOpen(true);
  };
  const openEFCompEdit = (c: EFComponent) => {
    setEfCompForm({ contributor_id: c.contributor_id, instrument_type: c.instrument_type, institution_name: c.institution_name ?? '', current_amount: c.current_amount, has_maturity_amount: (c.maturity_amount ?? 0) > 0, maturity_amount: c.maturity_amount ?? 0, maturity_date: c.maturity_date ?? '', nominee_applicable: c.nominee_applicable === 1, nominee_name: c.nominee_name ?? '', nominee_relationship: c.nominee_relationship ?? '' });
    setEfCompEditing(c);
    setEfCompOpen(true);
  };
  const saveEFComp = () => {
    const payload = { contributor_id: efCompForm.contributor_id, instrument_type: efCompForm.instrument_type, institution_name: efCompForm.institution_name || undefined, current_amount: efCompForm.current_amount, maturity_amount: efCompForm.has_maturity_amount ? efCompForm.maturity_amount : undefined, maturity_date: efCompForm.maturity_date || undefined, nominee_applicable: efCompForm.nominee_applicable, nominee_name: efCompForm.nominee_name || undefined, nominee_relationship: efCompForm.nominee_relationship || undefined };
    if (efCompEditing) { efCompUpdate.mutate({ id: efCompEditing.id, ...payload }); }
    else { efCompCreate.mutate(payload); }
  };

  // ── Life Insurance mutations ───────────────────────────────────────────────────
  const liCreate = useMutation({
    mutationFn: (p: object) => apiFetch<LifePolicy>('/life-insurance', { method: 'POST', body: JSON.stringify(p) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['life-insurance'] }); invalidateDash(); setLiModalOpen(false); },
  });
  const liUpdate = useMutation({
    mutationFn: ({ id, ...p }: { id: number } & object) => apiFetch<LifePolicy>(`/life-insurance/${id}`, { method: 'PATCH', body: JSON.stringify(p) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['life-insurance'] }); invalidateDash(); setLiModalOpen(false); },
  });
  const liDelete = useMutation({
    mutationFn: (id: number) => apiFetch(`/life-insurance/${id}`, { method: 'DELETE' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['life-insurance'] }); invalidateDash(); },
  });

  const openLIAdd = () => { setLiForm({ ...ZERO_LI, contributor_id: isAdmin ? (contributors[0]?.id ?? 0) : (user?.id ?? 0) }); setLiEditingId(null); setLiModalOpen(true); };
  const openLIEdit = (p: LifePolicy) => { setLiForm({ contributor_id: p.contributor_id, policy_name: p.policy_name, insurer: p.insurer ?? '', sum_assured: p.sum_assured, annual_premium: p.annual_premium, premium_frequency: p.premium_frequency, start_date: p.start_date ?? '', maturity_date: p.maturity_date ?? '', nominee_name: p.nominee_name ?? '', nominee_relationship: p.nominee_relationship ?? '' }); setLiEditingId(p.id); setLiModalOpen(true); };
  const saveLI = () => {
    const base = { policy_name: liForm.policy_name, insurer: liForm.insurer || undefined, sum_assured: liForm.sum_assured, annual_premium: liForm.annual_premium, premium_frequency: liForm.premium_frequency, start_date: liForm.start_date || undefined, maturity_date: liForm.maturity_date || undefined, nominee_name: liForm.nominee_name || undefined, nominee_relationship: liForm.nominee_relationship || undefined };
    if (liEditingId !== null) { liUpdate.mutate({ id: liEditingId, ...base }); }
    else { liCreate.mutate({ contributor_id: liForm.contributor_id, ...base }); }
  };

  // ── Health Insurance mutations ─────────────────────────────────────────────────
  const hiCreate = useMutation({
    mutationFn: (p: object) => apiFetch<HealthPolicy>('/health-insurance', { method: 'POST', body: JSON.stringify(p) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['health-insurance'] }); invalidateDash(); setHiModalOpen(false); },
  });
  const hiUpdate = useMutation({
    mutationFn: ({ id, ...p }: { id: number } & object) => apiFetch<HealthPolicy>(`/health-insurance/${id}`, { method: 'PATCH', body: JSON.stringify(p) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['health-insurance'] }); invalidateDash(); setHiModalOpen(false); },
  });
  const hiDelete = useMutation({
    mutationFn: (id: number) => apiFetch(`/health-insurance/${id}`, { method: 'DELETE' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['health-insurance'] }); invalidateDash(); },
  });

  const openHIAdd = () => { setHiForm(ZERO_HI(isAdmin ? (contributors[0]?.id ?? user?.id ?? 0) : (user?.id ?? 0))); setHiEditingId(null); setHiModalOpen(true); };
  const openHIEdit = (p: HealthPolicy) => { setHiForm({ contributor_id: p.contributor_id, policy_name: p.policy_name ?? '', insurer: p.insurer ?? '', sum_assured: p.sum_assured, annual_premium: p.annual_premium, renewal_date: p.renewal_date ?? '', members_input: p.members.join(', ') }); setHiEditingId(p.id); setHiModalOpen(true); };
  const saveHI = () => {
    const members = hiForm.members_input.split(',').map(m => m.trim()).filter(Boolean);
    const base = { policy_name: hiForm.policy_name || undefined, insurer: hiForm.insurer || undefined, sum_assured: hiForm.sum_assured, annual_premium: hiForm.annual_premium, renewal_date: hiForm.renewal_date || undefined, members };
    if (hiEditingId !== null) { hiUpdate.mutate({ id: hiEditingId, ...base }); }
    else { hiCreate.mutate({ contributor_id: hiForm.contributor_id, ...base }); }
  };

  // ── Journey mutations ──────────────────────────────────────────────────────────
  const journeyCreate = useMutation({
    mutationFn: (p: object) => apiFetch('/journeys', { method: 'POST', body: JSON.stringify(p) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['inv-journeys'] }); invalidateDash(); setJourneyModalOpen(false); },
  });
  const journeyUpdate = useMutation({
    mutationFn: ({ id, ...p }: { id: number } & Record<string, unknown>) => apiFetch(`/journeys/${id}`, { method: 'PATCH', body: JSON.stringify(p) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['inv-journeys'] }); invalidateDash(); setJourneyModalOpen(false); },
  });
  const journeyDelete = useMutation({
    mutationFn: (id: number) => apiFetch(`/journeys/${id}`, { method: 'DELETE' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['inv-journeys'] }); invalidateDash(); },
  });

  const openAddJourney = () => { setJourneyForm({ name: '', target_amount: 0, journey_type: 'long', contributor_ids: contributors.map(c => c.id) }); setJourneyEditing(null); setJourneyModalOpen(true); };
  const openEditJourney = (j: InvJourney) => { setJourneyForm({ name: j.name, target_amount: j.target_amount, journey_type: j.journey_type, contributor_ids: [] }); setJourneyEditing(j); setJourneyModalOpen(true); };
  const saveJourney = () => {
    if (journeyEditing) { journeyUpdate.mutate({ id: journeyEditing.id, name: journeyForm.name, target_amount: journeyForm.target_amount, journey_type: journeyForm.journey_type }); }
    else { journeyCreate.mutate({ name: journeyForm.name, target_amount: journeyForm.target_amount, journey_type: journeyForm.journey_type, contributor_ids: journeyForm.contributor_ids }); }
  };
  const handleDeleteJourney = (j: InvJourney) => {
    if (!window.confirm(`Delete journey "${j.name}"? All its components will also be deleted.`)) return;
    journeyDelete.mutate(j.id);
  };

  // ── Grouped data ──────────────────────────────────────────────────────────────
  const lifePoliciesByContributor = useMemo(() => {
    const map = new Map<string, LifePolicy[]>();
    for (const p of lifePolicies) {
      const name = p.contributor_name ?? 'Unknown';
      if (!map.has(name)) map.set(name, []);
      map.get(name)!.push(p);
    }
    return map;
  }, [lifePolicies]);

  const healthPoliciesByContributor = useMemo(() => {
    const map = new Map<string, HealthPolicy[]>();
    for (const p of healthPolicies) {
      if (!map.has(p.contributor_name)) map.set(p.contributor_name, []);
      map.get(p.contributor_name)!.push(p);
    }
    return map;
  }, [healthPolicies]);

  const efByContributor = useMemo(() => {
    const map = new Map<string, EFComponent[]>();
    for (const c of efComponents) {
      if (!map.has(c.contributor_name)) map.set(c.contributor_name, []);
      map.get(c.contributor_name)!.push(c);
    }
    return map;
  }, [efComponents]);

  // ── Tab bar ───────────────────────────────────────────────────────────────────
  const TABS: { key: Tab; label: string; health: HealthStatus }[] = [
    { key: 'ef', label: 'Emergency Fund', health: efHealth },
    { key: 'life', label: 'Life Insurance', health: liHealth },
    { key: 'health', label: 'Health Insurance', health: hiHealth },
    { key: 'investments', label: 'Investments', health: invHealth },
  ];

  const efProgress = efTarget > 0 ? Math.min((efCurrentAmount / efTarget) * 100, 100) : 0;

  const efCompPending = efCompCreate.isPending || efCompUpdate.isPending;
  const efCompError = efCompCreate.isError || efCompUpdate.isError;
  const liPending = liCreate.isPending || liUpdate.isPending;
  const liError = liCreate.isError || liUpdate.isError;
  const hiPending = hiCreate.isPending || hiUpdate.isPending;
  const hiError = hiCreate.isError || hiUpdate.isError;
  const journeyPending = journeyCreate.isPending || journeyUpdate.isPending;
  const journeyError = journeyCreate.isError || journeyUpdate.isError;

  return (
    <div className="bg-[#f7f9fb] min-h-screen">
      <main className="w-full max-w-[1200px] mx-auto px-6 py-12 flex flex-col gap-8">

        <header className="flex flex-col gap-2">
          <h1 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-4xl font-bold text-[#002444]">Investments</h1>
          <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-lg text-[#43474e]">Am I protected and building wealth?</p>
        </header>

        {/* Tab Bar */}
        <div className="flex overflow-x-auto border-b border-[#e0e3e5] gap-1">
          {TABS.map(tab => (
            <button key={tab.key} onClick={() => setActiveTab(tab.key)}
              style={{ fontFamily: "'Inter', sans-serif" }}
              className={[
                'flex items-center gap-2 px-5 py-3 text-sm font-medium whitespace-nowrap border-b-2 transition-colors',
                activeTab === tab.key
                  ? 'border-[#1B3A5C] text-[#1B3A5C]'
                  : 'border-transparent text-[#73777f] hover:text-[#191c1e]',
              ].join(' ')}>
              <HealthIcon status={tab.health} />
              {tab.label}
            </button>
          ))}
        </div>

        {/* ── Emergency Fund Tab ── */}
        {activeTab === 'ef' && (
          <div className="flex flex-col gap-6">
            {/* EF Summary */}
            <div className="bg-white rounded-xl p-6 shadow-[0_4px_12px_rgba(27,58,92,0.12)] border border-[#e0e3e5]">
              <div className="flex justify-between items-start mb-5">
                <div>
                  <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#73777f] mb-1">Total Balance</p>
                  <p style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-3xl font-semibold text-[#191c1e]">{formatINR(efCurrentAmount)}</p>
                </div>
                <div className="flex items-center gap-3">
                  <div className={['flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded', efHealth === 'healthy' ? 'bg-[#16a34a]/10 text-[#16a34a]' : efHealth === 'incomplete' ? 'bg-[#d97706]/10 text-[#d97706]' : 'bg-[#ba1a1a]/10 text-[#ba1a1a]'].join(' ')}>
                    <HealthIcon status={efHealth} />
                    {efHealth === 'healthy' ? 'Healthy' : efHealth === 'incomplete' ? 'Building Up' : 'Not Set Up'}
                  </div>
                  {isAdmin && (
                    <button onClick={() => { if (ef) { setEfConfigForm({ target_months: ef.target_months, monthly_expenses: ef.monthly_expenses }); } setEfConfigOpen(true); }}
                      className="flex items-center gap-1 text-xs text-[#43474e] border border-[#c3c6cf] px-3 py-1.5 rounded-lg hover:bg-[#f2f4f6] transition-colors" style={{ fontFamily: "'Inter', sans-serif" }}>
                      <span className="material-symbols-outlined text-[15px]">settings</span>
                      Configure Target
                    </button>
                  )}
                </div>
              </div>
              <div className="flex justify-between items-center text-sm mb-2" style={{ fontFamily: "'Inter', sans-serif" }}>
                <span className="text-[#73777f]">Target</span>
                <span className="text-[#191c1e] font-medium">{formatINR(efTarget)}</span>
              </div>
              <div className="w-full bg-[#e6e8ea] h-2 rounded-full overflow-hidden">
                <div className="bg-[#16a34a] h-full rounded-full transition-all" style={{ width: `${efProgress}%` }} />
              </div>
              {ef && <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs text-[#73777f] mt-2">Target based on {ef.target_months} months × {formatINR(ef.monthly_expenses)} expenses</p>}
            </div>

            {/* EF Components */}
            <div className="flex flex-col gap-4">
              <div className="flex justify-between items-center">
                <h2 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-xl font-semibold text-[#191c1e]">Components</h2>
                <button onClick={openEFCompAdd} style={{ fontFamily: "'Inter', sans-serif" }}
                  className="flex items-center gap-2 bg-[#1B3A5C] text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-[#002444] transition-colors">
                  <span className="material-symbols-outlined text-[18px]">add</span>
                  Add Component
                </button>
              </div>

              {efComponents.length === 0 ? (
                <div className="bg-white rounded-xl p-10 border border-[#e0e3e5] text-center shadow-[0_4px_12px_rgba(27,58,92,0.08)]">
                  <span className="material-symbols-outlined text-[#c3c6cf] text-[40px] block mb-3">savings</span>
                  <p style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-lg font-semibold text-[#191c1e] mb-1">No components added</p>
                  <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#73777f]">Add your savings accounts, FDs, and liquid MFs that form your emergency fund.</p>
                </div>
              ) : (
                Array.from(efByContributor.entries()).map(([name, comps]) => (
                  <div key={name}>
                    <SectionLabel text={name} />
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {comps.map(c => (
                        <EFComponentCard key={c.id} comp={c}
                          canEdit={isAdmin || c.contributor_id === user?.id}
                          onEdit={() => openEFCompEdit(c)}
                          onDelete={() => { if (window.confirm('Remove this component?')) efCompDelete.mutate(c.id); }} />
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ── Life Insurance Tab ── */}
        {activeTab === 'life' && (
          <div className="flex flex-col gap-4">
            <div className="flex justify-between items-center">
              <h2 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-2xl font-semibold text-[#002444]">Life Insurance</h2>
              <button onClick={openLIAdd} style={{ fontFamily: "'Inter', sans-serif" }}
                className="flex items-center gap-2 bg-[#1B3A5C] text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-[#002444] transition-colors">
                <span className="material-symbols-outlined text-[18px]">add</span>
                Add Policy
              </button>
            </div>
            {lifePolicies.length === 0 ? (
              <div className="bg-white rounded-xl p-12 border border-[#e0e3e5] text-center shadow-[0_4px_12px_rgba(27,58,92,0.08)] flex flex-col items-center gap-4">
                <span className="material-symbols-outlined text-[#c3c6cf] text-[48px]">policy</span>
                <p style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-xl font-semibold text-[#191c1e]">No life insurance policies</p>
                <button onClick={openLIAdd} style={{ fontFamily: "'Inter', sans-serif" }}
                  className="bg-[#1B3A5C] text-white px-6 py-3 rounded-lg text-sm font-medium hover:bg-[#002444] transition-colors">Add Policy</button>
              </div>
            ) : isAdmin ? (
              <div className="flex flex-col gap-6">
                {Array.from(lifePoliciesByContributor.entries()).map(([name, policies]) => (
                  <div key={name}>
                    <SectionLabel text={name} />
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {policies.map(p => (
                        <LIPolicyCard key={p.id} policy={p} canEdit={true} onEdit={() => openLIEdit(p)} onDelete={() => { if (window.confirm('Remove this policy?')) liDelete.mutate(p.id); }} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {lifePolicies.map(p => (
                  <LIPolicyCard key={p.id} policy={p} canEdit={p.contributor_id === user?.id} onEdit={() => openLIEdit(p)} onDelete={() => { if (window.confirm('Remove this policy?')) liDelete.mutate(p.id); }} />
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── Health Insurance Tab ── */}
        {activeTab === 'health' && (
          <div className="flex flex-col gap-4">
            <div className="flex justify-between items-center">
              <h2 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-2xl font-semibold text-[#002444]">Health Insurance</h2>
              <button onClick={openHIAdd} style={{ fontFamily: "'Inter', sans-serif" }}
                className="flex items-center gap-2 bg-[#1B3A5C] text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-[#002444] transition-colors">
                <span className="material-symbols-outlined text-[18px]">add</span>
                Add Policy
              </button>
            </div>
            {healthPolicies.length === 0 ? (
              <div className="bg-white rounded-xl p-12 border border-[#e0e3e5] text-center shadow-[0_4px_12px_rgba(27,58,92,0.08)] flex flex-col items-center gap-4">
                <span className="material-symbols-outlined text-[#c3c6cf] text-[48px]">health_and_safety</span>
                <p style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-xl font-semibold text-[#191c1e]">No health insurance policies</p>
                <button onClick={openHIAdd} style={{ fontFamily: "'Inter', sans-serif" }}
                  className="bg-[#1B3A5C] text-white px-6 py-3 rounded-lg text-sm font-medium hover:bg-[#002444] transition-colors">Add Policy</button>
              </div>
            ) : isAdmin ? (
              <div className="flex flex-col gap-6">
                {Array.from(healthPoliciesByContributor.entries()).map(([name, policies]) => (
                  <div key={name}>
                    <SectionLabel text={name} />
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {policies.map(p => (
                        <HIPolicyCard key={p.id} policy={p} canEdit={true} onEdit={() => openHIEdit(p)} onDelete={() => { if (window.confirm('Remove this policy?')) hiDelete.mutate(p.id); }} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {healthPolicies.map(p => (
                  <HIPolicyCard key={p.id} policy={p} canEdit={p.contributor_id === user?.id} onEdit={() => openHIEdit(p)} onDelete={() => { if (window.confirm('Remove this policy?')) hiDelete.mutate(p.id); }} />
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── Investments Tab ── */}
        {activeTab === 'investments' && (
          <div className="flex flex-col gap-4">
            <div className="flex justify-between items-center">
              <h2 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-2xl font-semibold text-[#002444]">Journeys</h2>
              {isAdmin && (
                <button onClick={openAddJourney} style={{ fontFamily: "'Inter', sans-serif" }}
                  className="flex items-center gap-2 border border-[#002444] text-[#002444] px-4 py-2 rounded-lg text-sm font-medium hover:bg-[#002444]/5 transition-colors">
                  <span className="material-symbols-outlined text-[18px]">add</span>
                  Add Journey
                </button>
              )}
            </div>

            {journeys.length === 0 ? (
              <div className="bg-white rounded-xl p-12 border border-[#e0e3e5] text-center shadow-[0_4px_12px_rgba(27,58,92,0.08)] flex flex-col items-center gap-4">
                <span className="material-symbols-outlined text-[#c3c6cf] text-[48px]">savings</span>
                <p style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-xl font-semibold text-[#191c1e]">No investment journeys</p>
                <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#73777f]">Create a journey to start tracking your investments.</p>
                {isAdmin && (
                  <button onClick={openAddJourney} style={{ fontFamily: "'Inter', sans-serif" }}
                    className="bg-[#1B3A5C] text-white px-6 py-3 rounded-lg text-sm font-medium hover:bg-[#002444] transition-colors">
                    Add Journey
                  </button>
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {journeys.map(journey => (
                  <JourneyAccordionItem
                    key={journey.id}
                    journey={journey}
                    isExpanded={expandedJourneyId === journey.id}
                    onToggle={() => setExpandedJourneyId(expandedJourneyId === journey.id ? null : journey.id)}
                    contributors={contributors}
                    isAdmin={isAdmin}
                    userId={user?.id ?? 0}
                    onEditJourney={() => openEditJourney(journey)}
                    onDeleteJourney={() => handleDeleteJourney(journey)}
                  />
                ))}
              </div>
            )}
          </div>
        )}

      </main>

      <footer className="bg-[#f2f4f6] border-t border-[#c3c6cf] mt-auto">
        <div className="w-full max-w-[1200px] mx-auto px-8 py-12 flex flex-col md:flex-row justify-between items-center gap-6">
          <div style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-2xl font-semibold text-[#002444]">Money Journey v2</div>
          <nav className="flex gap-6 flex-wrap justify-center">
            {['Support', 'Privacy Policy', 'Terms of Service', 'Security'].map(label => (
              <span key={label} style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">{label}</span>
            ))}
          </nav>
          <div style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#191c1e]">© 2024 Money Journey v2. All rights reserved.</div>
        </div>
      </footer>

      {/* Modals */}
      {efConfigOpen && (
        <EFConfigModal form={efConfigForm} setForm={setEfConfigForm}
          isPending={efConfigMutation.isPending} isError={efConfigMutation.isError}
          onSave={() => efConfigMutation.mutate(efConfigForm)} onClose={() => setEfConfigOpen(false)} />
      )}
      {efCompOpen && (
        <EFComponentModal form={efCompForm} setForm={setEfCompForm}
          isEdit={efCompEditing !== null} contributors={contributors} isAdmin={isAdmin}
          isPending={efCompPending} isError={efCompError}
          onSave={saveEFComp} onClose={() => { setEfCompOpen(false); efCompCreate.reset(); efCompUpdate.reset(); }} />
      )}
      {liModalOpen && (
        <LifeInsuranceModal form={liForm} setForm={setLiForm}
          isEdit={liEditingId !== null} contributors={contributors} isAdmin={isAdmin}
          isPending={liPending} isError={liError}
          onSave={saveLI} onClose={() => { setLiModalOpen(false); liCreate.reset(); liUpdate.reset(); }} />
      )}
      {hiModalOpen && (
        <HIModal form={hiForm} setForm={setHiForm}
          isEdit={hiEditingId !== null} contributors={contributors} isAdmin={isAdmin}
          isPending={hiPending} isError={hiError}
          onSave={saveHI} onClose={() => { setHiModalOpen(false); hiCreate.reset(); hiUpdate.reset(); }} />
      )}
      {journeyModalOpen && (
        <JourneyModal form={journeyForm} setForm={setJourneyForm}
          isEdit={journeyEditing !== null} contributors={contributors}
          isPending={journeyPending} isError={journeyError}
          onSave={saveJourney} onClose={() => { setJourneyModalOpen(false); journeyCreate.reset(); journeyUpdate.reset(); }} />
      )}
    </div>
  );
}
