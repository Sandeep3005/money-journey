/**
 * PinLogin — Screen 2 of the 4-screen flow (D-20, AUTH-03).
 *
 * Shown every session (when setupComplete === true but no user in authStore).
 * User selects their name from a dropdown and enters their 6-digit PIN.
 */
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { LogIn, ShieldAlert } from 'lucide-react';

interface ContributorInfo {
  id: number;
  name: string;
  role: 'admin' | 'contributor';
}

export default function PinLogin() {
  const navigate = useNavigate();
  const { login } = useAuth();
  
  const [selectedContributorId, setSelectedContributorId] = useState<number | ''>('');
  const [pin, setPin] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Fetch contributors to populate the dropdown
  const { data: contributors, isLoading } = useQuery<ContributorInfo[]>({
    queryKey: ['contributors-list'],
    queryFn: async () => {
      const res = await fetch('/api/setup/contributors');
      if (!res.ok) throw new Error('Failed to fetch contributors');
      return res.json();
    },
  });

  // Auto-select the first contributor when the list loads
  useEffect(() => {
    if (contributors && contributors.length > 0 && selectedContributorId === '') {
      setSelectedContributorId(contributors[0].id);
    }
  }, [contributors, selectedContributorId]);

  const loginMutation = useMutation({
    mutationFn: async (payload: { contributorId: number; pin: string }) => {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Invalid credentials');
      }
      return res.json();
    },
    onSuccess: (data) => {
      // 1. Set global AuthContext state (syncs with authStore for loaders)
      login({
        id: data.id,
        name: data.name,
        role: data.role,
      });
      // 2. Redirect to root (Gate 3 redirects to journeys/dashboard)
      navigate('/', { replace: true });
    },
    onError: (error: Error) => {
      setErrorMsg(error.message);
      setPin(''); // Clear PIN on error
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (selectedContributorId === '') {
      setErrorMsg('Please select a profile.');
      return;
    }

    if (!/^\d{6}$/.test(pin)) {
      setErrorMsg('PIN must be exactly 6 digits.');
      return;
    }

    loginMutation.mutate({
      contributorId: selectedContributorId,
      pin,
    });
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-muted/40 py-12 px-4 sm:px-6 lg:px-8">
      <Card className="w-full max-w-md shadow-lg border-muted/60">
        <CardHeader className="text-center space-y-2 pb-6">
          <CardTitle className="text-3xl font-bold tracking-tight">Money Journey</CardTitle>
          <CardDescription className="text-base">
            Select your profile and enter your PIN to continue.
          </CardDescription>
        </CardHeader>
        
        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="contributor">Profile</Label>
              <select
                id="contributor"
                value={selectedContributorId}
                onChange={(e) => setSelectedContributorId(e.target.value === '' ? '' : Number(e.target.value))}
                disabled={isLoading}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base shadow-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isLoading ? (
                  <option value="">Loading profiles...</option>
                ) : contributors?.length === 0 ? (
                  <option value="">No profiles found</option>
                ) : (
                  contributors?.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="pin">PIN</Label>
              <Input
                id="pin"
                type="password"
                inputMode="numeric"
                pattern="\d*"
                autoComplete="current-password"
                placeholder="••••••"
                value={pin}
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, '').slice(0, 6);
                  setPin(val);
                }}
                maxLength={6}
                disabled={isLoading}
                className="text-center text-2xl tracking-widest font-mono h-12"
              />
            </div>

            {errorMsg && (
              <div className="p-3 text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-md flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 flex-shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}
          </CardContent>

          <CardFooter>
            <Button
              type="submit"
              className="w-full h-12 text-lg font-medium"
              disabled={loginMutation.isPending || isLoading || selectedContributorId === ''}
            >
              {loginMutation.isPending ? 'Authenticating...' : 'Log In'}
              {!loginMutation.isPending && <LogIn className="h-5 w-5 ml-2" />}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
