# Cum trimit un anunț în clopoțelul dealerilor

Clopoțelul din bara de sus a CRM-ului e, de pe 16 august 2026, un singur
lucru: **canalul PRIMKRON → dealeri**. Nimic nu mai scrie în el automat.

Deocamdată anunțurile se trimit din Claude Code. Ecranul din panoul de
administrare vine mai târziu.

## Trimiterea

Cere-i lui Claude „trimite un anunț" și dă-i textul. El rulează:

```sql
select public.trimite_anunt(
  'Titlul, scurt',
  'Mesajul. O propoziție, două — se afișează pe un singur rând, restul se taie.',
  '/masini',                                -- link opțional, poate fi null
  null                                      -- null = toate firmele
);
```

Funcția întoarce **câți oameni au primit anunțul**. Dacă întoarce 0, nu s-a
trimis nimănui — verifică-ți filtrul.

### Doar unei firme

Pune id-ul firmei în locul lui `null` de pe ultima poziție:

```sql
select public.trimite_anunt('Titlu', 'Mesaj', null, '<id-ul firmei>');
```

## Cine primește

Fiecare **cont activ** al fiecărei **firme active**, mai puțin adminii de
platformă (ei nu văd clopoțelul).

O firmă fără abonament e oprită, iar oamenii ei nici nu pot intra în
aplicație — deci nu are rost să li se scrie. Dacă firma se reactivează, nu
primește retroactiv anunțurile din perioada în care a fost oprită.

## Linkul

Linkul e **opțional**. Dacă îl pui, trebuie să înceapă cu una dintre rutele
aplicației: `/dashboard`, `/masini`, `/clienti`, `/vanzari`, `/facturi`,
`/documente`, `/alerte`, `/service`, `/rapoarte`, `/mesaje`, `/setari`,
`/calendar`, `/sarcini`, `/pipeline`, `/test-drive`, `/comparare`,
`/administrare`.

⚠️ Un link către altceva (o adresă din afară, sau o rută care nu există) e
**ignorat în tăcere** la clic — omul apasă și nu se întâmplă nimic. Mai bine
îl lași gol decât să pui unul greșit.

## Cum îl vede dealerul

Clopoțelul capătă o bulină cu numărul de anunțuri necitite. Rândul se
deschide pe loc, fără reîncărcare (sincronizare în timp real). Poate marca
citit sau poate închide anunțul cu ✕.

Când n-are nimic, clopoțelul scrie: *„Niciun anunț deocamdată — Aici
primești noutățile despre aplicație de la PRIMKRON."*

## Ce NU face

- **Nu trimite e-mail.** Doar clopoțelul din aplicație.
- **Nu poate fi oprit de dealer.** Nu mai există comutatoare de notificări în
  Setări — la anunțurile de la furnizorul aplicației nu te dezabonezi.
- **Nu se poate trimite din interfață.** Doar `service_role`; un cont de
  dealer, chiar patron, primește `42501 permission denied`. Probat.

## Ștergerea unui anunț trimis greșit

```sql
delete from public.notifications where title = 'Titlul greșit';
```

Dispare de pe ecranele tuturor imediat, tot prin sincronizarea în timp real.
