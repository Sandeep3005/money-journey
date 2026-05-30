import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch } from '../lib/api';

type LoanType = 'home_loan' | 'personal_loan' | 'car_loan' | 'education_loan' | 'gold_loan' | 'credit_card' | 'other';

interface Loan {
  id: number;
  name: string;
  loan_type: LoanType;
  lender: string | null;
  principal_amount: number;
  outstanding_amount: number;
  emi_amount: number;
  interest_rate: number | null;
  months_remaining: number | null;
  emi_date: number | null;
  contributor_id: number;
  contributor_name: string;
}

interface Contributor {
  id: number;
  name: string;
  role: 'admin' | 'contributor';
}

interface LoanFormState {
  name: string;
  loan_type: LoanType;
  lender: string;
  principal_amount: number;
  outstanding_amount: number;
  emi_amount: number;
  interest_rate: number | '';
  months_remaining: number | '';
  emi_date: number | '';
  contributor_id: number;
}

const LOAN_TYPES: { value: LoanType; label: string; emoji: string }[] = [
  { value: 'home_loan', label: 'Home Loan', emoji: '🏠' },
  { value: 'personal_loan', label: 'Personal Loan', emoji: '💼' },
  { value: 'car_loan', label: 'Car Loan', emoji: '🚗' },
  { value: 'education_loan', label: 'Education Loan', emoji: '📚' },
  { value: 'gold_loan', label: 'Gold Loan', emoji: '🪙' },
  { value: 'credit_card', label: 'Credit Card', emoji: '💳' },
  { value: 'other', label: 'Other', emoji: '📋' },
];

const LOAN_META = Object.fromEntries(LOAN_TYPES.map((t) => [t.value, t])) as Record<
  LoanType,
  { value: LoanType; label: string; emoji: string }
>;

function formatINR(value: number): string {
  return '₹' + value.toLocaleString('en-IN');
}


function emptyForm(defaultContributorId: number): LoanFormState {
  return {
    name: '',
    loan_type: 'home_loan',
    lender: '',
    principal_amount: 0,
    outstanding_amount: 0,
    emi_amount: 0,
    interest_rate: '',
    months_remaining: '',
    emi_date: '',
    contributor_id: defaultContributorId,
  };
}

function loanToForm(loan: Loan): LoanFormState {
  return {
    name: loan.name,
    loan_type: loan.loan_type,
    lender: loan.lender ?? '',
    principal_amount: loan.principal_amount,
    outstanding_amount: loan.outstanding_amount,
    emi_amount: loan.emi_amount,
    interest_rate: loan.interest_rate ?? '',
    months_remaining: loan.months_remaining ?? '',
    emi_date: loan.emi_date ?? '',
    contributor_id: loan.contributor_id,
  };
}

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] ?? s[v] ?? s[0]);
}

// ── Loan Card ──────────────────────────────────────────────────────────────────

interface LoanCardProps {
  loan: Loan;
  canEdit: boolean;
  onEdit: () => void;
  onDelete: () => void;
}

