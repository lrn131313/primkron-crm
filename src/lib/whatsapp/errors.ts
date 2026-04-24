/**
 * Map Meta WhatsApp Cloud API error codes to Romanian user-facing copy.
 * Reference: https://developers.facebook.com/docs/whatsapp/cloud-api/support/error-codes
 */

export interface WhatsAppErrorCopy {
  message: string;
  recoveryCta?: string;
  severity: 'info' | 'warning' | 'error';
}

const ERROR_MAP: Record<string, WhatsAppErrorCopy> = {
  // Auth
  '0': {
    message: 'Sesiune expirată. Reconectează contul WhatsApp.',
    recoveryCta: 'Reconectează',
    severity: 'error',
  },
  '190': {
    message: 'Token expirat pentru acest număr WhatsApp.',
    recoveryCta: 'Reconectează',
    severity: 'error',
  },

  // Rate & quota
  '4': {
    message: 'Limită de mesaje atinsă pentru azi.',
    severity: 'warning',
  },
  '80007': {
    message: 'Limită de rată Meta depășită. Se va reîncerca automat.',
    severity: 'info',
  },
  '130429': {
    message: 'Limită de rată depășită. Reîncearcă în câteva secunde.',
    severity: 'warning',
  },
  '131045': {
    message: 'Număr WhatsApp nepregătit pentru trimitere.',
    severity: 'error',
  },

  // Messaging
  '131026': {
    message: 'Destinatarul nu poate fi contactat (număr invalid sau blocat).',
    severity: 'error',
  },
  '131047': {
    message: 'Fereastra de 24h a expirat. Poți trimite doar template-uri aprobate.',
    recoveryCta: 'Trimite template',
    severity: 'warning',
  },
  '131051': {
    message: 'Tip de mesaj nesuportat.',
    severity: 'error',
  },
  '131052': {
    message: 'Media nu a putut fi descărcată.',
    severity: 'error',
  },
  '131053': {
    message: 'Upload-ul media a eșuat.',
    severity: 'error',
  },

  // Templates
  '132000': {
    message: 'Număr greșit de parametri pentru template.',
    recoveryCta: 'Verifică template-ul',
    severity: 'error',
  },
  '132001': {
    message: 'Template neaprobat sau indisponibil.',
    recoveryCta: 'Alege alt template',
    severity: 'error',
  },
  '132005': {
    message: 'Textul template-ului traduce greșit variabilele.',
    recoveryCta: 'Verifică variabilele',
    severity: 'error',
  },
  '132007': {
    message: 'Template respins de Meta.',
    recoveryCta: 'Alege alt template',
    severity: 'error',
  },
  '132012': {
    message: 'Parametrii template-ului au format greșit.',
    recoveryCta: 'Verifică template-ul',
    severity: 'error',
  },
  '132015': {
    message: 'Template în pauză de către Meta.',
    severity: 'warning',
  },
  '132016': {
    message: 'Template dezactivat (prea multe reclamații).',
    severity: 'error',
  },

  // Account
  '133000': {
    message: 'Număr WhatsApp suspendat de Meta.',
    severity: 'error',
  },
  '133004': {
    message: 'Server Meta indisponibil. Reîncercare automată.',
    severity: 'info',
  },
  '133005': {
    message: 'Două numere cu același phone ID. Contactează admin.',
    severity: 'error',
  },

  // Generic
  '1': {
    message: 'Eroare API. Reîncearcă.',
    severity: 'error',
  },
  '2': {
    message: 'Server Meta temporar indisponibil. Reîncercare automată.',
    severity: 'info',
  },
};

const FALLBACK: WhatsAppErrorCopy = {
  message: 'Eroare la trimitere. Reîncearcă.',
  severity: 'error',
};

export function mapMetaError(code: string | number | null | undefined): WhatsAppErrorCopy {
  if (code === null || code === undefined || code === '') return FALLBACK;
  const key = String(code);
  return ERROR_MAP[key] ?? FALLBACK;
}
