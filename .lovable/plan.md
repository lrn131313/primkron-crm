

# Fix Sesiune Invalidă și Creare Dealership

## Problema Identificată

Browserul are o sesiune JWT cu un user ID care **nu mai există** în baza de date:

| User ID în Sesiune | Există în auth.users? |
|--------------------|----------------------|
| `357d3198-5be0-4090-ba16-d43ab977f116` | **NU** |

Singura înregistrare validă este:
- `stanoiloren20@gmail.com` → ID: `208b524a-3b4f-47c8-ae05-6287a4d19b9c`

**Cauza:** Sesiunea JWT din browser conține un token vechi pentru un utilizator șters din `auth.users`.

---

## Soluție Imediată

### Pasul 1: Deconectează-te și reconectează-te

Pentru a șterge sesiunea invalidă:

1. **În browser** (în aplicația ta):
   - Deschide Developer Tools (F12)
   - Tab-ul **Application** → **Local Storage**
   - Șterge toate intrările pentru domeniul tău
   - SAU folosește butonul de Logout dacă e accesibil

2. **Refresh pagina** și fă login din nou cu `stanoiloren20@gmail.com`

---

## Îmbunătățire Cod (Previne viitoare probleme)

Trebuie să adăugăm validare în `AuthProvider` pentru a detecta sesiuni invalide și a face logout automat.

### Modificare: `src/components/auth/AuthProvider.tsx`

```typescript
const fetchUserData = async (userId: string, shouldUpdateLastLogin = false): Promise<boolean> => {
  try {
    // Fetch profile
    const { data: profileData, error: profileError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (profileError) {
      console.error('Error fetching profile:', profileError);
      
      // ADĂUGARE: Dacă profilul nu există, verifică dacă user-ul există în auth
      // Dacă nu, e o sesiune invalidă - force logout
      if (profileError.code === 'PGRST116') { // No rows found
        console.warn('Profile not found for user. Checking if user exists...');
        // Forțează logout pentru sesiune invalidă
        await supabase.auth.signOut();
        setUser(null);
        setSession(null);
        setProfile(null);
        setRole(null);
        setIsLoading(false);
        return false;
      }
      return false;
    }
    // ... rest of function
  }
}
```

### Modificare: `src/pages/Index.tsx`

Adaugă handling pentru eroarea de FK constraint:

```typescript
// În handleSetup, când apelează ensureDealershipExists
if (!onboardingStatus?.dealershipId && !isCreatingDealership) {
  setIsCreatingDealership(true);
  const dealershipId = await ensureDealershipExists();
  
  // ADĂUGARE: Dacă a eșuat crearea, e posibil să fie sesiune invalidă
  if (!dealershipId) {
    console.warn('Failed to create dealership. Session may be invalid.');
    // Forțează logout și refresh
    await signOut();
    window.location.reload();
    return;
  }
  
  setIsCreatingDealership(false);
  return;
}
```

---

## Cauza Rădăcină: Lipsă Trigger pentru Creare Profile

Conform ghidului din stack-overflow, problema fundamentală este că **nu există un trigger** care să creeze automat un profil când un user se înregistrează în `auth.users`.

### Trigger Recomandat (opțional, pentru viitor)

```sql
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1))
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();
```

Însă acest trigger necesită acces la schema `auth` care e restricționată.

---

## Rezolvare Rapidă

**Pentru tine acum:**
1. Șterge cache-ul/localStorage din browser
2. Refresh pagina
3. Loghează-te cu `stanoiloren20@gmail.com`

**Modificări de cod:**
1. Adaugă validare în `AuthProvider.tsx` pentru sesiuni invalide
2. Adaugă handling erori în `Index.tsx` când `ensureDealershipExists` eșuează

---

## Fișiere de Modificat

| Fișier | Modificare |
|--------|------------|
| `src/components/auth/AuthProvider.tsx` | Detectează profil inexistent și face logout automat |
| `src/pages/Index.tsx` | Handle eroare la creare dealership și forțează re-login |

---

## Rezultat Așteptat

1. Sesiunile invalide vor fi detectate automat și utilizatorul va fi delogat
2. Nu se va mai încerca crearea dealership pentru useri inexistenți
3. Utilizatorii vor fi redirecționați la pagina de login pentru a se reconecta

