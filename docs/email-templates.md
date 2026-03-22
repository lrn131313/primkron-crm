# Supabase Email Templates - PrimKron

Copiaza fiecare template in Supabase Dashboard > Authentication > Email Templates

**Logo URL:** `https://rlimecnytanppzmgbtlp.supabase.co/storage/v1/object/public/primkron-assets/logo-primkron.png`

---

## 1. Confirm Sign Up (Confirmare inregistrare)

**Subject:** Confirma-ti contul PrimKron

```html
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;600;700&display=swap" rel="stylesheet">
</head>
<body style="margin: 0; padding: 0; background-color: #f5f5f5; font-family: 'Montserrat', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
  <table role="presentation" style="width: 100%; border-collapse: collapse;">
    <tr>
      <td align="center" style="padding: 40px 20px;">
        <table role="presentation" style="width: 100%; max-width: 480px; border-collapse: collapse; background-color: #FFFFFF; border-radius: 16px; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);">
          <!-- Header -->
          <tr>
            <td style="padding: 40px 40px 24px; text-align: center;">
              <img src="https://rlimecnytanppzmgbtlp.supabase.co/storage/v1/object/public/primkron-assets/logo-primkron.png" alt="PrimKron" width="120" style="display: block; margin: 0 auto 24px;">
              <h1 style="margin: 0; font-size: 24px; font-weight: 700; color: #000000;">
                Bine ai venit!
              </h1>
            </td>
          </tr>
          <!-- Content -->
          <tr>
            <td style="padding: 0 40px 32px;">
              <p style="margin: 0 0 28px; font-size: 15px; line-height: 1.7; color: #333333; text-align: center;">
                Multumim pentru inregistrare! Te rugam sa confirmi adresa de email pentru a-ti activa contul.
              </p>
              <table role="presentation" style="width: 100%; border-collapse: collapse;">
                <tr>
                  <td align="center" style="padding: 0 0 28px;">
                    <a href="{{ .ConfirmationURL }}" style="display: inline-block; padding: 16px 40px; background-color: #FF4500; color: #FFFFFF; text-decoration: none; font-size: 15px; font-weight: 600; border-radius: 8px;">
                      Confirma adresa de email
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin: 0; font-size: 13px; line-height: 1.6; color: #888888; text-align: center;">
                Sau copiaza acest link in browser:<br>
                <a href="{{ .ConfirmationURL }}" style="color: #FF4500; word-break: break-all;">{{ .ConfirmationURL }}</a>
              </p>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding: 20px 40px; border-top: 1px solid #eeeeee;">
              <p style="margin: 0; font-size: 12px; line-height: 1.6; color: #999999; text-align: center;">
                Daca nu ai solicitat acest email, il poti ignora in siguranta.<br>
                © 2026 PrimKron. Toate drepturile rezervate.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
```

---

## 2. Invite User (Invitatie utilizator)

**Subject:** Ai fost invitat sa te alaturi echipei PrimKron

