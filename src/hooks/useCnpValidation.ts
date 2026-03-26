import { useState } from 'react';
import { validateCnp } from '@/lib/validateCnp';

type CnpStatus = 'idle' | 'valid' | 'invalid';

interface UseCnpValidationReturn {
  cnpStatus: CnpStatus;
  cnpError: string;
  handleCnpBlur: (value: string, onBirthDateFound?: (date: string) => void) => void;
  resetCnpStatus: () => void;
}

export function useCnpValidation(): UseCnpValidationReturn {
  const [cnpStatus, setCnpStatus] = useState<CnpStatus>('idle');
  const [cnpError, setCnpError] = useState('');

  const handleCnpBlur = (value: string, onBirthDateFound?: (date: string) => void) => {
    if (!value || value.length !== 13) {
      setCnpStatus('idle');
      setCnpError('');
      return;
    }
    const result = validateCnp(value);
    if (result.valid) {
      setCnpStatus('valid');
      setCnpError('');
      if (result.birthDate && onBirthDateFound) {
        const bd = result.birthDate;
        const yyyy = bd.getFullYear();
        const mm = String(bd.getMonth() + 1).padStart(2, '0');
        const dd = String(bd.getDate()).padStart(2, '0');
        onBirthDateFound(`${yyyy}-${mm}-${dd}`);
      }
    } else {
      setCnpStatus('invalid');
      setCnpError(result.error || 'CNP invalid');
    }
  };

  const resetCnpStatus = () => {
    setCnpStatus('idle');
    setCnpError('');
  };

  return { cnpStatus, cnpError, handleCnpBlur, resetCnpStatus };
}