function LoanCard({ loan, canEdit, onEdit, onDelete }: LoanCardProps) {
  const meta = LOAN_META[loan.loan_type];
  const pct =
    loan.principal_amount > 0
      ? Math.min(100, Math.max(0, ((loan.principal_amount - loan.outstanding_amount) / loan.principal_amount) * 100))
      : 0;

  // Reducing-balance breakdown for the current month
  const emiBreakdown = (() => {
    if (!loan.interest_rate || loan.interest_rate <= 0 || loan.outstanding_amount <= 0) return null;
    const interest = loan.outstanding_amount * (loan.interest_rate / 100 / 12);
    const principal = Math.max(0, loan.emi_amount - interest);
    return { interest, principal };
  })();

  return (
    <div className="bg-white rounded-xl shadow-[0_4px_12px_rgba(27,58,92,0.12)] p-6 border border-[#c3c6cf]/30 flex flex-col gap-6">
      {/* Header */}
      <div className="flex justify-between items-start">
        <div>
          <h3 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-2xl font-semibold text-[#191c1e] mb-1">
            {loan.name}
          </h3>
          <span style={{ fontFamily: "'Inter', sans-serif" }} className="inline-block bg-[#f2f4f6] text-sm text-[#43474e] px-2 py-0.5 rounded border border-[#c3c6cf]/50">
            {meta.emoji} {meta.label}
          </span>
        </div>
        <div className="flex items-start gap-2">
          <div className="text-right">
            <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#43474e] uppercase mb-1">
              Outstanding
            </p>
            <p style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-2xl font-semibold text-[#002444]">
              {formatINR(loan.outstanding_amount)}
            </p>
          </div>
          {canEdit && (
            <div className="flex flex-col gap-0.5 mt-1">
              <button onClick={onEdit} aria-label="Edit loan" className="text-[#43474e] hover:text-[#002444] transition-colors p-1">
                <span className="material-symbols-outlined text-[20px]">edit</span>
              </button>
              <button onClick={onDelete} aria-label="Delete loan" className="text-[#43474e] hover:text-[#ba1a1a] transition-colors p-1">
                <span className="material-symbols-outlined text-[20px]">delete</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Detail grid */}
      <div className="grid grid-cols-2 gap-4 flex-grow">
        <div>
          <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#43474e] uppercase mb-1">EMI</p>
          <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-base font-medium text-[#191c1e]">{formatINR(loan.emi_amount)}/month</p>
        </div>
        <div>
          <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#43474e] uppercase mb-1">Interest Rate</p>
          <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-base font-medium text-[#191c1e]">
            {loan.interest_rate !== null && loan.interest_rate !== undefined ? `${loan.interest_rate}% p.a.` : '—'}
          </p>
        </div>
        <div>
          <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#43474e] uppercase mb-1">Lender</p>
          <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-base font-medium text-[#191c1e]">{loan.lender ?? '—'}</p>
        </div>
        <div>
          <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#43474e] uppercase mb-1">EMI Date</p>
          <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-base font-medium text-[#191c1e]">
            {loan.emi_date != null ? `${ordinal(loan.emi_date)} of each month` : '—'}
          </p>
        </div>
        <div>
          <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#43474e] uppercase mb-1">Payer</p>
          <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-base font-medium text-[#191c1e]">{loan.contributor_name}</p>
        </div>
        <div>
          <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#43474e] uppercase mb-1">Loan Ends</p>
          {loan.months_remaining === null || loan.months_remaining === undefined ? (
            <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-base font-medium text-[#191c1e]">—</p>
          ) : loan.months_remaining === 0 ? (
            <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-base font-semibold text-[#ba1a1a]">Due</p>
          ) : (() => {
            const endDate = new Date();
            endDate.setMonth(endDate.getMonth() + loan.months_remaining);
            const formatted = endDate.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
            return (
              <p style={{ fontFamily: "'Inter', sans-serif" }} className={`text-base font-semibold ${loan.months_remaining <= 6 ? 'text-[#ba1a1a]' : loan.months_remaining <= 12 ? 'text-[#d97706]' : 'text-[#16a34a]'}`}>
                {formatted}
              </p>
            );
          })()}
        </div>
      </div>

      {/* EMI breakdown */}
      {emiBreakdown && (
        <div className="bg-[#f2f4f6] rounded-lg px-4 py-3 flex flex-col gap-2">
          <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#43474e] uppercase">
            This Month's EMI Split
          </p>
          <div className="flex gap-4">
            <div className="flex-1">
              <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs text-[#43474e] mb-0.5">Principal</p>
              <p style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-base font-semibold text-[#16a34a]">
                {formatINR(Math.round(emiBreakdown.principal))}
              </p>
            </div>
            <div className="w-px bg-[#c3c6cf]/50" />
            <div className="flex-1">
              <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs text-[#43474e] mb-0.5">Interest</p>
              <p style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-base font-semibold text-[#ba1a1a]">
                {formatINR(Math.round(emiBreakdown.interest))}
              </p>
            </div>
            <div className="w-px bg-[#c3c6cf]/50" />
            <div className="flex-1">
              <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs text-[#43474e] mb-0.5">% to Principal</p>
              <p style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-base font-semibold text-[#191c1e]">
                {loan.emi_amount > 0 ? ((emiBreakdown.principal / loan.emi_amount) * 100).toFixed(1) : '0'}%
              </p>
            </div>
          </div>
          {/* Split bar */}
          <div className="w-full h-1.5 bg-[#e0e3e5] rounded-full overflow-hidden flex">
            <div
              className="h-full bg-[#16a34a] rounded-l-full"
              style={{ width: `${loan.emi_amount > 0 ? (emiBreakdown.principal / loan.emi_amount) * 100 : 0}%` }}
            />
            <div className="h-full bg-[#ba1a1a] flex-1 rounded-r-full" />
          </div>
        </div>
      )}

      {/* Progress */}
      <div>
        <div className="flex justify-between items-center mb-1">
          <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#43474e] uppercase">Repayment Progress</p>
          <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold text-[#43474e]">{pct.toFixed(0)}%</p>
        </div>
        <div className="w-full h-2 bg-[#e0e3e5] rounded-full overflow-hidden">
          <div className="h-full bg-[#002444] rounded-full" style={{ width: `${pct}%` }} />
        </div>
      </div>
    </div>
  );
}

// ── Loan Modal ─────────────────────────────────────────────────────────────────

interface LoanModalProps {
  form: LoanFormState;
  setForm: React.Dispatch<React.SetStateAction<LoanFormState>>;
  isEdit: boolean;
  contributors: Contributor[];
  isAdmin: boolean;
  isPending: boolean;
  isError: boolean;
  onSave: () => void;
  onClose: () => void;
}

function LoanModal({ form, setForm, isEdit, contributors, isAdmin, isPending, isError, onSave, onClose }: LoanModalProps) {
  const set = (key: keyof LoanFormState, value: string | number | '') =>
    setForm((prev) => ({ ...prev, [key]: value }));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
      <div className="bg-white rounded-xl shadow-[0_8px_32px_rgba(27,58,92,0.2)] w-full max-w-lg max-h-[90vh] overflow-y-auto">
        {/* Modal header */}
        <div className="flex justify-between items-center px-6 py-5 border-b border-[#e0e3e5]">
          <h2 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-xl font-semibold text-[#191c1e]">
            {isEdit ? 'Edit Loan' : 'Add Loan'}
          </h2>
          <button onClick={onClose} className="text-[#43474e] hover:text-[#191c1e] transition-colors">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        {/* Form body */}
        <div className="px-6 py-6 flex flex-col gap-5">
          {/* Name */}
          <div className="flex flex-col gap-1.5">
            <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#43474e] uppercase">
              Loan Name *
            </label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => set('name', e.target.value)}
              placeholder="e.g. HDFC Home Loan"
              style={{ fontFamily: "'Inter', sans-serif" }}
              className="border border-[#c3c6cf] rounded-lg px-4 py-2.5 text-base text-[#191c1e] focus:outline-none focus:border-[#1B3A5C] placeholder:text-[#43474e]/40"
            />
          </div>

          {/* Type */}
          <div className="flex flex-col gap-1.5">
            <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#43474e] uppercase">
              Type *
            </label>
            <select
              value={form.loan_type}
              onChange={(e) => set('loan_type', e.target.value as LoanType)}
              style={{ fontFamily: "'Inter', sans-serif" }}
              className="border border-[#c3c6cf] rounded-lg px-4 py-2.5 text-base text-[#191c1e] focus:outline-none focus:border-[#1B3A5C] bg-white"
            >
              {LOAN_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.emoji} {t.label}
                </option>
              ))}
            </select>
          </div>

          {/* Lender */}
          <div className="flex flex-col gap-1.5">
            <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#43474e] uppercase">
              Lender
            </label>
            <input
              type="text"
              value={form.lender}
              onChange={(e) => set('lender', e.target.value)}
              placeholder="e.g. HDFC Bank"
              style={{ fontFamily: "'Inter', sans-serif" }}
              className="border border-[#c3c6cf] rounded-lg px-4 py-2.5 text-base text-[#191c1e] focus:outline-none focus:border-[#1B3A5C] placeholder:text-[#43474e]/40"
            />
          </div>

          {/* Amounts row */}
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#43474e] uppercase">
                Principal (₹) *
              </label>
              <input
                type="number"
                min={0}
                value={form.principal_amount}
                onChange={(e) => set('principal_amount', Number(e.target.value))}
                style={{ fontFamily: "'Inter', sans-serif" }}
                className="border border-[#c3c6cf] rounded-lg px-4 py-2.5 text-base text-[#191c1e] focus:outline-none focus:border-[#1B3A5C]"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#43474e] uppercase">
                Outstanding (₹) *
              </label>
              <input
                type="number"
                min={0}
                value={form.outstanding_amount}
                onChange={(e) => set('outstanding_amount', Number(e.target.value))}
                style={{ fontFamily: "'Inter', sans-serif" }}
                className="border border-[#c3c6cf] rounded-lg px-4 py-2.5 text-base text-[#191c1e] focus:outline-none focus:border-[#1B3A5C]"
              />
            </div>
          </div>

          {/* EMI + Interest rate row */}
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#43474e] uppercase">
                Monthly EMI (₹) *
              </label>
              <input
                type="number"
                min={0}
                value={form.emi_amount}
                onChange={(e) => set('emi_amount', Number(e.target.value))}
                style={{ fontFamily: "'Inter', sans-serif" }}
                className="border border-[#c3c6cf] rounded-lg px-4 py-2.5 text-base text-[#191c1e] focus:outline-none focus:border-[#1B3A5C]"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#43474e] uppercase">
                Interest Rate (% p.a.)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                step={0.01}
                value={form.interest_rate}
                onChange={(e) => set('interest_rate', e.target.value === '' ? '' : Number(e.target.value))}
                placeholder="e.g. 8.5"
                style={{ fontFamily: "'Inter', sans-serif" }}
                className="border border-[#c3c6cf] rounded-lg px-4 py-2.5 text-base text-[#191c1e] focus:outline-none focus:border-[#1B3A5C] placeholder:text-[#43474e]/40"
              />
            </div>
          </div>

          {/* Months remaining + EMI date */}
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#43474e] uppercase">
                Months Remaining
              </label>
              <input
                type="number"
                min={0}
                value={form.months_remaining}
                onChange={(e) => set('months_remaining', e.target.value === '' ? '' : Number(e.target.value))}
                placeholder="e.g. 120"
                style={{ fontFamily: "'Inter', sans-serif" }}
                className="border border-[#c3c6cf] rounded-lg px-4 py-2.5 text-base text-[#191c1e] focus:outline-none focus:border-[#1B3A5C] placeholder:text-[#43474e]/40"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#43474e] uppercase">
                EMI Date
              </label>
              <select
                value={form.emi_date}
                onChange={(e) => set('emi_date', e.target.value === '' ? '' : Number(e.target.value))}
                style={{ fontFamily: "'Inter', sans-serif" }}
                className="border border-[#c3c6cf] rounded-lg px-4 py-2.5 text-base text-[#191c1e] focus:outline-none focus:border-[#1B3A5C] bg-white"
              >
                <option value="">Not set</option>
                {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>{ordinal(d)} of month</option>
                ))}
              </select>
            </div>
          </div>

          {/* Contributor (admin only) */}
          {isAdmin && (
            <div className="flex flex-col gap-1.5">
              <label style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#43474e] uppercase">
                Assigned To *
              </label>
              <select
                value={form.contributor_id}
                onChange={(e) => set('contributor_id', Number(e.target.value))}
                style={{ fontFamily: "'Inter', sans-serif" }}
                className="border border-[#c3c6cf] rounded-lg px-4 py-2.5 text-base text-[#191c1e] focus:outline-none focus:border-[#1B3A5C] bg-white"
              >
                {contributors.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          )}

          {isError && (
            <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#ba1a1a]">
              Failed to save. Please check your inputs and try again.
            </p>
          )}
        </div>

        {/* Modal footer */}
        <div className="flex gap-3 px-6 pb-6">
          <button
            onClick={onSave}
            disabled={isPending || !form.name.trim()}
            style={{ fontFamily: "'Inter', sans-serif" }}
            className="flex-1 bg-[#1B3A5C] text-white py-3 px-6 rounded-lg text-base font-medium hover:bg-[#002444] transition-colors disabled:opacity-50"
          >
            {isPending ? 'Saving…' : isEdit ? 'Save Changes' : 'Add Loan'}
          </button>
          <button
            onClick={onClose}
            disabled={isPending}
            style={{ fontFamily: "'Inter', sans-serif" }}
            className="flex-1 border border-[#c3c6cf] text-[#43474e] py-3 px-6 rounded-lg text-base font-medium hover:bg-[#f2f4f6] transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main Page ──────────────────────────────────────────────────────────────────

export default function Liabilities() {
  const { user, isAdmin } = useAuth();
  const qc = useQueryClient();

  const [showModal, setShowModal] = useState(false);
  const [editingLoan, setEditingLoan] = useState<Loan | null>(null);
  const [form, setForm] = useState<LoanFormState>(emptyForm(user?.id ?? 0));
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [emiNotice, setEmiNotice] = useState<{ id: number; name: string; principal: number; interest: number }[]>([]);

  const toggleGroup = (type: LoanType) =>
    setOpenGroups((prev) => ({ ...prev, [type]: prev[type] === false ? true : false }));

  const processEmisMutation = useMutation({
    mutationFn: () => apiFetch<{ applied: { id: number; name: string; principal: number; interest: number }[] }>('/loans/process-emis', { method: 'POST' }),
    onSuccess: (data) => {
      if (data.applied.length > 0) {
        setEmiNotice(data.applied);
        invalidate();
      }
    },
  });

  useEffect(() => {
    processEmisMutation.mutate();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { data: loans = [], isLoading } = useQuery<Loan[]>({
    queryKey: ['loans'],
    queryFn: () => apiFetch<Loan[]>('/loans'),
  });

  const { data: contributors = [] } = useQuery<Contributor[]>({
    queryKey: ['contributors'],
    queryFn: () => apiFetch<Contributor[]>('/contributors'),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['loans'] });
    qc.invalidateQueries({ queryKey: ['dashboard-v2'] });
  };

  const createMutation = useMutation({
    mutationFn: (payload: object) => apiFetch<Loan>('/loans', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => { invalidate(); setShowModal(false); },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: object }) =>
      apiFetch<Loan>(`/loans/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
    onSuccess: () => { invalidate(); setShowModal(false); },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/loans/${id}`, { method: 'DELETE' }),
    onSuccess: () => invalidate(),
  });

  const openAdd = () => {
    setForm(emptyForm(user?.id ?? 0));
    setEditingLoan(null);
    setShowModal(true);
  };

  const openEdit = (loan: Loan) => {
    setForm(loanToForm(loan));
    setEditingLoan(loan);
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingLoan(null);
    createMutation.reset();
    updateMutation.reset();
  };

  const handleSave = () => {
    const payload = {
      name: form.name,
      loan_type: form.loan_type,
      lender: form.lender.trim() || undefined,
      principal_amount: form.principal_amount,
      outstanding_amount: form.outstanding_amount,
      emi_amount: form.emi_amount,
      interest_rate: form.interest_rate !== '' ? form.interest_rate : undefined,
      months_remaining: form.months_remaining !== '' ? form.months_remaining : undefined,
      emi_date: form.emi_date !== '' ? form.emi_date : undefined,
      contributor_id: form.contributor_id,
    };
    if (editingLoan) {
      updateMutation.mutate({ id: editingLoan.id, payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const handleDelete = (loan: Loan) => {
    if (!window.confirm(`Delete "${loan.name}"? This cannot be undone.`)) return;
    deleteMutation.mutate(loan.id);
  };

  const finishedLoans = loans.filter((l) => l.months_remaining === 0);
  const activeLoans = loans.filter((l) => l.months_remaining !== 0);

  const totalOutstanding = activeLoans.reduce((s, l) => s + l.outstanding_amount, 0);
  const totalEmi = activeLoans.reduce((s, l) => s + l.emi_amount, 0);

  const sortByEndDate = (a: Loan, b: Loan) => {
    if (a.months_remaining === null && b.months_remaining === null) return 0;
    if (a.months_remaining === null) return 1;
    if (b.months_remaining === null) return -1;
    return a.months_remaining - b.months_remaining;
  };

  const loansByType = LOAN_TYPES
    .map((t) => ({ ...t, loans: activeLoans.filter((l) => l.loan_type === t.value).sort(sortByEndDate) }))
    .filter((g) => g.loans.length > 0);

  const isPending = createMutation.isPending || updateMutation.isPending;
  const isError = createMutation.isError || updateMutation.isError;

  if (isLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <span style={{ fontFamily: "'Inter', sans-serif" }} className="text-[#43474e] text-base">Loading…</span>
      </div>
    );
  }

  return (
    <div className="bg-[#f7f9fb] min-h-screen">
      {showModal && (
        <LoanModal
          form={form}
          setForm={setForm}
          isEdit={editingLoan !== null}
          contributors={contributors}
          isAdmin={isAdmin}
          isPending={isPending}
          isError={isError}
          onSave={handleSave}
          onClose={closeModal}
        />
      )}

      <main className="w-full max-w-[1200px] mx-auto px-6 py-12 flex flex-col gap-12">

        {/* Header */}
        <header className="flex flex-col gap-2">
          <h1 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-4xl font-bold text-[#191c1e]">
            Liabilities
          </h1>
          <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-lg text-[#43474e]">
            What do I owe?
          </p>
        </header>

        {/* EMI auto-applied notice */}
        {emiNotice.length > 0 && (
          <div className="bg-[#e6f4ea] border border-[#16a34a]/30 rounded-xl px-5 py-4 flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="material-symbols-outlined text-[#16a34a] text-[20px] mt-0.5 flex-shrink-0">check_circle</span>
              <div className="flex flex-col gap-2">
                <p style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-sm font-semibold text-[#14532d]">
                  {emiNotice.length === 1 ? '1 EMI applied automatically' : `${emiNotice.length} EMIs applied automatically`}
                </p>
                {emiNotice.map((l) => (
                  <div key={l.id} style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#166534]">
                    <span className="font-medium">{l.name}</span>
                    {' — '}
                    Principal {formatINR(l.principal)}
                    {l.interest > 0 && <span className="text-[#166534]/70"> · Interest {formatINR(l.interest)}</span>}
                  </div>
                ))}
              </div>
            </div>
            <button
              onClick={() => setEmiNotice([])}
              className="text-[#166534] hover:text-[#14532d] transition-colors flex-shrink-0 mt-0.5"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>
        )}

        {/* Summary strip */}
        <section className="bg-white rounded-xl shadow-[0_4px_12px_rgba(27,58,92,0.12)] p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-6 border border-[#c3c6cf]/30">
          <div>
            <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#43474e] uppercase mb-1">
              Total Outstanding
            </p>
            <p style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-3xl font-semibold text-[#002444]">
              {formatINR(totalOutstanding)}
            </p>
          </div>
          <div className="hidden md:block w-px h-10 bg-[#c3c6cf]/30" />
          <div>
            <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#43474e] uppercase mb-1">
              Monthly EMI Burden
            </p>
            <p style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-2xl font-semibold text-[#191c1e]">
              {formatINR(totalEmi)}
            </p>
          </div>
          <div className="hidden md:block w-px h-10 bg-[#c3c6cf]/30" />
          <div>
            <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#43474e] uppercase mb-1">
              Active Loans
            </p>
            <p style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-2xl font-semibold text-[#191c1e]">
              {activeLoans.length}
            </p>
          </div>
        </section>

        {/* Loans section */}
        <section>
          <div className="flex justify-between items-center mb-6">
            <h2 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-2xl font-semibold text-[#191c1e]">
              Loans
            </h2>
            <button
              onClick={openAdd}
              style={{ fontFamily: "'Inter', sans-serif" }}
              className="text-sm font-medium text-[#002444] border border-[#002444] px-4 py-2 rounded-lg hover:bg-[#002444]/5 transition-colors"
            >
              + Add Loan
            </button>
          </div>

          {activeLoans.length === 0 && finishedLoans.length === 0 ? (
            <div className="bg-white rounded-xl border border-[#c3c6cf]/30 p-12 text-center shadow-[0_4px_12px_rgba(27,58,92,0.12)]">
              <span className="material-symbols-outlined text-[48px] text-[#c3c6cf] block mb-4">credit_score</span>
              <p style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-xl font-semibold text-[#191c1e] mb-2">
                No loans recorded
              </p>
              <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-base text-[#43474e] mb-6">
                Add your loans to track outstanding amounts and EMIs.
              </p>
              <button
                onClick={openAdd}
                style={{ fontFamily: "'Inter', sans-serif" }}
                className="bg-[#1B3A5C] text-white px-6 py-3 rounded-lg text-base font-medium hover:bg-[#002444] transition-colors"
              >
                + Add Loan
              </button>
            </div>
          ) : activeLoans.length === 0 ? null : (
            <div className="flex flex-col gap-4">
              {loansByType.map(({ value, label, emoji, loans: groupLoans }) => {
                const isOpen = openGroups[value] !== false;
                const groupOutstanding = groupLoans.reduce((s, l) => s + l.outstanding_amount, 0);
                const groupEmi = groupLoans.reduce((s, l) => s + l.emi_amount, 0);
                return (
                  <div key={value} className="rounded-xl border border-[#c3c6cf]/30 overflow-hidden shadow-[0_2px_8px_rgba(27,58,92,0.08)]">
                    {/* Accordion header */}
                    <button
                      type="button"
                      onClick={() => toggleGroup(value)}
                      className="w-full flex items-center justify-between px-6 py-5 bg-white hover:bg-[#f7f9fb] transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-2xl">{emoji}</span>
                        <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-lg font-semibold text-[#191c1e]">
                          {label}
                        </span>
                        <span style={{ fontFamily: "'Inter', sans-serif" }} className="bg-[#1B3A5C]/10 text-[#1B3A5C] text-xs font-semibold px-2.5 py-1 rounded-full">
                          {groupLoans.length} {groupLoans.length === 1 ? 'loan' : 'loans'}
                        </span>
                      </div>
                      <div className="flex items-center gap-6">
                        <div className="text-right hidden sm:block">
                          <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#43474e] uppercase mb-0.5">
                            EMI / month
                          </p>
                          <p style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-sm font-semibold text-[#191c1e]">
                            {formatINR(groupEmi)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#43474e] uppercase mb-0.5">
                            Outstanding
                          </p>
                          <p style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-base font-semibold text-[#002444]">
                            {formatINR(groupOutstanding)}
                          </p>
                        </div>
                        <span
                          className="material-symbols-outlined text-[#43474e] transition-transform duration-200"
                          style={{ transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}
                        >
                          expand_more
                        </span>
                      </div>
                    </button>

                    {/* Accordion body */}
                    {isOpen && (
                      <div className="border-t border-[#c3c6cf]/30 bg-[#f7f9fb] p-5 flex flex-col gap-4">
                        {groupLoans.map((loan) => {
                          const canEdit = isAdmin || loan.contributor_id === user?.id;
                          return (
                            <LoanCard
                              key={loan.id}
                              loan={loan}
                              canEdit={canEdit}
                              onEdit={() => openEdit(loan)}
                              onDelete={() => handleDelete(loan)}
                            />
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Finished section */}
        {finishedLoans.length > 0 && (
          <section>
            <div className="flex items-center gap-3 mb-6">
              <span className="material-symbols-outlined text-[#16a34a] text-[28px]">verified</span>
              <h2 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} className="text-2xl font-semibold text-[#191c1e]">
                Finished
              </h2>
              <span style={{ fontFamily: "'Inter', sans-serif" }} className="bg-[#16a34a]/10 text-[#16a34a] text-xs font-semibold px-2.5 py-1 rounded-full">
                {finishedLoans.length} {finishedLoans.length === 1 ? 'loan' : 'loans'} paid off
              </span>
            </div>
            <div className="flex flex-col gap-4 opacity-70">
              {finishedLoans.map((loan) => {
                const canEdit = isAdmin || loan.contributor_id === user?.id;
                return (
                  <LoanCard
                    key={loan.id}
                    loan={loan}
                    canEdit={canEdit}
                    onEdit={() => openEdit(loan)}
                    onDelete={() => handleDelete(loan)}
                  />
                );
              })}
            </div>
          </section>
        )}

      </main>

      <footer className="bg-[#f2f4f6] border-t border-[#c3c6cf] mt-auto">
        <div className="w-full max-w-[1200px] mx-auto px-8 py-12 flex flex-col md:flex-row justify-between items-center gap-6">
          <div style={{ fontFamily: "'Inter', sans-serif" }} className="text-xs font-semibold tracking-widest text-[#43474e] uppercase">
            © 2024 Money Journey v2. All rights reserved.
          </div>
          <nav className="flex gap-6 flex-wrap justify-center">
            {['Support', 'Privacy Policy', 'Terms of Service', 'Legal'].map((label) => (
              <span key={label} style={{ fontFamily: "'Inter', sans-serif" }} className="text-sm text-[#43474e]">{label}</span>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}