```html
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;600;700&display=swap" rel="stylesheet">
</head>
<body style="margin: 0; padding: 0; background-color: #f5f5f5; font-family: 'Montserrat', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
  <table role="presentation" style="width: 100%; border-collapse: collapse;">
    <tr>
      <td align="center" style="padding: 40px 20px;">
        <table role="presentation" style="width: 100%; max-width: 480px; border-collapse: collapse; background-color: #FFFFFF; border-radius: 16px; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);">
          <!-- Header -->
          <tr>
            <td style="padding: 40px 40px 24px; text-align: center;">
              <img src="https://rlimecnytanppzmgbtlp.supabase.co/storage/v1/object/public/primkron-assets/logo-primkron.png" alt="PrimKron" width="120" style="display: block; margin: 0 auto 24px;">
              <h1 style="margin: 0; font-size: 24px; font-weight: 700; color: #000000;">
                Ai primit o invitatie!
              </h1>
            </td>
          </tr>
          <!-- Content -->
          <tr>
            <td style="padding: 0 40px 32px;">
              <p style="margin: 0 0 28px; font-size: 15px; line-height: 1.7; color: #333333; text-align: center;">
                Ai fost invitat sa te alaturi echipei pe PrimKron. Accepta invitatia apasand butonul de mai jos.
              </p>
              <table role="presentation" style="width: 100%; border-collapse: collapse;">
                <tr>
                  <td align="center" style="padding: 0 0 28px;">
                    <a href="{{ .ConfirmationURL }}" style="display: inline-block; padding: 16px 40px; background-color: #FF4500; color: #FFFFFF; text-decoration: none; font-size: 15px; font-weight: 600; border-radius: 8px;">
                      Accepta invitatia
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin: 0; font-size: 13px; line-height: 1.6; color: #888888; text-align: center;">
                Sau copiaza acest link in browser:<br>
                <a href="{{ .ConfirmationURL }}" style="color: #FF4500; word-break: break-all;">{{ .ConfirmationURL }}</a>
              </p>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding: 20px 40px; border-top: 1px solid #eeeeee;">
              <p style="margin: 0; font-size: 12px; line-height: 1.6; color: #999999; text-align: center;">
                Daca nu recunosti aceasta invitatie, il poti ignora in siguranta.<br>
                © 2026 PrimKron. Toate drepturile rezervate.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
```

---

## 3. Magic Link (Link magic)

**Subject:** Link-ul tau de autentificare PrimKron

```html
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;600;700&display=swap" rel="stylesheet">
</head>
<body style="margin: 0; padding: 0; background-color: #f5f5f5; font-family: 'Montserrat', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
  <table role="presentation" style="width: 100%; border-collapse: collapse;">
    <tr>
      <td align="center" style="padding: 40px 20px;">
        <table role="presentation" style="width: 100%; max-width: 480px; border-collapse: collapse; background-color: #FFFFFF; border-radius: 16px; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);">
          <!-- Header -->
          <tr>
            <td style="padding: 40px 40px 24px; text-align: center;">
              <img src="https://rlimecnytanppzmgbtlp.supabase.co/storage/v1/object/public/primkron-assets/logo-primkron.png" alt="PrimKron" width="120" style="display: block; margin: 0 auto 24px;">
              <h1 style="margin: 0; font-size: 24px; font-weight: 700; color: #000000;">
                Link de autentificare
              </h1>
            </td>
          </tr>
          <!-- Content -->
          <tr>
            <td style="padding: 0 40px 32px;">
              <p style="margin: 0 0 28px; font-size: 15px; line-height: 1.7; color: #333333; text-align: center;">
                Apasa butonul de mai jos pentru a te autentifica instant in contul tau PrimKron.
              </p>
              <table role="presentation" style="width: 100%; border-collapse: collapse;">
                <tr>
                  <td align="center" style="padding: 0 0 20px;">
                    <a href="{{ .ConfirmationURL }}" style="display: inline-block; padding: 16px 40px; background-color: #FF4500; color: #FFFFFF; text-decoration: none; font-size: 15px; font-weight: 600; border-radius: 8px;">
                      Autentifica-te acum
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin: 0 0 20px; font-size: 13px; line-height: 1.6; color: #666666; text-align: center; background-color: #fff8f5; padding: 12px; border-radius: 6px;">
                Acest link expira in 24 de ore si poate fi folosit o singura data.
              </p>
              <p style="margin: 0; font-size: 13px; line-height: 1.6; color: #888888; text-align: center;">
                Sau copiaza acest link in browser:<br>
                <a href="{{ .ConfirmationURL }}" style="color: #FF4500; word-break: break-all;">{{ .ConfirmationURL }}</a>
              </p>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding: 20px 40px; border-top: 1px solid #eeeeee;">
              <p style="margin: 0; font-size: 12px; line-height: 1.6; color: #999999; text-align: center;">
                Daca nu ai solicitat acest email, il poti ignora in siguranta.<br>
                © 2026 PrimKron. Toate drepturile rezervate.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
```

