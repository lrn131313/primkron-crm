import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { aratEroarea } from '@/lib/aratEroarea';
import { parseBankAccounts, primaryBankAccount } from '@/lib/bankAccounts';
import { generateInvoiceXml } from '@/lib/efactura/generateInvoiceXml';
import { mapInvoiceToXmlData } from '@/lib/efactura/mapInvoiceToXmlData';
import { queryKeys } from '@/lib/queryKeys';
import { useAuth } from './useAuth';
import type { DealershipInfo } from './useDealershipSettings';
import type { InvoiceWithLines } from './useInvoices';

// ============================================================================
// SPV Settings
// ============================================================================

/**
 * Starea conexiunii la SPV — DACĂ există credenţiale, nu care sunt.
 *
 * Interfaţa nu s-a uitat niciodată la valoarea lor: `anaf_client_secret` şi
 * `anaf_client_id` nu erau citite deloc din rezultat, iar `spv_token` şi
 * `anaf_refresh_token` doar ca `!!valoare`. Cu toate astea, interogarea le
 * cerea pe toate, aşa că orice utilizator care deschidea Setări sau pagina
 * Facturi îşi descărca în browser token-ul SPV şi secretul OAuth ale firmei.
 *
 * Politica de SELECT pe `dealership_settings` e „Users see own dealership
 * settings" — TOŢI membrii dealerului, nu doar proprietarul. Dovedit prin
 * impersonare în baza reală: un agent non-owner a citit `anaf_client_secret`
 * şi `spv_token`. Cu un dealer conectat efectiv la ANAF, asta înseamnă că un
 * angajat de vânzări poate depune sau descărca documente fiscale în numele
 * firmei, din afara aplicaţiei.
 *
 * Booleenele se calculează pe server (vederea `spv_connection_status`), fiindcă
 * PostgREST nu poate calcula unul într-un `select` — dacă întrebam „există?"
 * din client, valoarea tot ar fi călătorit.
 */
export interface SpvSettings {
  are_token: boolean;
  spv_token_saved_at: string | null;
  spv_token_expires_at: string | null;
  spv_test_mode: boolean;
  are_client_id: boolean;
  are_client_secret: boolean;
  are_refresh_token: boolean;
  anaf_token_type: 'manual' | 'oauth2';
  /** Când s-a făcut legătura OAuth. De aici se numără cele 365 de zile. */
  anaf_conectat_la: string | null;
  /**
   * Ce a răspuns ANAF ultima oară când l-am întrebat.
   *
   * 🟥 `null` la `anaf_verificare_ok` NU înseamnă „stricat" şi nici „bun" —
   * înseamnă **n-am întrebat niciodată**. Cele trei stări se arată diferit:
   * a mers · a refuzat · nu ştim. Cine le turteşte în două minte pe una dintre
   * ele.
   */
  anaf_verificat_la: string | null;
  anaf_verificare_ok: boolean | null;
  anaf_verificare_mesaj: string | null;
}

export const useSpvSettings = () => {
  const { profile } = useAuth();

  return useQuery({
    /* Cheia se ia din `queryKeys`, nu se scrie de mână. Scrisă de mână aici şi
       construită acolo, cele două au driftat şi invalidarea nu mai nimerea
       nimic — vezi `src/lib/__tests__/queryKeys.test.ts`. */
    queryKey: queryKeys.spvSettings(profile?.dealership_id),
    queryFn: async (): Promise<SpvSettings | null> => {
      if (!profile?.dealership_id) return null;

      const { data, error } = await supabase
        .from('spv_connection_status')
        .select(
          'are_token, spv_token_saved_at, spv_token_expires_at, spv_test_mode, are_client_id, are_client_secret, are_refresh_token, anaf_token_type, anaf_conectat_la, anaf_verificat_la, anaf_verificare_ok, anaf_verificare_mesaj'
        )
        .eq('dealership_id', profile.dealership_id)
        .single();

      if (error && error.code !== 'PGRST116') throw error;
      if (!data) return null;

      return data as unknown as SpvSettings;
    },
    enabled: !!profile?.dealership_id,
  });
};

