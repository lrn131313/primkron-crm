-- Invitaţia de dealer pleacă din produs, cu masă cu tot.
--
-- Decizia ownerului, 14 aug 2026: „tu nu poţi invita un dealership, să fie
-- clar. El trebuie să intre pe primkron.ro să se înregistreze, nu vreau
-- opţiunea de invitaţie deoarece e complicat momentan să facem totul bine, să-l
-- facem să-şi şi seteze parola după invitaţie etc."
--
-- Există o singură uşă de intrare: înregistrarea pe site, plata, apoi
-- `provision_self_serve_dealership`. Invitaţia era a doua uşă, şi anume una
-- care năştea firma ÎNAINTE ca omul să-şi fi ales parola — exact drumul pe
-- care apăreau firme cu date goale.
--
-- ## Ce se măsoară înainte de a şterge
--
-- `admin_invites` → 0 rânduri. Conturi cu semnul `invited` → 0. Deci nu e
-- nimeni în mijlocul drumului, prins de ştergerea asta.
--
-- ## Ce NU pleacă
--
-- Cele 20 de rânduri din `admin_audit_log` cu acţiunile `invite_dealership`,
-- `invite_dealership_resend`, `accept_invite` şi `delete_invite`. Jurnalul e
-- istorie, nu funcţionalitate: se citeşte mai departe pe româneşte, iar
-- eticheta lor rămâne în `AdminAuditLog.tsx`, probată de `auditActionLabels`.

-- Declanşatorul de pe `onboarding_progress` care lega invitaţia de firmă.
-- ⚠️ Pe aceeaşi masă stă `trg_firma_devine_activa` (firma iese din „în
--    aşteptare" când configurarea se termină). Acela NU se atinge.
drop trigger if exists trg_link_invite_dealership on public.onboarding_progress;

drop function if exists public.link_invite_dealership();
drop function if exists public.mark_invite_accepted();
drop function if exists public.accept_dealership_invitation();

drop table if exists public.admin_invites;

-- Registrul „cât ţinem fiecare lucru" numără mesele care există. Rândul rămas
-- ar fi arătat o masă fantomă la următoarea verificare.
delete from public.registrul_pastrarii where masa = 'admin_invites';
