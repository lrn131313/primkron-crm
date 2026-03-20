import { Building2, FileText, Mail, MapPin, Palette, Receipt, User, Users, Zap } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { AutomationRulesTab } from '@/components/settings/AutomationRulesTab';
import { BranchesTab } from '@/components/settings/BranchesTab';
import { BrandingTab } from '@/components/settings/BrandingTab';
import { CompanyInfoTab } from '@/components/settings/CompanyInfoTab';
import { DocumentSeriesTab } from '@/components/settings/DocumentSeriesTab';
import { EfacturaSettingsTab } from '@/components/settings/EfacturaSettingsTab';
import { EmailSettingsTab } from '@/components/settings/EmailSettingsTab';
import { ProfileTab } from '@/components/settings/ProfileTab';
import { TeamTab } from '@/components/settings/TeamTab';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/hooks/useAuth';

const OWNER_TABS = [
  { value: 'company', label: 'Firmă', icon: Building2 },
  { value: 'branding', label: 'Branding', icon: Palette },
  { value: 'team', label: 'Echipă', icon: Users },
  { value: 'series', label: 'Serii', icon: FileText },
  { value: 'branches', label: 'Puncte de lucru', icon: MapPin },
  { value: 'automations', label: 'Automatizări', icon: Zap },
  { value: 'email', label: 'Email', icon: Mail },
  { value: 'efactura', label: 'e-Factura', icon: Receipt },
];

const PROFILE_TAB = { value: 'profile', label: 'Profil', icon: User };

const SettingsIndex = () => {
  const { role } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const isOwnerOrAdmin = role === 'owner' || role === 'saas_admin';

  const requestedTab = searchParams.get('tab');
  const ownerTabValues = OWNER_TABS.map((t) => t.value);
  const currentTab =
    requestedTab &&
    (requestedTab === 'profile' || (isOwnerOrAdmin && ownerTabValues.includes(requestedTab)))
      ? requestedTab
      : isOwnerOrAdmin
        ? 'company'
        : 'profile';

  const handleTabChange = (value: string) => {
    setSearchParams({ tab: value });
  };

  const allTabs = isOwnerOrAdmin ? [...OWNER_TABS, PROFILE_TAB] : [PROFILE_TAB];

  return (
    <div className="space-y-4 md:space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold">Setări</h1>
        <p className="text-sm text-muted-foreground">Configurează setările dealership-ului tău.</p>
      </div>

      <Tabs value={currentTab} onValueChange={handleTabChange} className="space-y-4 md:space-y-6">
        {/* Desktop Tabs */}
        <TabsList className="w-full justify-start overflow-x-auto shrink-0 gap-1 hidden sm:flex">
          {isOwnerOrAdmin &&
            OWNER_TABS.map(({ value, label, icon: Icon }) => (
              <TabsTrigger key={value} value={value} className="gap-1.5 px-3 shrink-0">
                <Icon className="h-4 w-4" />
                {label}
              </TabsTrigger>
            ))}
          <TabsTrigger value="profile" className="gap-1.5 px-3 shrink-0">
            <User className="h-4 w-4" />
            Profil
          </TabsTrigger>
        </TabsList>

        {/* Mobile Select */}
        <div className="sm:hidden">
          <Select value={currentTab} onValueChange={handleTabChange}>
            <SelectTrigger className="w-full h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {allTabs.map(({ value, label, icon: Icon }) => (
                <SelectItem key={value} value={value}>
                  <span className="flex items-center gap-2">
                    <Icon className="h-4 w-4" />
                    {label}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {isOwnerOrAdmin && (
          <>
            <TabsContent value="company" className="data-[state=inactive]:hidden">
              <CompanyInfoTab />
            </TabsContent>

            <TabsContent value="branding" className="data-[state=inactive]:hidden">
              <BrandingTab />
            </TabsContent>

            <TabsContent value="team" className="data-[state=inactive]:hidden">
              <TeamTab />
            </TabsContent>

            <TabsContent value="series" className="data-[state=inactive]:hidden">
              <DocumentSeriesTab />
            </TabsContent>

            <TabsContent value="branches" className="data-[state=inactive]:hidden">
              <BranchesTab />
            </TabsContent>

            <TabsContent value="automations" className="data-[state=inactive]:hidden">
              <AutomationRulesTab />
            </TabsContent>

            <TabsContent value="email" className="data-[state=inactive]:hidden">
              <EmailSettingsTab />
            </TabsContent>

            <TabsContent value="efactura" className="data-[state=inactive]:hidden">
              <EfacturaSettingsTab />
            </TabsContent>
          </>
        )}

        <TabsContent value="profile" className="data-[state=inactive]:hidden">
          <ProfileTab />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default SettingsIndex;
