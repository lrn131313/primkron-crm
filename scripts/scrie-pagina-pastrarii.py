"""Compune pagina „Cât ţinem datele" din registrul din bază."""
import html
import json
import pathlib

S = pathlib.Path('/tmp/claude-1000/-home-lrn-Projects-CRM-dealership-companion/'
                 '3e754dc0-d7cf-402c-a6e1-79ecff36ddda/scratchpad')
randuri = json.loads((S / 'registru-db.json').read_text(encoding='utf-8'))

date = json.dumps(randuri, ensure_ascii=False, separators=(',', ':'))
cu_ceas = sum(1 for r in randuri if r['termen_luni'])
mese = len({r['masa'] for r in randuri})
moare = sum(1 for r in randuri if r['moare_cu_firma'])
pe_clase = {}
for r in randuri:
    pe_clase[r['clasa']] = pe_clase.get(r['clasa'], 0) + 1

CAP = """<title>Cât ținem datele</title>
<style>
:root{
  --hartie:#F2F1ED; --hartie-2:#E9E8E2; --cerneala:#1B2430; --cerneala-2:#4A5663;
  --linie:#D6D5CE; --linie-2:#C2C1B8;
  --stampila:#8C2F27; --pastrat:#2F5D50; --ochre:#A8712A;
  --umbra:rgba(27,36,48,.07);
}
@media (prefers-color-scheme:dark){
  :root:not([data-theme="light"]){
    --hartie:#141820; --hartie-2:#1C222C; --cerneala:#E8E7E1; --cerneala-2:#A3ADB9;
    --linie:#2A3038; --linie-2:#3A424D;
    --stampila:#D4756A; --pastrat:#79B39C; --ochre:#D3A05E;
    --umbra:rgba(0,0,0,.35);
  }
}
:root[data-theme="dark"]{
  --hartie:#141820; --hartie-2:#1C222C; --cerneala:#E8E7E1; --cerneala-2:#A3ADB9;
  --linie:#2A3038; --linie-2:#3A424D;
  --stampila:#D4756A; --pastrat:#79B39C; --ochre:#D3A05E;
  --umbra:rgba(0,0,0,.35);
}

*{box-sizing:border-box}
body{
  margin:0; background:var(--hartie); color:var(--cerneala);
  font:16px/1.65 Georgia,'Iowan Old Style','Times New Roman',serif;
  -webkit-font-smoothing:antialiased;
}
.folie{max-width:1080px;margin:0 auto;padding:clamp(28px,5vw,64px) clamp(18px,4vw,40px) 96px}

h1{
  font-size:clamp(2rem,5.5vw,3.1rem); line-height:1.05; margin:0 0 .5rem;
  font-weight:400; letter-spacing:-.015em; text-wrap:balance;
}
h2{
  font-size:clamp(1.25rem,2.6vw,1.6rem); font-weight:400; letter-spacing:-.01em;
  margin:0; text-wrap:balance;
}
h3{font-size:1.05rem;font-weight:700;margin:0;letter-spacing:-.005em}
p{margin:0}
a{color:inherit}

.eticheta{
  font:600 11px/1 ui-sans-serif,system-ui,sans-serif; letter-spacing:.14em;
  text-transform:uppercase; color:var(--cerneala-2);
}
.subtitlu{color:var(--cerneala-2);font-size:1.05rem;max-width:62ch;margin-top:.35rem}

section{margin-top:clamp(40px,6vw,72px)}
.antet-sectiune{display:flex;flex-direction:column;gap:.35rem;margin-bottom:1.25rem}

/* ---- răspunsul scurt ---- */
.raspuns{
  display:grid; gap:1px; background:var(--linie);
  border:1px solid var(--linie); border-radius:2px; overflow:hidden;
  grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));
}
.raspuns > div{background:var(--hartie-2);padding:1.15rem 1.25rem;display:flex;flex-direction:column;gap:.3rem}
.cifra{font-size:2.1rem;line-height:1;font-variant-numeric:tabular-nums}
.cifra.rosu{color:var(--stampila)} .cifra.verde{color:var(--pastrat)}
.raspuns small{font:400 13.5px/1.45 ui-sans-serif,system-ui,sans-serif;color:var(--cerneala-2)}

/* ---- cele două ceasuri ---- */
.ceasuri{display:grid;gap:1.25rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr))}
.ceas{
  border:1px solid var(--linie); border-left:3px solid var(--stampila);
  border-radius:2px; padding:1.15rem 1.3rem; background:var(--hartie-2);
  display:flex; flex-direction:column; gap:.55rem;
}
.ceas.doi{border-left-color:var(--ochre)}
.ceas p{font-size:.95rem;color:var(--cerneala-2)}

/* ---- unelte ---- */
.unelte{
  display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;
  margin-bottom:1rem;position:sticky;top:0;z-index:5;
  background:var(--hartie);padding:.75rem 0;border-bottom:1px solid var(--linie);
}
input[type="search"]{
  flex:1 1 240px;min-width:0;font:400 15px/1.4 ui-sans-serif,system-ui,sans-serif;
  padding:.5rem .7rem;border:1px solid var(--linie-2);border-radius:2px;
  background:var(--hartie-2);color:var(--cerneala);
}
input[type="search"]::placeholder{color:var(--cerneala-2)}
.filtru{
  font:600 12px/1 ui-sans-serif,system-ui,sans-serif;letter-spacing:.06em;
  padding:.55rem .75rem;border:1px solid var(--linie-2);border-radius:2px;
  background:transparent;color:var(--cerneala-2);cursor:pointer;
}
.filtru[aria-pressed="true"]{background:var(--cerneala);color:var(--hartie);border-color:var(--cerneala)}
:focus-visible{outline:2px solid var(--ochre);outline-offset:2px}

/* ---- registrul ---- */
.masa-cadru{overflow-x:auto;border:1px solid var(--linie);border-radius:2px}
table{border-collapse:collapse;width:100%;min-width:640px}
thead th{
  font:600 11px/1 ui-sans-serif,system-ui,sans-serif;letter-spacing:.12em;
  text-transform:uppercase;color:var(--cerneala-2);text-align:left;
  padding:.7rem .85rem;background:var(--hartie-2);border-bottom:1px solid var(--linie-2);
  white-space:nowrap;
}
tbody tr{border-bottom:1px solid var(--linie)}
tbody tr:last-child{border-bottom:0}
tbody tr.ascuns{display:none}
td{padding:.7rem .85rem;vertical-align:top;font-size:.93rem}
td.nume{
  font:500 13px/1.5 ui-monospace,'SF Mono','Cascadia Code',Menlo,monospace;
  white-space:nowrap;
}
td.termen{font-variant-numeric:tabular-nums;white-space:nowrap;font-size:.9rem}
td.termen.fara{color:var(--pastrat)}
td.termen.are{color:var(--stampila)}
td.ce{color:var(--cerneala-2);min-width:22ch}
.semn{
  display:inline-block;font:600 10px/1 ui-sans-serif,system-ui,sans-serif;
  letter-spacing:.08em;text-transform:uppercase;padding:.25em .45em;border-radius:2px;
  border:1px solid currentColor;margin-left:.4em;vertical-align:1px;
}
.semn.limita{color:var(--ochre)}
.semn.cade{color:var(--stampila)}

/* ---- grupe ---- */
.grupa{margin-top:2.25rem}
.grupa-cap{display:flex;flex-wrap:wrap;align-items:baseline;gap:.6rem;margin-bottom:.6rem}
.grupa-cap .n{font:600 12px/1 ui-sans-serif,system-ui,sans-serif;color:var(--cerneala-2)}
.grupa p.lamurire{font-size:.95rem;color:var(--cerneala-2);margin-bottom:.9rem;max-width:64ch}

/* ---- lege / întrebări ---- */
.lege{border-left:3px solid var(--pastrat);padding:.15rem 0 .15rem 1.15rem;max-width:64ch}
.lege + .lege{margin-top:1.1rem}
ol.intrebari{margin:0;padding-left:1.35rem;display:flex;flex-direction:column;gap:1rem;max-width:66ch}
ol.intrebari li{padding-left:.25rem}
ol.intrebari strong{display:block;margin-bottom:.15rem}
ol.intrebari span{color:var(--cerneala-2);font-size:.95rem}

.temelie{margin-top:clamp(48px,7vw,80px);padding-top:1.5rem;border-top:1px solid var(--linie);
  font:400 13.5px/1.6 ui-sans-serif,system-ui,sans-serif;color:var(--cerneala-2);max-width:66ch}
code{font:500 .88em/1 ui-monospace,'SF Mono',Menlo,monospace;
  background:var(--hartie-2);padding:.15em .35em;border-radius:2px}
@media (prefers-reduced-motion:no-preference){
  tbody tr{transition:background .12s ease}
}
tbody tr:hover{background:var(--hartie-2)}
</style>
"""