---

## 4. Change Email Address (Schimbare email)

**Subject:** Confirma noua ta adresa de email

```html
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;600;700&display=swap" rel="stylesheet">
</head>
<body style="margin: 0; padding: 0; background-color: #f5f5f5; font-family: 'Montserrat', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
  <table role="presentation" style="width: 100%; border-collapse: collapse;">
    <tr>
      <td align="center" style="padding: 40px 20px;">
        <table role="presentation" style="width: 100%; max-width: 480px; border-collapse: collapse; background-color: #FFFFFF; border-radius: 16px; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);">
          <!-- Header -->
          <tr>
            <td style="padding: 40px 40px 24px; text-align: center;">
              <img src="https://rlimecnytanppzmgbtlp.supabase.co/storage/v1/object/public/primkron-assets/logo-primkron.png" alt="PrimKron" width="120" style="display: block; margin: 0 auto 24px;">
              <h1 style="margin: 0; font-size: 24px; font-weight: 700; color: #000000;">
                Confirma noul email
              </h1>
            </td>
          </tr>
          <!-- Content -->
          <tr>
            <td style="padding: 0 40px 32px;">
              <p style="margin: 0 0 28px; font-size: 15px; line-height: 1.7; color: #333333; text-align: center;">
                Ai solicitat schimbarea adresei de email pentru contul <strong>{{ .Email }}</strong>. Confirma noua adresa apasand butonul de mai jos.
              </p>
              <table role="presentation" style="width: 100%; border-collapse: collapse;">
                <tr>
                  <td align="center" style="padding: 0 0 28px;">
                    <a href="{{ .ConfirmationURL }}" style="display: inline-block; padding: 16px 40px; background-color: #FF4500; color: #FFFFFF; text-decoration: none; font-size: 15px; font-weight: 600; border-radius: 8px;">
                      Confirma noul email
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin: 0; font-size: 13px; line-height: 1.6; color: #888888; text-align: center;">
                Sau copiaza acest link in browser:<br>
                <a href="{{ .ConfirmationURL }}" style="color: #FF4500; word-break: break-all;">{{ .ConfirmationURL }}</a>
              </p>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding: 20px 40px; border-top: 1px solid #eeeeee;">
              <p style="margin: 0; font-size: 12px; line-height: 1.6; color: #999999; text-align: center;">
                Daca nu ai solicitat aceasta modificare, contacteaza-ne imediat.<br>
                © 2026 PrimKron. Toate drepturile rezervate.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
```

---

## 5. Reset Password (Resetare parola)

**Subject:** Reseteaza-ti parola PrimKron

```html
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;600;700&display=swap" rel="stylesheet">
</head>
<body style="margin: 0; padding: 0; background-color: #f5f5f5; font-family: 'Montserrat', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
  <table role="presentation" style="width: 100%; border-collapse: collapse;">
    <tr>
      <td align="center" style="padding: 40px 20px;">
        <table role="presentation" style="width: 100%; max-width: 480px; border-collapse: collapse; background-color: #FFFFFF; border-radius: 16px; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);">
          <!-- Header -->
          <tr>
            <td style="padding: 40px 40px 24px; text-align: center;">
              <img src="https://rlimecnytanppzmgbtlp.supabase.co/storage/v1/object/public/primkron-assets/logo-primkron.png" alt="PrimKron" width="120" style="display: block; margin: 0 auto 24px;">
              <h1 style="margin: 0; font-size: 24px; font-weight: 700; color: #000000;">
                Resetare parola
              </h1>
            </td>
          </tr>
          <!-- Content -->
          <tr>
            <td style="padding: 0 40px 32px;">
              <p style="margin: 0 0 28px; font-size: 15px; line-height: 1.7; color: #333333; text-align: center;">
                Ai solicitat resetarea parolei pentru contul tau PrimKron. Apasa butonul de mai jos pentru a seta o parola noua.
              </p>
              <table role="presentation" style="width: 100%; border-collapse: collapse;">
                <tr>
                  <td align="center" style="padding: 0 0 20px;">
                    <a href="{{ .ConfirmationURL }}" style="display: inline-block; padding: 16px 40px; background-color: #FF4500; color: #FFFFFF; text-decoration: none; font-size: 15px; font-weight: 600; border-radius: 8px;">
                      Reseteaza parola
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin: 0 0 20px; font-size: 13px; line-height: 1.6; color: #666666; text-align: center; background-color: #fff8f5; padding: 12px; border-radius: 6px;">
                Daca nu ai solicitat resetarea parolei, ignora acest email. Contul tau ramane in siguranta.
              </p>
              <p style="margin: 0; font-size: 13px; line-height: 1.6; color: #888888; text-align: center;">
                Sau copiaza acest link in browser:<br>
                <a href="{{ .ConfirmationURL }}" style="color: #FF4500; word-break: break-all;">{{ .ConfirmationURL }}</a>
              </p>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding: 20px 40px; border-top: 1px solid #eeeeee;">
              <p style="margin: 0; font-size: 12px; line-height: 1.6; color: #999999; text-align: center;">
                Acest link expira in 24 de ore.<br>
                © 2026 PrimKron. Toate drepturile rezervate.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
```

