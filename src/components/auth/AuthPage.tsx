import { useState } from 'react';
import logo from '@/assets/logos/logo-primkron.png';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ForgotPasswordForm } from './ForgotPasswordForm';
import { LoginForm } from './LoginForm';

export const AuthPage = () => {
  const [showForgotPassword, setShowForgotPassword] = useState(false);

  if (showForgotPassword) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center space-y-4">
            <div className="flex justify-center">
              <img src={logo} alt="Logo" className="h-12 w-auto" />
            </div>
          </CardHeader>
          <CardContent>
            <ForgotPasswordForm onBack={() => setShowForgotPassword(false)} />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center space-y-4">
          <div className="flex justify-center">
            <img src={logo} alt="Logo" className="h-12 w-auto" />
          </div>
          <div>
            <CardTitle className="text-2xl">Bine ai venit!</CardTitle>
            <CardDescription>Autentifică-te pentru a continua</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <LoginForm onForgotPassword={() => setShowForgotPassword(true)} />
        </CardContent>
      </Card>
    </div>
  );
};