/**
 * Comută între mediul de PROBĂ al ANAF și cel REAL.
 *
 * ## Ce se vedea
 *
 * Un dealer conectat cu certificatul trimitea facturi către mediul de probă al
 * ANAF și nu avea de unde să afle. Nicio eroare, nicio pastilă — facturile
 * „plecau", dar nu ajungeau nicăieri unde contează. Singurul indiciu era un
 * cuvânt din mesajul butonului „Testează conexiunea": „(mod test)".
 *
 * ## De ce
 *
 * `spv_test_mode` pornește pe `true` și era scris DOAR de `useSaveSpvToken`,
 * adică doar pe calea tokenului manual. Cine se conecta cu certificatul nu
 * atingea niciodată coloana, deci rămânea pe probă pe vecie. Toate cele 8
 * dealership-uri din bază sunt azi pe `true`.
 *
 * Comparație: un întrerupător care se poate apăsa doar din camera în care nu
 * intri niciodată.
 *
 * De aceea comutatorul își primește propria mutație și stă pe cardul de
 * conexiune, unde îl vede oricine — indiferent pe ce cale s-a conectat.
 */
export const useSetSpvTestMode = () => {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (testMode: boolean) => {
      if (!profile?.dealership_id) throw new Error('No dealership');
      const { error } = await supabase
        .from('dealership_settings')
        .update({ spv_test_mode: testMode })
        .eq('dealership_id', profile.dealership_id);
      if (error) throw error;
      return testMode;
    },
    onSuccess: (testMode) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.spvSettings() });
      toast.success(
        testMode
          ? 'Ai trecut pe mediul de probă ANAF. Facturile NU ajung la Fisc.'
          : 'Ai trecut pe mediul real ANAF. Facturile trimise de acum sunt oficiale.'
      );
    },
    onError: (error) => {
      console.error('Error setting SPV test mode:', error);
      aratEroarea(error, 'Eroare la schimbarea mediului ANAF');
    },
  });
};

export const useSaveSpvToken = () => {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ token, testMode }: { token: string; testMode: boolean }) => {
      if (!profile?.dealership_id) throw new Error('No dealership');

      // First save the token
      const now = new Date();
      const expiresAt = new Date(now);
      expiresAt.setDate(expiresAt.getDate() + 90);

      const { data: existing } = await supabase
        .from('dealership_settings')
        .select('id')
        .eq('dealership_id', profile.dealership_id)
        .single();

      // Secretul merge în `dealership_spv_credentials`, unde aplicaţia poate
      // SCRIE dar nu poate CITI. Metadatele (când, până când, mod test, tip)
      // rămân în setări, fiindcă interfaţa are nevoie de ele.
      const updateData = {
        spv_token_saved_at: now.toISOString(),
        spv_token_expires_at: expiresAt.toISOString(),
        spv_test_mode: testMode,
        anaf_token_type: 'manual',
      } as Record<string, unknown>;

      if (existing) {
        const { error } = await supabase
          .from('dealership_settings')
          .update(updateData)
          .eq('dealership_id', profile.dealership_id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('dealership_settings').insert([
          {
            dealership_id: profile.dealership_id,
            ...updateData,
          },
        ]);
        if (error) throw error;
      }

      // UPDATE, nu upsert: `ON CONFLICT DO UPDATE` cere SELECT pe toată tabela,
      // exact dreptul pe care nu-l avem. Rândul există întotdeauna — îl creează
      // un trigger la înfiinţarea dealership-ului.
      const { error: secretError } = await supabase
        .from('dealership_spv_credentials')
        .update({ spv_token: token, anaf_refresh_token: null })
        .eq('dealership_id', profile.dealership_id);
      if (secretError) throw secretError;

      // Test the token before confirming
      const { data: testResult, error: testError } = await supabase.functions.invoke('anaf-proxy', {
        body: {
          action: 'test_connection',
          dealershipId: profile.dealership_id,
        },
      });

      const isValid = !testError && testResult?.connected === true;

      if (!isValid) {
        // Token invalid — revert: clear token so it doesn't show as connected
        await Promise.all([
          supabase
            .from('dealership_spv_credentials')
            .update({ spv_token: null })
            .eq('dealership_id', profile.dealership_id),
          supabase
            .from('dealership_settings')
            .update({
              spv_token_saved_at: null,
              spv_token_expires_at: null,
            } as Record<string, unknown>)
            .eq('dealership_id', profile.dealership_id),
        ]);

        return { saved: false, valid: false, error: testResult?.error || 'Token invalid' };
      }

      return { saved: true, valid: true };
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.spvSettings() });
      queryClient.invalidateQueries({ queryKey: queryKeys.dealershipSettings() });
      if (result?.valid) {
        toast.success('Conectat cu succes la ANAF SPV!');
      } else {
        toast.error(
          'Token invalid — nu a fost salvat. Generează un token valid din portalul ANAF.',
          { duration: 8000 }
        );
      }
    },
    onError: (error) => {
      console.error('Error saving SPV token:', error);
      aratEroarea(error, 'Eroare la salvarea token-ului SPV');
    },
  });
};