def e(t):
    return html.escape(t or '')


CLASE = {
    'dealer': ('Munca dealerului', 'Fără ceas propriu. Cât timp plătește, rămâne. '
                                   'Piere doar prin regula de 90 de zile.'),
    'urma': ('Urme despre folosire', 'Jurnale despre cum e folosită aplicația. '
                                     'Au ceas propriu, care merge și cât timp firma plătește.'),
    'platforma': ('Ale PRIMKRON', 'Nu sunt ale dealerului și nu pier odată cu el.'),
    'efemer': ('Se sting singure', 'Pe expirare sau pe eveniment, nu pe vârstă.'),
}


def luni(n):
    if n is None:
        return 'fără ceas'
    if n == 1:
        return '1 lună'
    if n < 20:
        return f'{n} luni'
    return f'{n} de luni'


grupe = []
for clasa in ('dealer', 'urma', 'platforma', 'efemer'):
    lot = [r for r in randuri if r['clasa'] == clasa]
    if not lot:
        continue
    titlu, lamurire = CLASE[clasa]
    rr = []
    for r in sorted(lot, key=lambda x: (x['masa'], x['regula'])):
        nume = r['masa'] if r['regula'] == 'implicita' else f"{r['masa']} · {r['regula']}"
        semne = ''
        if r['nesigur']:
            semne += '<span class="semn limita" title="aleasă la limită, spre partea sigură">la limită</span>'
        if r['moare_cu_firma']:
            semne += '<span class="semn cade" title="piere odată cu firma, la 90 de zile">90 z</span>'
        ce = r['ce_tine']
        if len(ce) > 230:
            ce = ce[:227] + '…'
        clasa_t = 'are' if r['termen_luni'] else 'fara'
        rr.append(
            f'<tr data-c="{clasa}" data-t="{e((nume + " " + r["ce_tine"]).lower())}">'
            f'<td class="nume">{e(nume)}{semne}</td>'
            f'<td class="termen {clasa_t}">{luni(r["termen_luni"])}</td>'
            f'<td class="ce">{e(ce)}</td></tr>'
        )
    grupe.append(f"""<div class="grupa" data-grupa="{clasa}">
<div class="grupa-cap"><h3>{titlu}</h3><span class="n">{len(lot)} reguli</span></div>
<p class="lamurire">{lamurire}</p>
<div class="masa-cadru"><table>
<thead><tr><th>masă</th><th>ceas propriu</th><th>ce ține</th></tr></thead>
<tbody>{''.join(rr)}</tbody></table></div></div>""")