---

## 6. Reauthentication (Re-autentificare)

**Subject:** Codul tau de verificare PrimKron

```html
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;600;700&display=swap" rel="stylesheet">
</head>
<body style="margin: 0; padding: 0; background-color: #f5f5f5; font-family: 'Montserrat', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
  <table role="presentation" style="width: 100%; border-collapse: collapse;">
    <tr>
      <td align="center" style="padding: 40px 20px;">
        <table role="presentation" style="width: 100%; max-width: 480px; border-collapse: collapse; background-color: #FFFFFF; border-radius: 16px; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);">
          <!-- Header -->
          <tr>
            <td style="padding: 40px 40px 24px; text-align: center;">
              <img src="https://rlimecnytanppzmgbtlp.supabase.co/storage/v1/object/public/primkron-assets/logo-primkron.png" alt="PrimKron" width="120" style="display: block; margin: 0 auto 24px;">
              <h1 style="margin: 0; font-size: 24px; font-weight: 700; color: #000000;">
                Verificare de securitate
              </h1>
            </td>
          </tr>
          <!-- Content -->
          <tr>
            <td style="padding: 0 40px 32px;">
              <p style="margin: 0 0 28px; font-size: 15px; line-height: 1.7; color: #333333; text-align: center;">
                Pentru a continua cu actiunea solicitata, introdu codul de mai jos:
              </p>
              <table role="presentation" style="width: 100%; border-collapse: collapse;">
                <tr>
                  <td align="center" style="padding: 0 0 24px;">
                    <div style="display: inline-block; padding: 20px 40px; background-color: #FF4500; color: #FFFFFF; font-size: 32px; font-weight: 700; letter-spacing: 8px; border-radius: 10px;">
                      {{ .Token }}
                    </div>
                  </td>
                </tr>
              </table>
              <p style="margin: 0; font-size: 13px; line-height: 1.6; color: #666666; text-align: center; background-color: #fff8f5; padding: 12px; border-radius: 6px;">
                Acest cod expira in cateva minute. Nu il partaja cu nimeni.
              </p>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding: 20px 40px; border-top: 1px solid #eeeeee;">
              <p style="margin: 0; font-size: 12px; line-height: 1.6; color: #999999; text-align: center;">
                Daca nu ai solicitat aceasta verificare, schimba-ti parola imediat.<br>
                © 2026 PrimKron. Toate drepturile rezervate.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
```

---

## Cum sa configurezi in Supabase

1. Mergi la **Supabase Dashboard** → **Authentication** → **Email Templates**
2. Pentru fiecare tip de email:
   - Selecteaza template-ul (ex: "Confirm sign up")
   - Schimba **Subject** cu cel de mai sus
   - Copiaza codul HTML in campul **Body**
   - Apasa **Save**