/* Aici stătea `useSaveAnafCredentials`, prin care fiecare dealer îşi salva
 * propriul Client ID / Client Secret. A fost scos: perechea e a PLATFORMEI,
 * una singură pentru toţi clienţii, fiindcă procedura oficială ANAF o cere ca
 * regulă de securitate — „dezvoltatorul software să fie identificat unic
 * printr-un client id şi nu utilizatorii". Ce deosebeşte dealerii e
 * certificatul cu care se autentifică, nu client id-ul.
 *
 * Portiţa pentru un dealer care chiar vrea aplicaţia lui rămâne la nivel de
 * bază (`dealership_settings.anaf_client_id` +
 * `dealership_spv_credentials.anaf_client_secret`), intenţionat fără interfaţă.
 */

/**
 * Întreabă ANAF dacă legătura chiar merge — şi ŢINE MINTE răspunsul.
 *
 * ## Ce se vedea
 *
 * Bandă verde, „Firma ta e conectată", pe un dealer al cărui token e literal
 * `FAKE…`. Apeşi „Verifică legătura" şi primeşti roşu: „Token SPV invalid sau
 * expirat". Două afirmaţii contrare pe acelaşi ecran, în aceeaşi clipă.
 *
 * ## De ce
 *
 * Verdele se lua din `spv_token_expires_at > now()` — din data scrisă lângă
 * token, nu din token. E ca şi cum ai spune că maşina merge fiindcă scrie pe
 * talon că are ITP valabil.
 *
 * Iar butonul afla adevărul de la ANAF şi îl arunca într-o notificare care
 * dispare în cinci secunde. Nimic nu se scria înapoi, deci la următoarea
 * deschidere a paginii ecranul minţea din nou.
 *
 * ## Acum
 *
 * Răspunsul se scrie în bază. Ecranul îl citeşte. Dacă ANAF a refuzat, dealerul
 * VEDE asta pe card, nu află la prima factură care nu pleacă.
 */
export const useTestAnafConnection = () => {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      if (!profile?.dealership_id) throw new Error('No dealership');

      const { data, error } = await supabase.functions.invoke('anaf-proxy', {
        body: {
          action: 'test_connection',
          dealershipId: profile.dealership_id,
        },
      });

      if (error) throw error;
      const raspuns = data as {
        connected: boolean;
        error?: string;
        details?: string;
        testMode?: boolean;
        messageCount?: number;
        cui?: string;
      };

      /* Se scrie ÎNAINTE de notificare, ca ecranul să spună acelaşi lucru şi
         după ce notificarea dispare. Dacă scrierea pică, nu ascundem: mai jos
         se vede că verificarea n-a lăsat urmă. */
      await supabase
        .from('dealership_settings')
        .update({
          anaf_verificat_la: new Date().toISOString(),
          anaf_verificare_ok: raspuns.connected,
          anaf_verificare_mesaj: raspuns.connected
            ? null
            : (raspuns.error ?? 'ANAF nu a confirmat legătura.'),
        } as Record<string, unknown>)
        .eq('dealership_id', profile.dealership_id);

      return raspuns;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.spvSettings() });
      if (data.connected) {
        toast.success('Legătura cu ANAF merge.');
      } else {
        toast.error(data.error || 'ANAF nu a confirmat legătura.');
      }
    },
    onError: (error) => {
      console.error('Error testing ANAF connection:', error);
      aratEroarea(error, 'Nu am putut întreba ANAF. Încearcă din nou.');
    },
  });
};

