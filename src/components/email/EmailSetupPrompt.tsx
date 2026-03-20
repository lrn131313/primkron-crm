import { useState } from 'react';
import { Loader2, Mail, CheckCircle2, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useEmailAccounts, useCheckEmailHandle } from '@/hooks/useEmailAccounts';
import { useAuth } from '@/hooks/useAuth';

interface EmailSetupPromptProps {
  dealershipId: string;
  dealershipHandle?: string;
}

export function EmailSetupPrompt({ dealershipId, dealershipHandle }: EmailSetupPromptProps) {
  const { user } = useAuth();
  const { createAccount, isCreating } = useEmailAccounts(dealershipId);
  const [handle, setHandle] = useState('');
  const { data: isAvailable, isLoading: isChecking } = useCheckEmailHandle(handle);

  const fullAddress = handle
    ? `${handle}${dealershipHandle ? `-${dealershipHandle}` : ''}@primkron.ro`
    : '';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!handle || !isAvailable) return;

    await createAccount({
      email_handle: handle + (dealershipHandle ? `-${dealershipHandle}` : ''),
      display_name: user?.user_metadata?.full_name || handle,
      user_id: user?.id,
      is_primary: false,
    });
  };

  return (
    <div className="flex items-center justify-center h-full p-8">
      <Card className="w-full max-w-md rounded-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
            <Mail className="h-6 w-6 text-primary" />
          </div>
          <CardTitle>Configurează Email</CardTitle>
          <CardDescription>
            Alege un handle pentru adresa ta de email
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email-handle">Handle</Label>
              <Input
                id="email-handle"
                placeholder="ion.popescu"
                value={handle}
                onChange={(e) => setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9]/g, ''))}
                className="rounded-md"
                minLength={3}
                maxLength={30}
              />
              {handle.length >= 3 && (
                <div className="flex items-center gap-1.5 text-sm">
                  {isChecking ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
                  ) : isAvailable ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-green-600" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5 text-destructive" />
                  )}
                  <span className={isAvailable ? 'text-green-600' : 'text-destructive'}>
                    {isChecking
                      ? 'Se verifică...'
                      : isAvailable
                        ? 'Disponibil'
                        : 'Indisponibil'}
                  </span>
                </div>
              )}
            </div>

            {fullAddress && (
              <div className="rounded-md bg-muted/50 px-3 py-2 text-sm">
                <span className="text-muted-foreground">Adresa ta va fi: </span>
                <span className="font-medium">{fullAddress}</span>
              </div>
            )}

            <Button
              type="submit"
              className="w-full rounded-md"
              disabled={isCreating || !handle || handle.length < 3 || !isAvailable}
            >
              {isCreating ? (
                <>
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                  Se creează...
                </>
              ) : (
                'Activează email'
              )}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
