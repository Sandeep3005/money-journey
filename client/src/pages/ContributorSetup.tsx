/**
 * ContributorSetup — Screen 1 of the 4-screen flow (D-20, WIZ-01).
 *
 * Shown on first run only (when setupComplete === false).
 * Captures contributor names, roles, and PINs.
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { generatePin } from '../lib/pinUtils';
import { Plus, RefreshCcw, Trash2, ArrowRight, ShieldAlert } from 'lucide-react';

type Role = 'admin' | 'contributor';

interface ContributorDraft {
  id: string;
  name: string;
  role: Role;
  pin: string;
}

export default function ContributorSetup() {
  const navigate = useNavigate();
  const [contributors, setContributors] = useState<ContributorDraft[]>([
    { id: crypto.randomUUID(), name: '', role: 'admin', pin: generatePin() },
  ]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const addContributor = () => {
    setContributors((prev) => [
      ...prev,
      { id: crypto.randomUUID(), name: '', role: 'contributor', pin: generatePin() },
    ]);
  };

  const updateContributor = (id: string, field: keyof ContributorDraft, value: string) => {
    setContributors((prev) =>
      prev.map((c) => (c.id === id ? { ...c, [field]: value } : c))
    );
  };

  const removeContributor = (id: string) => {
    setContributors((prev) => prev.filter((c) => c.id !== id));
  };

  const refreshPin = (id: string) => {
    updateContributor(id, 'pin', generatePin());
  };

  const mutation = useMutation({
    mutationFn: async (payload: { contributors: Omit<ContributorDraft, 'id'>[] }) => {
      const res = await fetch('/api/setup/contributors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Failed to complete setup');
      }
      return res.json();
    },
    onSuccess: () => {
      // Force a revalidation of loaders by navigating to root which will push to login
      navigate('/', { replace: true });
    },
    onError: (error: Error) => {
      setErrorMsg(error.message);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    // Validation
    const emptyNames = contributors.some((c) => !c.name.trim());
    if (emptyNames) {
      setErrorMsg('All contributors must have a name.');
      return;
    }

    const invalidPins = contributors.some((c) => !/^\d{6}$/.test(c.pin));
    if (invalidPins) {
      setErrorMsg('All PINs must be exactly 6 numeric digits.');
      return;
    }

    const hasAdmin = contributors.some((c) => c.role === 'admin');
    if (!hasAdmin) {
      setErrorMsg('At least one contributor must be designated as an Admin.');
      return;
    }

    mutation.mutate({
      contributors: contributors.map(({ name, role, pin }) => ({ name: name.trim(), role, pin })),
    });
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-muted/40 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl w-full space-y-8">
        <div className="text-center">
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Money Journey</h1>
          <p className="mt-2 text-muted-foreground">
            Let's set up the people who will be tracking their financial goals.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-4">
            {contributors.map((contributor, index) => (
              <Card key={contributor.id}>
                <CardHeader className="pb-3 flex flex-row items-center justify-between space-y-0">
                  <div>
                    <CardTitle className="text-lg">Contributor {index + 1}</CardTitle>
                    <CardDescription>
                      {contributor.role === 'admin' 
                        ? 'Has full access to all journeys and components.' 
                        : 'Can only view the dashboard and edit their own components.'}
                    </CardDescription>
                  </div>
                  {contributors.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => removeContributor(contributor.id)}
                      className="text-destructive hover:bg-destructive/10"
                      aria-label="Remove contributor"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </CardHeader>
                <CardContent className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor={`name-${contributor.id}`}>Name</Label>
                    <Input
                      id={`name-${contributor.id}`}
                      placeholder="e.g., Alice"
                      value={contributor.name}
                      onChange={(e) => updateContributor(contributor.id, 'name', e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={`role-${contributor.id}`}>Role</Label>
                    <select
                      id={`role-${contributor.id}`}
                      value={contributor.role}
                      onChange={(e) => updateContributor(contributor.id, 'role', e.target.value as Role)}
                      className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    >
                      <option value="admin">Admin</option>
                      <option value="contributor">Contributor</option>
                    </select>
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor={`pin-${contributor.id}`}>Login PIN (6 digits)</Label>
                    <div className="flex gap-2">
                      <Input
                        id={`pin-${contributor.id}`}
                        value={contributor.pin}
                        onChange={(e) => {
                          const val = e.target.value.replace(/\D/g, '').slice(0, 6);
                          updateContributor(contributor.id, 'pin', val);
                        }}
                        maxLength={6}
                        className="font-mono text-lg tracking-widest sm:max-w-[200px]"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        onClick={() => refreshPin(contributor.id)}
                        title="Generate new PIN"
                      >
                        <RefreshCcw className="h-4 w-4" />
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      This PIN will be required to log in. Please remember it!
                    </p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="flex justify-center">
            <Button
              type="button"
              variant="outline"
              onClick={addContributor}
              className="w-full sm:w-auto"
            >
              <Plus className="h-4 w-4 mr-2" />
              Add another contributor
            </Button>
          </div>

          {errorMsg && (
            <div className="p-3 text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-md flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 flex-shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <Button
            type="submit"
            className="w-full"
            size="lg"
            disabled={mutation.isPending}
          >
            {mutation.isPending ? 'Saving...' : 'Complete Setup'}
            {!mutation.isPending && <ArrowRight className="h-4 w-4 ml-2" />}
          </Button>
        </form>
      </div>
    </div>
  );
}