export const useDisconnectAnaf = () => {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      if (!profile?.dealership_id) throw new Error('No dealership');

      const { error } = await supabase
        .from('dealership_settings')
        .update({
          spv_token_saved_at: null,
          spv_token_expires_at: null,
          anaf_token_type: 'manual',
          anaf_client_id: null,
        } as Record<string, unknown>)
        .eq('dealership_id', profile.dealership_id);

      if (error) throw error;

      const { error: secretError } = await supabase
        .from('dealership_spv_credentials')
        .update({ spv_token: null, anaf_refresh_token: null, anaf_client_secret: null })
        .eq('dealership_id', profile.dealership_id);
      if (secretError) throw secretError;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.spvSettings() });
      queryClient.invalidateQueries({ queryKey: queryKeys.dealershipSettings() });
      toast.success('Deconectat de la ANAF SPV');
    },
    onError: (error) => {
      console.error('Error disconnecting ANAF:', error);
      aratEroarea(error, 'Eroare la deconectare');
    },
  });
};

export const useRefreshAnafToken = () => {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      if (!profile?.dealership_id) throw new Error('No dealership');

      const { data, error } = await supabase.functions.invoke('anaf-proxy', {
        body: {
          action: 'refresh_token',
          dealershipId: profile.dealership_id,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.spvSettings() });
      toast.success('Token ANAF reînnoit cu succes');
    },
    onError: (error) => {
      console.error('Error refreshing ANAF token:', error);
      aratEroarea(error, 'Eroare la reînnoirea token-ului. Re-autentifică-te cu ANAF.');
    },
  });
};

// ============================================================================
// Invoice XML Generation (MVP - download XML file)
// ============================================================================

/**
 * Traducerea factură → XML e ACUM UNA SINGURĂ, în `@/lib/efactura/mapInvoiceToXmlData`.
 *
 * Aici exista o a doua copie, care producea alt document decât cea din
 * `InvoiceDetailPage`: storno 381 vs 380, proformă 380 vs 325, TVA 0% `O` vs
 * `E`, altă unitate de măsură, alt cod de plată. Arhiva „de audit" descria deci
 * un act diferit de cel descărcat de utilizator.
 */

// ============================================================================
// XML Storage helpers
// ============================================================================

/**
 * Upload XML string to Supabase Storage bucket `efactura-xml`.
 * Returns the storage path on success.
 */
async function uploadXmlToStorage(
  dealershipId: string,
  invoiceNumber: string,
  xml: string
): Promise<string> {
  const timestamp = Date.now();
  const safeName = invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '_');
  const storagePath = `${dealershipId}/${safeName}_${timestamp}.xml`;

  const blob = new Blob([xml], { type: 'application/xml' });
  const { error } = await supabase.storage.from('efactura-xml').upload(storagePath, blob, {
    contentType: 'application/xml',
    upsert: false,
  });

  if (error) throw error;
  return storagePath;
}

/**
 * Generate XML, upload to Storage for audit, and trigger browser download.
 */
export const useGenerateInvoiceXml = () => {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      invoice,
      dealership,
    }: {
      invoice: InvoiceWithLines;
      dealership: DealershipInfo;
    }) => {
      if (!profile?.dealership_id) throw new Error('No dealership');

      const xmlData = mapInvoiceToXmlData(invoice, dealership);
      const xml = generateInvoiceXml(xmlData);

      // Upload to Supabase Storage for audit trail
      const storagePath = await uploadXmlToStorage(
        profile.dealership_id,
        invoice.invoice_number,
        xml
      );

      // Save storage path on the invoice record
      const { error: updateError } = await supabase
        .from('invoices')
        .update({ xml_storage_path: storagePath })
        .eq('id', invoice.id);

      if (updateError) {
        console.error('Failed to save xml_storage_path:', updateError);
      }

      // Trigger file download
      const blob = new Blob([xml], { type: 'application/xml' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `efactura_${invoice.invoice_number}.xml`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      return xml;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.invoices() });
      queryClient.invalidateQueries({ queryKey: queryKeys.invoice() });
      toast.success('Fișier XML generat, salvat și descărcat');
    },
    onError: (error) => {
      console.error('Error generating XML:', error);
      aratEroarea(error, 'Eroare la generarea XML');
    },
  });
};

/**
 * Download the stored XML file from Supabase Storage (audit copy).
 */
export const useDownloadStoredXml = () => {
  return useMutation({
    mutationFn: async ({
      storagePath,
      invoiceNumber,
    }: {
      storagePath: string;
      invoiceNumber: string;
    }) => {
      const { data, error } = await supabase.storage.from('efactura-xml').download(storagePath);

      if (error) throw error;
      if (!data) throw new Error('Fișierul nu a fost găsit');

      const url = URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `efactura_${invoiceNumber}.xml`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    },
    onSuccess: () => {
      toast.success('XML salvat descărcat');
    },
    onError: (error) => {
      console.error('Error downloading stored XML:', error);
      aratEroarea(error, 'Eroare la descărcarea XML-ului salvat');
    },
  });
};

