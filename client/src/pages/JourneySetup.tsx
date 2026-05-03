import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog';
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from '../components/ui/accordion';
import { Plus, Trash2, CheckCircle2, Circle, Target, Lock, Pencil } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../lib/api';

interface Journey {
  id: number;
  name: string;
  journey_type: 'long' | 'short';
  target_amount: number;
  target_date: string | null;
}

interface Component {
  id: number;
  journey_id: number;
  contributor_id: number;
  instrument_name: string;
  instrument_type: string;
  current_amount: number;
  nominee_applicable: boolean;
  nominee_status: 'done' | 'not_done' | 'not_applicable';
  nominee_name?: string | null;
  instrument_id?: string | null;
  start_date?: string | null;
  maturity_date?: string | null;
  nominee_relationship?: string | null;
}

interface Contributor {
  id: number;
  name: string;
  role: 'admin' | 'contributor';
}

const DEFAULT_INSTRUMENT_TYPES = ['Mutual Fund', 'Fixed Deposit', 'Stocks'];

export default function JourneySetup() {
  const { user, isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [selectedJourneyId, setSelectedJourneyId] = useState<number | 'new' | null>(null);

  // Journey form state
  const [jName, setJName] = useState('');
  const [jType, setJType] = useState<'long' | 'short'>('long');
  const [jAmount, setJAmount] = useState('');
  const [jDate, setJDate] = useState('');
  const [jError, setJError] = useState<string | null>(null);
  const [isEditingJourney, setIsEditingJourney] = useState(false);

  // Component dialog state
  const [compDialogOpen, setCompDialogOpen] = useState(false);
  const [editingComp, setEditingComp] = useState<Component | null>(null);
  const [dType, setDType] = useState(DEFAULT_INSTRUMENT_TYPES[0]);
  const [dName, setDName] = useState('');
  const [dAmount, setDAmount] = useState('');
  const [dContributorId, setDContributorId] = useState<number>(0);
  const [dCustomType, setDCustomType] = useState('');
  const [dNomineeApplicable, setDNomineeApplicable] = useState(true);
  const [dNomineeName, setDNomineeName] = useState('');
  const [dInstrumentId, setDInstrumentId] = useState('');
  const [dStartDate, setDStartDate] = useState('');
  const [dMaturityDate, setDMaturityDate] = useState('');
  const [dNomineeRelationship, setDNomineeRelationship] = useState('');
  const [dError, setDError] = useState<string | null>(null);

  // Queries
  const { data: journeys = [], isLoading: journeysLoading } = useQuery<Journey[]>({
    queryKey: ['journeys'],
    queryFn: async () => apiFetch<Journey[]>('/journeys'),
  });

  const { data: contributors = [] } = useQuery<Contributor[]>({
    queryKey: ['contributors-list'],
    queryFn: async () => apiFetch<Contributor[]>('/setup/contributors'),
  });

  const { data: savedInstrumentTypes = [] } = useQuery<string[]>({
    queryKey: ['instrument-types'],
    queryFn: async () => apiFetch<string[]>('/components/instrument-types'),
  });

  const instrumentTypeOptions = [
    ...DEFAULT_INSTRUMENT_TYPES,
    ...savedInstrumentTypes.filter(t => !DEFAULT_INSTRUMENT_TYPES.includes(t) && t !== 'Other'),
    'Other',
  ];

  const { data: components = [], isLoading: componentsLoading } = useQuery<Component[]>({
    queryKey: ['components', selectedJourneyId],
    queryFn: async () => {
      if (selectedJourneyId === 'new' || selectedJourneyId === null) return [];
      return apiFetch<Component[]>(`/components?journey_id=${selectedJourneyId}`);
    },
    enabled: typeof selectedJourneyId === 'number',
  });

  // Auto-select the first journey on initial load
  useEffect(() => {
    if (selectedJourneyId === null && journeys.length > 0) {
      const j = journeys[0];
      setSelectedJourneyId(j.id);
      setIsEditingJourney(false);
      setJName(j.name);
      setJType(j.journey_type);
      setJAmount(j.target_amount.toString());
      setJDate(j.target_date || '');
    }
  }, [journeys, selectedJourneyId]);

  // Journey mutations
  const saveJourneyMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: jName.trim(),
        journey_type: jType,
        target_amount: Number(jAmount),
        target_date: jDate.trim() || undefined,
        contributor_ids: contributors.map(c => c.id),
      };
      const url = selectedJourneyId === 'new' ? '/journeys' : `/journeys/${selectedJourneyId}`;
      const method = selectedJourneyId === 'new' ? 'POST' : 'PATCH';
      try {
        return await apiFetch<Journey>(url, { method, body: JSON.stringify(payload) });
      } catch (err: any) {
        try {
          const parsed = JSON.parse(err.message);
          throw new Error(parsed.error || 'Failed to save journey');
        } catch {
          throw err;
        }
      }
    },
    onSuccess: (savedJourney) => {
      queryClient.invalidateQueries({ queryKey: ['journeys'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setSelectedJourneyId(savedJourney.id);
      setIsEditingJourney(false);
      setJError(null);
    },
    onError: (error: Error) => setJError(error.message),
  });

  const deleteJourneyMutation = useMutation({
    mutationFn: async (id: number) => apiFetch(`/journeys/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['journeys'] });
      setSelectedJourneyId(null);
    },
  });

  // Component mutations
  const saveCompMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        instrument_name: dName.trim(),
        instrument_type: dType === 'Other' ? dCustomType.trim() : dType,
        current_amount: Number(dAmount),
        contributor_id: dContributorId,
        nominee_applicable: dNomineeApplicable,
        nominee_status: dNomineeApplicable
          ? dNomineeName.trim() ? 'done' : 'not_done'
          : 'not_applicable',
        ...(dNomineeApplicable && dNomineeName.trim() && { nominee_name: dNomineeName.trim() }),
        ...(dInstrumentId.trim() && { instrument_id: dInstrumentId.trim() }),
        ...(dStartDate && { start_date: dStartDate }),
        ...(dMaturityDate && { maturity_date: dMaturityDate }),
        ...(dNomineeApplicable && dNomineeRelationship.trim() && { nominee_relationship: dNomineeRelationship.trim() }),
      };
      if (editingComp) {
        await apiFetch(`/components/${editingComp.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
      } else {
        await apiFetch('/components', {
          method: 'POST',
          body: JSON.stringify({ ...payload, journey_id: selectedJourneyId }),
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['components', selectedJourneyId] });
      queryClient.invalidateQueries({ queryKey: ['instrument-types'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setCompDialogOpen(false);
      setDError(null);
    },
    onError: () => setDError('Failed to save component. Please try again.'),
  });

  // Handlers
  const handleSaveJourney = (e: React.FormEvent) => {
    e.preventDefault();
    if (!jName.trim()) return setJError('Journey name is required.');
    if (!jAmount || isNaN(Number(jAmount)) || Number(jAmount) <= 0) return setJError('Target amount must be a positive number.');
    saveJourneyMutation.mutate();
  };

  const openAddComp = () => {
    setEditingComp(null);
    setDType(DEFAULT_INSTRUMENT_TYPES[0]);
    setDCustomType('');
    setDName('');
    setDAmount('');
    setDContributorId(user?.id ?? contributors[0]?.id ?? 0);
    setDNomineeApplicable(true);
    setDNomineeName('');
    setDInstrumentId('');
    setDStartDate('');
    setDMaturityDate('');
    setDNomineeRelationship('');
    setDError(null);
    setCompDialogOpen(true);
  };

  const openEditComp = (comp: Component) => {
    setEditingComp(comp);
    setDType(comp.instrument_type);
    setDCustomType('');
    setDName(comp.instrument_name);
    setDAmount(comp.current_amount.toString());
    setDContributorId(comp.contributor_id);
    setDNomineeApplicable(!!comp.nominee_applicable);
    setDNomineeName(comp.nominee_name || '');
    setDInstrumentId(comp.instrument_id || '');
    setDStartDate(comp.start_date || '');
    setDMaturityDate(comp.maturity_date || '');
    setDNomineeRelationship(comp.nominee_relationship || '');
    setDError(null);
    setCompDialogOpen(true);
  };

  const handleSaveComp = (e: React.FormEvent) => {
    e.preventDefault();
    setDError(null);
    if (dType === 'Other' && !dCustomType.trim()) return setDError('Please enter a custom instrument type.');
    if (!dName.trim()) return setDError('Instrument name is required.');
    if (dAmount === '' || isNaN(Number(dAmount)) || Number(dAmount) < 0) return setDError('Amount must be a non-negative number.');
    if (!dContributorId) return setDError('Please select an owner.');
    saveCompMutation.mutate();
  };

  return (
    <div className="min-h-screen flex flex-col bg-muted/20">
      {/* Top Banner */}
      <div className="bg-amber-50 border-b border-amber-200 px-8 py-3 flex items-center justify-between sticky top-0 z-10">
        <div className="flex items-center gap-2 text-amber-800 text-sm">
          <Lock className="h-4 w-4" />
          {journeys.length === 0 ? (
            <span><strong>Dashboard is locked.</strong> Add at least one journey to unlock it.</span>
          ) : (
            <span><strong>Dashboard unlocked.</strong> You can view your progress now.</span>
          )}
        </div>
        {journeys.length > 0 && (
          <Button size="sm" variant="outline" className="bg-amber-800 text-white hover:bg-amber-900 border-none" onClick={() => navigate('/dashboard')}>
            Go to Dashboard
          </Button>
        )}
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <div className="w-64 bg-background border-r border-border flex flex-col">
          <div className="p-4 border-b border-border flex items-center justify-between">
            <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Journeys</span>
            {isAdmin && (
              <Button size="icon" variant="default" className="h-6 w-6 rounded-full" onClick={() => {
                setSelectedJourneyId('new');
                setIsEditingJourney(true);
                setJName('');
                setJType('long');
                setJAmount('');
                setJDate('');
                setJError(null);
              }} title="Add Journey">
                <Plus className="h-4 w-4" />
              </Button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto">
            {journeysLoading ? (
              <div className="p-6 text-center text-sm text-muted-foreground">Loading...</div>
            ) : journeys.length === 0 ? (
              <div className="p-6 text-center flex flex-col items-center gap-2 text-muted-foreground">
                <Target className="h-8 w-8 text-muted/40" />
                <span className="text-sm">No journeys yet.</span>
              </div>
            ) : (
              journeys.map((j) => (
                <div
                  key={j.id}
                  onClick={() => {
                    setSelectedJourneyId(j.id);
                    setIsEditingJourney(false);
                    setJName(j.name);
                    setJType(j.journey_type);
                    setJAmount(j.target_amount.toString());
                    setJDate(j.target_date || '');
                    setJError(null);
                  }}
                  className={`px-4 py-3 cursor-pointer border-l-4 transition-colors ${selectedJourneyId === j.id ? 'bg-primary/5 border-primary' : 'border-transparent hover:bg-muted/50 border-b border-border/50'}`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-medium text-foreground">{j.name}</div>
                      <div className="text-xs text-muted-foreground mt-0.5 capitalize">{j.journey_type}-term</div>
                    </div>
                    {selectedJourneyId === j.id ? <CheckCircle2 className="h-4 w-4 text-primary" /> : <Circle className="h-4 w-4 text-muted/30" />}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Main Panel */}
        <div className="flex-1 overflow-y-auto p-8 max-w-4xl">
          {selectedJourneyId === null ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-muted-foreground pb-20">
              <Target className="h-16 w-16 text-muted/30 mb-4" />
              <h2 className="text-xl font-semibold text-foreground mb-2">Add your first journey</h2>
              <p className="max-w-md text-sm leading-relaxed mb-6">
                A journey is a financial goal — like Retirement, a family trip, or buying something. Each one tracks progress toward a target.
              </p>
              {isAdmin && (
                <Button onClick={() => {
                  setSelectedJourneyId('new');
                  setIsEditingJourney(true);
                  setJName('');
                  setJType('long');
                  setJAmount('');
                  setJDate('');
                  setJError(null);
                }}>
                  <Plus className="h-4 w-4 mr-2" /> Add journey
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-8 pb-20">
              {/* Journey Details */}
              <div>
                {!isEditingJourney ? (
                  <div className="mb-6 bg-muted/10 p-6 rounded-lg border border-border/50">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h2 className="text-2xl font-bold text-foreground flex items-center gap-3">
                          {jName}
                          <span className="text-[10px] font-bold bg-primary/10 text-primary px-2 py-0.5 rounded uppercase tracking-wider">{jType}-term</span>
                        </h2>
                        <div className="text-sm text-muted-foreground mt-2 flex items-center gap-4">
                          <span><strong>Target:</strong> ₹{Number(jAmount).toLocaleString('en-IN')}</span>
                          {jDate && <span><strong>Date:</strong> {jDate}</span>}
                        </div>
                      </div>
                      {isAdmin && (
                        <div className="flex items-center gap-1 flex-shrink-0">
                          <Button variant="ghost" size="icon" onClick={() => setIsEditingJourney(true)} title="Edit journey">
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" className="text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => {
                            if (confirm('Delete this journey and all its components?')) {
                              deleteJourneyMutation.mutate(selectedJourneyId as number);
                            }
                          }} title="Delete journey">
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      )}
                    </div>

                    {/* Progress bar */}
                    {(() => {
                      const total = components.reduce((s, c) => s + c.current_amount, 0);
                      const target = Number(jAmount);
                      const pct = target > 0 ? Math.min(100, (total / target) * 100) : 0;
                      return (
                        <div className="mt-5 space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-muted-foreground">
                              ₹{total.toLocaleString('en-IN')}
                              <span className="ml-1 text-foreground/50">accumulated</span>
                            </span>
                            <span className="font-semibold text-primary">{pct.toFixed(1)}%</span>
                            <span className="text-muted-foreground">
                              <span className="mr-1 text-foreground/50">target</span>
                              ₹{target.toLocaleString('en-IN')}
                            </span>
                          </div>
                          <div className="w-full bg-muted rounded-full h-2.5 overflow-hidden">
                            <div
                              className="bg-primary h-2.5 rounded-full transition-all duration-500"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          {pct >= 100 && (
                            <p className="text-xs text-green-600 font-semibold">Goal reached!</p>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                ) : (
                  <>
                    <div className="mb-6">
                      <h2 className="text-2xl font-bold text-foreground">
                        {selectedJourneyId === 'new' ? 'New Journey' : 'Edit Journey'}
                      </h2>
                      <p className="text-sm text-muted-foreground mt-1">
                        {selectedJourneyId === 'new'
                          ? 'Define the goal and add the investment components that contribute to it.'
                          : 'Edit journey details and manage its investment components.'}
                      </p>
                    </div>

                    <form onSubmit={handleSaveJourney} className="space-y-6">
                      <div className="space-y-4">
                        <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-widest border-b pb-2">Goal Details</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <Label htmlFor="jName">Journey name</Label>
                            <Input id="jName" placeholder="e.g. Retirement" value={jName} onChange={e => setJName(e.target.value)} disabled={!isAdmin} />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor="jType">Type</Label>
                            <select id="jType" value={jType} onChange={e => setJType(e.target.value as 'long' | 'short')} disabled={!isAdmin} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50">
                              <option value="long">Long-term</option>
                              <option value="short">Short-term</option>
                            </select>
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor="jAmount">Target amount</Label>
                            <Input id="jAmount" type="number" placeholder="e.g. 6000000" value={jAmount} onChange={e => setJAmount(e.target.value)} disabled={!isAdmin} />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor="jDate">Target date</Label>
                            <Input id="jDate" type="date" value={jDate} onChange={e => setJDate(e.target.value)} disabled={!isAdmin} />
                          </div>
                        </div>
                      </div>

                      {jError && <div className="text-sm text-destructive font-medium">{jError}</div>}

                      {isAdmin && (
                        <div className="flex justify-end gap-3 pt-2">
                          <Button type="button" variant="ghost" onClick={() => {
                            if (selectedJourneyId === 'new') setSelectedJourneyId(null);
                            else setIsEditingJourney(false);
                          }}>Cancel</Button>
                          <Button type="submit" disabled={saveJourneyMutation.isPending}>
                            {saveJourneyMutation.isPending ? 'Saving...' : 'Save Journey'}
                          </Button>
                        </div>
                      )}
                    </form>
                  </>
                )}
              </div>

              {/* Components Section */}
              {typeof selectedJourneyId === 'number' && (
                <div className="space-y-4 pt-6 border-t">
                  <div className="flex items-center justify-between pb-2">
                    <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-widest">Components</h3>
                    {isAdmin && (
                      <Button size="sm" onClick={openAddComp}>
                        <Plus className="h-4 w-4 mr-1.5" /> Add component
                      </Button>
                    )}
                  </div>

                  {componentsLoading ? (
                    <div className="text-sm text-muted-foreground">Loading components...</div>
                  ) : components.length === 0 ? (
                    <div className="text-sm text-muted-foreground italic py-4 text-center">
                      No components yet. Add one to start tracking investments for this journey.
                    </div>
                  ) : (
                    <div className="space-y-6">
                      {(() => {
                        const byOwner: Record<string, Record<string, Component[]>> = {};
                        for (const comp of components) {
                          const ownerName = contributors.find(c => c.id === comp.contributor_id)?.name ?? 'Unknown';
                          if (!byOwner[ownerName]) byOwner[ownerName] = {};
                          if (!byOwner[ownerName][comp.instrument_type]) byOwner[ownerName][comp.instrument_type] = [];
                          byOwner[ownerName][comp.instrument_type].push(comp);
                        }
                        return Object.entries(byOwner).map(([ownerName, byType]) => (
                          <div key={ownerName} className="space-y-2">
                            <h4 className="text-sm font-semibold text-foreground px-1">{ownerName}</h4>
                            <div className="border border-border/60 rounded-lg overflow-hidden">
                              <Accordion multiple>
                                {Object.entries(byType).map(([type, comps]) => (
                                  <AccordionItem key={type} value={`${ownerName}|${type}`}>
                                    <AccordionTrigger className="px-4 bg-muted/30 hover:bg-muted/50 hover:no-underline items-center rounded-none">
                                      <span className="text-xs font-bold text-muted-foreground uppercase tracking-wide">{type}</span>
                                      <span className="text-xs text-muted-foreground ml-2">{comps.length} component{comps.length !== 1 ? 's' : ''}</span>
                                    </AccordionTrigger>
                                    <AccordionContent className="pb-0">
                                      <div className="divide-y divide-border/40">
                                        {comps.map(comp => (
                                          <ComponentCard
                                            key={comp.id}
                                            component={comp}
                                            journeyId={selectedJourneyId as number}
                                            onEdit={openEditComp}
                                          />
                                        ))}
                                      </div>
                                    </AccordionContent>
                                  </AccordionItem>
                                ))}
                              </Accordion>
                            </div>
                          </div>
                        ));
                      })()}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit Component Dialog */}
      <Dialog open={compDialogOpen} onOpenChange={setCompDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingComp ? 'Edit Component' : 'Add Component'}</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSaveComp} className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="dType">Instrument type</Label>
              <select
                id="dType"
                value={dType}
                onChange={e => { setDType(e.target.value); setDCustomType(''); }}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {instrumentTypeOptions.map(t => <option key={t}>{t}</option>)}
              </select>
            </div>

            {dType === 'Other' && (
              <div className="space-y-2">
                <Label htmlFor="dCustomType">Custom instrument type</Label>
                <Input
                  id="dCustomType"
                  placeholder="e.g. PPF, NPS, Gold Bond"
                  value={dCustomType}
                  onChange={e => setDCustomType(e.target.value)}
                  autoFocus
                />
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="dName">Instrument name / ID</Label>
              <Input id="dName" placeholder="e.g. HDFC Mid-Cap, SBI FD #1234" value={dName} onChange={e => setDName(e.target.value)} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="dInstrumentId">Account / Policy ID <span className="text-muted-foreground text-xs">(optional)</span></Label>
              <Input
                id="dInstrumentId"
                placeholder="e.g. Folio no., FD account no."
                value={dInstrumentId}
                onChange={e => setDInstrumentId(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="dAmount">Current amount (₹)</Label>
              <Input id="dAmount" type="number" min="0" placeholder="0" value={dAmount} onChange={e => setDAmount(e.target.value)} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="dStartDate">Start date</Label>
                <Input
                  id="dStartDate"
                  type="date"
                  value={dStartDate}
                  onChange={e => setDStartDate(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="dMaturityDate">Maturity date</Label>
                <Input
                  id="dMaturityDate"
                  type="date"
                  value={dMaturityDate}
                  onChange={e => setDMaturityDate(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="dOwner">Owner</Label>
              <select
                id="dOwner"
                value={dContributorId}
                onChange={e => setDContributorId(Number(e.target.value))}
                disabled={!isAdmin}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
              >
                {contributors.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>

            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between">
                <Label>Nominee applicable</Label>
                <div
                  className={`w-10 h-5 rounded-full relative cursor-pointer transition-colors ${dNomineeApplicable ? 'bg-primary' : 'bg-muted-foreground/30'}`}
                  onClick={() => setDNomineeApplicable(v => !v)}
                >
                  <div className={`w-4 h-4 bg-background rounded-full absolute top-[2px] transition-all shadow-sm ${dNomineeApplicable ? 'left-[22px]' : 'left-[2px]'}`} />
                </div>
              </div>

              {dNomineeApplicable && (
                <div className="space-y-2">
                  <Label htmlFor="dNomineeName">Nominee name</Label>
                  <Input id="dNomineeName" value={dNomineeName} onChange={e => setDNomineeName(e.target.value)} />
                </div>
              )}
              {dNomineeApplicable && (
                <div className="space-y-2">
                  <Label htmlFor="dNomineeRelationship">Nominee relationship</Label>
                  <Input
                    id="dNomineeRelationship"
                    placeholder="e.g. Spouse, Parent, Child"
                    value={dNomineeRelationship}
                    onChange={e => setDNomineeRelationship(e.target.value)}
                  />
                </div>
              )}
            </div>

            {dError && <p className="text-sm text-destructive">{dError}</p>}

            <DialogFooter className="pt-2">
              <Button type="button" variant="ghost" onClick={() => setCompDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveCompMutation.isPending}>
                {saveCompMutation.isPending ? 'Saving...' : editingComp ? 'Save Changes' : 'Add Component'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// Display-only card for a single component
function ComponentCard({
  component,
  journeyId,
  onEdit,
}: {
  component: Component;
  journeyId: number;
  onEdit: (comp: Component) => void;
}) {
  const { user, isAdmin } = useAuth();
  const queryClient = useQueryClient();

  const isOwner = component.contributor_id === user?.id;
  const canEdit = isAdmin || isOwner;
  const nomineeApplicable = !!component.nominee_applicable;

  const nomineeDisplay = !nomineeApplicable || component.nominee_status === 'not_applicable'
    ? 'Not applicable'
    : component.nominee_status === 'done'
    ? component.nominee_name || 'Done'
    : 'Not done';

  const deleteMutation = useMutation({
    mutationFn: async () => apiFetch(`/components/${component.id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['components', journeyId] }),
  });

  return (
    <div>
      <div className="py-3 px-4 flex flex-row items-center justify-between">
        <div className="flex items-center gap-2">
          <p className="text-sm font-semibold text-foreground">{component.instrument_name}</p>
          {nomineeApplicable && component.nominee_status === 'not_done' && (
            <span className="text-[10px] bg-destructive/10 text-destructive border border-destructive/20 px-2 py-0.5 rounded uppercase tracking-wider font-bold">
              Nominee Missing
            </span>
          )}
        </div>
        {canEdit && (
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => onEdit(component)} title="Edit component">
              <Pencil className="h-3.5 w-3.5" />
            </Button>
            {isAdmin && (
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => { if (confirm('Delete this component?')) deleteMutation.mutate(); }}
                title="Delete component"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        )}
      </div>

      <div className="px-4 pb-4 grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
        <div>
          <p className="text-xs text-muted-foreground mb-0.5">Current amount</p>
          <p className="font-medium">₹{component.current_amount.toLocaleString('en-IN')}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground mb-0.5">Nominee</p>
          <p className={`font-medium ${nomineeApplicable && component.nominee_status === 'not_done' ? 'text-destructive' : ''}`}>
            {nomineeDisplay}
          </p>
        </div>
      </div>
    </div>
  );
}