CORP = f"""<div class="folie">
<header>
  <p class="eticheta">PrimKron · registrul de păstrare · 13 august 2026</p>
  <h1>Cât ținem datele</h1>
  <p class="subtitlu">Fiecare masă din baza de date, cu termenul ei și cu motivul.
  Nimic nu se șterge „pe simțite": regula stă într-un tabel, iar baza refuză
  să pună ceas pe munca unui dealer care plătește.</p>
</header>

<section>
  <div class="raspuns">
    <div><span class="cifra verde">{mese}</span><small>mese în bază, toate clasificate. Zero neclarificate.</small></div>
    <div><span class="cifra rosu">{moare}</span><small>pier odată cu firma, la 90 de zile fără abonament.</small></div>
    <div><span class="cifra">{cu_ceas}</span><small>reguli cu ceas propriu — doar jurnale, niciodată date de afaceri.</small></div>
    <div><span class="cifra">{pe_clase.get('dealer', 0)}</span><small>reguli pe munca dealerului. Niciuna cu termen.</small></div>
  </div>
</section>

<section>
  <div class="antet-sectiune"><p class="eticheta">cum funcționează</p><h2>Două ceasuri, care nu știu unul de altul</h2></div>
  <div class="ceasuri">
    <div class="ceas">
      <h3>Ceasul firmei — 90 de zile</h3>
      <p>Dacă un dealer stă 90 de zile la rând <em>fără abonament activ</em>, i se șterge
      tot ce e al lui: date și fișiere. Din ziua 14 până în ziua 90 își poate descărca
      arhiva completă din contul lui de pe primkron.ro.</p>
      <p><strong>{moare} din {mese}</strong> de mese sunt atinse de ceasul ăsta.</p>
    </div>
    <div class="ceas doi">
      <h3>Ceasul mesei</h3>
      <p>Câteva mese se scurtează singure, indiferent de abonament — jurnalele despre
      folosire. Merg și cât timp firma plătește.</p>
      <p><strong>{cu_ceas} reguli</strong>, toate pe urme tehnice. Care ceas se aprinde
      primul, ăla taie.</p>
    </div>
  </div>
</section>

<section>
  <div class="antet-sectiune"><p class="eticheta">temeiul</p><h2>Ce cere legea</h2></div>
  <div class="lege">
    <p><strong>Legea contabilității 82/1991, art. 25.</strong> Registrele și documentele
    justificative — inclusiv statele de salarii — se țin <strong>5 ani socotiți de la
    1 iulie a anului următor</strong> celui în care s-a încheiat exercițiul. O factură
    din 2026 se ține până pe 1 iulie 2032.</p>
    <p style="margin-top:.7rem;color:var(--cerneala-2)">Obligația e a dealerului, nu a
    noastră — el e operatorul datelor clienților lui, noi doar împuternicitul. De asta
    nu punem ceas pe munca lui: dacă i-am șterge facturile, l-am pune noi în ilegalitate.
    Arhiva de la ziua 14 e felul în care pleacă cu tot și ține el.</p>
  </div>
  <div class="lege" style="border-left-color:var(--ochre)">
    <p><strong>GDPR, art. 5 alin. (1) lit. e) — limitarea stocării.</strong> Jurnalele
    <em>noastre</em> despre folosirea aplicației sunt ale noastre și trebuie să aibă
    termen. <code>login_history</code> ține adrese IP; de asta primește 12 luni.</p>
  </div>
</section>

<section>
  <div class="antet-sectiune"><p class="eticheta">registrul</p><h2>Fiecare masă, cu termenul ei</h2></div>
  <div class="unelte">
    <input type="search" id="cauta" placeholder="caută o masă sau un cuvânt…" aria-label="Caută în registru">
    <button class="filtru" data-f="toate" aria-pressed="true">toate</button>
    <button class="filtru" data-f="dealer" aria-pressed="false">dealer</button>
    <button class="filtru" data-f="urma" aria-pressed="false">urme</button>
    <button class="filtru" data-f="platforma" aria-pressed="false">primkron</button>
    <button class="filtru" data-f="efemer" aria-pressed="false">efemere</button>
  </div>
  <p class="lamurire" style="color:var(--cerneala-2);font-size:.9rem;margin-bottom:1rem">
    <span class="semn cade">90 z</span> piere odată cu firma ·
    <span class="semn limita">la limită</span> alegerea a fost trasă spre partea sigură,
    merită revăzută
  </p>
  {''.join(grupe)}
</section>

<section>
  <div class="antet-sectiune"><p class="eticheta">de hotărât</p><h2>Ce rămâne la tine</h2></div>
  <ol class="intrebari">
    <li><strong>Abonamentele noastre mor odată cu dealerul.</strong>
    <span><code>subscriptions</code> are <code>dealership_id</code> cu ștergere în lanț,
    deci la ziua 90 dispar planul, sumele și poza de facturare din care ne emitem
    <em>noi</em> facturile — pe care legea ne cere să le putem arăta 5 ani. Nu se repară
    dintr-un termen: trebuie o copie pe partea noastră.</span></li>

    <li><strong>Dovada că l-am avertizat moare în ziua ștergerii.</strong>
    <span>Cele cinci mesaje trimise între ziua 14 și ziua 90 stau în
    <code>emailuri_inactivitate</code>, care are <code>dealership_id</code> — deci pleacă
    odată cu firma, fix când ne-ar trebui.</span></li>

    <li><strong>Tichetele de suport pleacă și ele.</strong>
    <span>Dacă vrem să păstrăm „ce ne-a cerut și ce i-am răspuns" după ce dealerul pleacă,
    trebuie o copie pe partea noastră. Un termen nu ajută — ăla doar i-ar șterge lista
    cât timp e client.</span></li>

    <li><strong>Linkuri publice fără dată de expirare.</strong>
    <span>Măsurat: singurul link de partajare din bază are <code>expires_at</code> gol,
    iar mătura zilnică sare peste cele goale — deci trăiește la nesfârșit. Punem o durată
    maximă la creare (30 sau 90 de zile)?</span></li>

    <li><strong>„Am apăsat șterge" nu înseamnă că datele au plecat.</strong>
    <span>Trei mesaje de echipă au <code>deleted_at</code> completat, dar rândul întreg e
    pe disc. La fel la documentele de service și la pipeline. Dacă cineva cere ștergerea
    pe GDPR, azi n-am spune adevărul.</span></li>
  </ol>
</section>

<div class="temelie">
  <p><strong>De ce nu poate deraia.</strong> Regulile stau în <code>registrul_pastrarii</code>,
  nu împrăștiate prin cron și prin cod. Constrângerea
  <code>munca_dealerului_nu_primeste_ceas</code> interzice în bază un termen pe clasa
  „dealer" — nu e o convenție, e un refuz. Mătura mai verifică o dată în mers și sare peste
  orice rând suspect; fără argument, doar numără. O santinelă se plânge când apare o masă
  nouă neclasificată.</p>
  <p style="margin-top:.8rem">Pagina se generează din bază. Ultima măsurătoare:
  13 august 2026, ora 3:15.</p>
</div>
</div>

<script>
(function(){{
  const q = document.getElementById('cauta');
  const butoane = [...document.querySelectorAll('.filtru')];
  const randuri = [...document.querySelectorAll('tbody tr')];
  const grupe = [...document.querySelectorAll('.grupa')];
  let filtru = 'toate';

  function cerne(){{
    const t = q.value.trim().toLowerCase();
    for (const r of randuri){{
      const potrivit = (filtru === 'toate' || r.dataset.c === filtru)
                    && (!t || r.dataset.t.includes(t));
      r.classList.toggle('ascuns', !potrivit);
    }}
    for (const g of grupe){{
      const are = g.querySelector('tbody tr:not(.ascuns)');
      g.style.display = are ? '' : 'none';
    }}
  }}

  q.addEventListener('input', cerne);
  for (const b of butoane){{
    b.addEventListener('click', function(){{
      filtru = b.dataset.f;
      for (const x of butoane) x.setAttribute('aria-pressed', String(x === b));
      cerne();
    }});
  }}
}})();
</script>
"""

iesire = pathlib.Path('/home/lrn/Projects/CRM/dealership-companion/'
                      'docs/pastrarea-datelor.html')
iesire.write_text(CAP + CORP, encoding='utf-8')
print('scris', iesire, len(CAP + CORP), 'octeţi')
print('date nefolosite (lungime):', len(date))