/**
 * Store an immutable audit copy of the XML when invoice is marked as "sent".
 * This creates a separate file with "_sent" suffix so the exact XML sent to ANAF is preserved.
 */
export const useStoreAuditXml = () => {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      invoice,
      dealership,
    }: {
      invoice: InvoiceWithLines;
      dealership: DealershipInfo;
    }) => {
      if (!profile?.dealership_id) throw new Error('No dealership');

      const xmlData = mapInvoiceToXmlData(invoice, dealership);
      const xml = generateInvoiceXml(xmlData);

      // Upload immutable audit copy with "_sent" suffix
      const timestamp = Date.now();
      const safeName = invoice.invoice_number.replace(/[^a-zA-Z0-9_-]/g, '_');
      const auditPath = `${profile.dealership_id}/${safeName}_sent_${timestamp}.xml`;

      const blob = new Blob([xml], { type: 'application/xml' });
      const { error: uploadError } = await supabase.storage
        .from('efactura-xml')
        .upload(auditPath, blob, {
          contentType: 'application/xml',
          upsert: false,
        });

      if (uploadError) throw uploadError;

      return auditPath;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.invoices() });
      queryClient.invalidateQueries({ queryKey: queryKeys.invoice() });
    },
    onError: (error) => {
      console.error('Error storing audit XML:', error);
      // Non-blocking: don't prevent the status change
    },
  });
};

/**
 * Trimite factura la ANAF, cu adevărat.
 *
 * ## Ce înlocuiește
 *
 * Până acum, „Trimite e-Factura" descărca XML-ul pe calculator și deschidea un
 * dialog în care omul lipea de mână indexul primit din portalul ANAF. Adică
 * portalul rămânea deschis lângă aplicație, iar aplicația credea pe cuvânt ce
 * i se tasta.
 *
 * ## Ordinea contează
 *
 * Copia de audit se urcă **înainte** de trimitere. Dacă ANAF acceptă, trebuie
 * să putem arăta peste ani exact ce am trimis; dacă urcarea ar fi după, o pană
 * de rețea la momentul greșit ne-ar lăsa cu o factură la Fisc și fără dovadă.
 * Invers e ieftin: o copie în plus pentru o factură care n-a plecat.
 *
 * ## Respingerea se scrie pe factură, nu doar în ecran
 *
 * Un refuz de la ANAF vine pe o factură cu **număr fiscal deja consumat**, care
 * nu se poate lăsa cu goluri. Motivul se salvează în `anaf_error_message`, ca
 * să fie acolo și mâine, nu doar în notificarea care dispare în trei secunde.
 */
export const useTrimiteFacturaLaAnaf = () => {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      invoice,
      dealership,
    }: {
      invoice: InvoiceWithLines;
      dealership: DealershipInfo;
    }) => {
      if (!profile?.dealership_id) throw new Error('No dealership');

      const xml = generateInvoiceXml(mapInvoiceToXmlData(invoice, dealership));
      const storagePath = await uploadXmlToStorage(
        profile.dealership_id,
        `${invoice.invoice_number}_sent`,
        xml
      );

      const { data, error } = await supabase.functions.invoke('anaf-proxy', {
        body: { action: 'upload', xml, dealershipId: profile.dealership_id },
      });
      if (error) throw new Error(error.message || 'Nu am putut ajunge la ANAF');
      if (data?.error) throw new Error(String(data.error));

      const raspuns = data as {
        ok: boolean;
        index_incarcare: string | null;
        errors: string[];
      };

      if (!raspuns.ok) {
        const motiv = raspuns.errors.join('\n') || 'ANAF a respins factura fără să spună de ce.';
        await supabase
          .from('invoices')
          .update({
            anaf_status: 'rejected',
            anaf_error_message: motiv,
            xml_storage_path: storagePath,
          })
          .eq('id', invoice.id);
        throw new Error(motiv);
      }

      await supabase
        .from('invoices')
        .update({
          anaf_status: 'sent',
          anaf_index_incarcare: raspuns.index_incarcare,
          anaf_upload_time: new Date().toISOString(),
          anaf_error_message: null,
          xml_storage_path: storagePath,
        })
        .eq('id', invoice.id);

      return raspuns;
    },
    onSuccess: (raspuns) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.invoices() });
      queryClient.invalidateQueries({ queryKey: queryKeys.invoice() });
      toast.success(
        `Factura a plecat la ANAF. Număr de încărcare: ${raspuns.index_incarcare ?? '—'}`
      );
    },
    onError: (error: Error) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.invoices() });
      queryClient.invalidateQueries({ queryKey: queryKeys.invoice() });
      toast.error(error.message, { duration: 12000 });
    },
  });
};

