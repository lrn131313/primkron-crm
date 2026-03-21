import { Clock, Key, LogOut, Shield, Smartphone } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useResetPassword } from '@/hooks/useProfile';

function SecuritySection() {
  const { resetPassword, isLoading: isResettingPassword } = useResetPassword();

  return (
    <div className="space-y-6">
      {/* Change Password */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Key className="h-5 w-5" />
            Schimbă Parola
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground mb-4">
            Vei primi un email cu un link pentru resetarea parolei.
          </p>
          <Button variant="outline" onClick={resetPassword} disabled={isResettingPassword}>
            <Key className="h-4 w-4 mr-1.5" />
            {isResettingPassword ? 'Se trimite...' : 'Trimite link de resetare'}
          </Button>
        </CardContent>
      </Card>

      {/* 2FA */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Smartphone className="h-5 w-5" />
            Autentificare în doi pași (2FA)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between mb-4">
            <p className="text-sm text-muted-foreground">Status</p>
            <Badge variant="secondary">Inactiv</Badge>
          </div>
          <Button variant="outline" disabled>
            <Smartphone className="h-4 w-4 mr-1.5" />
            Activează 2FA
          </Button>
          <p className="text-xs text-muted-foreground mt-3">Disponibil în curând</p>
        </CardContent>
      </Card>

      {/* Active Sessions — placeholder */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Shield className="h-5 w-5" />
            Sesiuni active
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-3 py-6 text-muted-foreground">
            <Shield className="h-8 w-8" />
            <p className="text-sm">Funcționalitate disponibilă în curând</p>
          </div>
        </CardContent>
      </Card>

      {/* Login History — placeholder */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Clock className="h-5 w-5" />
            Istoric autentificări
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-3 py-6 text-muted-foreground">
            <Clock className="h-8 w-8" />
            <p className="text-sm">Funcționalitate disponibilă în curând</p>
          </div>
        </CardContent>
      </Card>

      {/* Logout all devices */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <LogOut className="h-5 w-5" />
            Deconectare globală
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground mb-4">
            Deconectează-te de pe toate dispozitivele conectate la acest cont.
          </p>
          <Button variant="destructive" disabled>
            <LogOut className="h-4 w-4 mr-1.5" />
            Deconectare de pe toate dispozitivele
          </Button>
          <p className="text-xs text-muted-foreground mt-3">Disponibil în curând</p>
        </CardContent>
      </Card>
    </div>
  );
}

export default SecuritySection;
