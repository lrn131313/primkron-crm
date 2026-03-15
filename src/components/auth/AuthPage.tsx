import { useState } from 'react';
import logo from '@/assets/logos/logo-primkron.png';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EmailConfirmationPending } from './EmailConfirmationPending';
import { ForgotPasswordForm } from './ForgotPasswordForm';
import { LoginForm } from './LoginForm';
import { RegisterForm } from './RegisterForm';

export const AuthPage = () => {
  const [pendingConfirmationEmail, setPendingConfirmationEmail] = useState<string | null>(null);
  const [showForgotPassword, setShowForgotPassword] = useState(false);

  if (pendingConfirmationEmail) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <EmailConfirmationPending
          email={pendingConfirmationEmail}
          onBack={() => setPendingConfirmationEmail(null)}
        />
      </div>
    );
  }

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
            <CardDescription>
              Autentifică-te sau creează un cont nou pentru a continua
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="login" className="w-full">
            <TabsList className="grid w-full grid-cols-2 mb-6">
              <TabsTrigger value="login">Autentificare</TabsTrigger>
              <TabsTrigger value="register">Înregistrare</TabsTrigger>
            </TabsList>
            <TabsContent value="login" className="min-h-[280px]">
              <LoginForm onForgotPassword={() => setShowForgotPassword(true)} />
            </TabsContent>
            <TabsContent value="register" className="min-h-[340px]">
              <RegisterForm onSuccess={(email) => setPendingConfirmationEmail(email)} />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
};