/**
 * Întreabă ANAF ce s-a întâmplat cu o factură trimisă.
 *
 * ANAF răspunde cu un singur cuvânt în `stare`:
 *   `ok`             → primită și validată
 *   `nok`            → respinsă; motivul se descarcă separat
 *   `in prelucrare`  → încă se uită la ea; nu e nici bine, nici rău
 *
 * Doar primele două schimbă ceva. „În prelucrare" lasă factura pe `sent` — a
 * scrie altceva ar însemna să inventăm un răspuns pe care nu l-am primit.
 */
export const useVerificaStareaLaAnaf = () => {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      invoiceId,
      indexIncarcare,
    }: {
      invoiceId: string;
      indexIncarcare: string;
    }) => {
      if (!profile?.dealership_id) throw new Error('No dealership');

      const { data, error } = await supabase.functions.invoke('anaf-proxy', {
        body: { action: 'status', indexIncarcare, dealershipId: profile.dealership_id },
      });
      if (error) throw new Error(error.message || 'Nu am putut ajunge la ANAF');
      if (data?.error) throw new Error(String(data.error));

      const raspuns = data as {
        ok: boolean;
        stare: string | null;
        id_descarcare: string | null;
        errors: string[];
      };

      if (!raspuns.ok && raspuns.stare === null) {
        throw new Error(raspuns.errors.join('\n') || 'ANAF a răspuns ceva ce nu am putut citi.');
      }

      if (raspuns.stare === 'ok') {
        await supabase
          .from('invoices')
          .update({ anaf_status: 'accepted', anaf_error_message: null })
          .eq('id', invoiceId);
      } else if (raspuns.stare === 'nok') {
        await supabase
          .from('invoices')
          .update({
            anaf_status: 'rejected',
            /* Motivele vin acum odată cu starea: `anaf-proxy` descarcă arhiva
               de respingere şi scoate erorile. Textul de rezervă rămâne pentru
               cazul în care chiar ANAF n-a spus nimic. */
            anaf_error_message:
              raspuns.errors.join('\n') || 'ANAF a respins factura, fără să precizeze motivul.',
          })
          .eq('id', invoiceId);
      }

      return raspuns;
    },
    onSuccess: (raspuns) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.invoices() });
      queryClient.invalidateQueries({ queryKey: queryKeys.invoice() });
      if (raspuns.stare === 'ok') toast.success('ANAF a acceptat factura.');
      else if (raspuns.stare === 'nok') toast.error('ANAF a respins factura.');
      else toast.info('ANAF încă se uită la factură. Mai încearcă peste câteva minute.');
    },
    onError: (error: Error) => {
      aratEroarea(error, 'Nu s-a putut întreba ANAF despre factură.');
    },
  });
};

/**
 * Update ANAF status on an invoice (manual update for MVP).
 */
export const useUpdateAnafStatus = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      invoiceId,
      status,
      indexIncarcare,
      errorMessage,
    }: {
      invoiceId: string;
      status: string;
      indexIncarcare?: string;
      errorMessage?: string;
    }) => {
      const updateData: Record<string, unknown> = {
        anaf_status: status,
        updated_at: new Date().toISOString(),
      };

      if (indexIncarcare) {
        updateData.anaf_index_incarcare = indexIncarcare;
      }
      if (status === 'sent') {
        updateData.anaf_upload_time = new Date().toISOString();
      }
      if (errorMessage) {
        updateData.anaf_error_message = errorMessage;
      }

      const { error } = await supabase.from('invoices').update(updateData).eq('id', invoiceId);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.invoices() });
      toast.success('Status ANAF actualizat');
    },
    onError: (error) => {
      console.error('Error updating ANAF status:', error);
      aratEroarea(error, 'Eroare la actualizarea statusului ANAF');
    },
  });
};
