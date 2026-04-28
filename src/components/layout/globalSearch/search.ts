import { Car, FileText, Target, Users } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import {
  CAR_STATUS_LABELS,
  CONTRACT_STATUS_LABELS,
  DOCUMENT_TYPE_LABELS,
  STAGE_LABELS,
} from './constants';
import type { SearchResult } from './types';
import { sanitize, tokenize, tokensMatch } from './utils';

const EUR_FORMAT = new Intl.NumberFormat('ro-RO', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 0,
});

interface SearchOpts {
  dealershipId: string;
  term: string;
  prefix: string | null;
}

export async function searchCars({
  dealershipId,
  term,
  prefix,
}: SearchOpts): Promise<SearchResult[]> {
  if (prefix && prefix !== 'm') return [];
  const tokens = tokenize(term);
  if (tokens.length === 0) return [];

  const { data } = await supabase
    .from('cars')
    .select(
      'id, make, model, year, stock_number, status, vin, list_price, mileage, color_exterior, color_type, fuel_type, body_type, transmission, engine, horsepower, trim'
    )
    .eq('dealership_id', dealershipId)
    .is('deleted_at', null)
    .limit(500);

  return (data ?? [])
    .filter((c) =>
      tokensMatch(
        [
          c.make,
          c.model,
          c.year,
          c.stock_number,
          c.vin,
          c.color_exterior,
          c.color_type,
          c.fuel_type,
          c.body_type,
          c.transmission,
          c.engine,
          c.trim,
          c.horsepower ? `${c.horsepower}cp` : '',
        ]
          .filter(Boolean)
          .join(' '),
        tokens
      )
    )
    .slice(0, 5)
    .map((c) => {
      const price = c.list_price ? EUR_FORMAT.format(Number(c.list_price)) : null;
      const km = c.mileage ? `${Number(c.mileage).toLocaleString('ro-RO')} km` : null;
      const colorInfo = c.color_exterior || null;
      return {
        id: c.id,
        label: `${c.make} ${c.model} (${c.year})`,
        description: `#${c.stock_number || '—'} · ${CAR_STATUS_LABELS[c.status] || c.status}${
          colorInfo ? ` · ${colorInfo}` : ''
        }`,
        secondaryInfo: [price, km].filter(Boolean).join(' · ') || undefined,
        href: `/masini/${c.id}`,
        icon: Car,
      };
    });
}

export async function searchCustomers({
  dealershipId,
  term,
  prefix,
}: SearchOpts): Promise<SearchResult[]> {
  if (prefix && prefix !== 'c') return [];
  const tokens = tokenize(term);
  if (tokens.length === 0) return [];

  const { data } = await supabase
    .from('customers')
    .select(
      'id, first_name, last_name, company_name, customer_type, phone, email, city, lead_status, cnp, cui'
    )
    .eq('dealership_id', dealershipId)
    .is('deleted_at', null)
    .limit(200);

  return (data ?? [])
    .filter((c) =>
      tokensMatch(
        [c.first_name, c.last_name, c.company_name, c.phone, c.email, c.city, c.cnp, c.cui]
          .filter(Boolean)
          .join(' '),
        tokens
      )
    )
    .slice(0, 5)
    .map((c) => {
      const name =
        c.customer_type === 'business' && c.company_name
          ? c.company_name
          : [c.first_name, c.last_name].filter(Boolean).join(' ') || 'Client';
      const typeBadge = c.customer_type === 'business' ? 'PJ' : 'PF';
      const contactInfo = [c.phone, c.email].filter(Boolean).join(' · ');
      return {
        id: c.id,
        label: name,
        description: `${typeBadge}${c.city ? ` · ${c.city}` : ''}`,
        secondaryInfo: contactInfo || undefined,
        href: `/clienti/${c.id}`,
        icon: Users,
      };
    });
}

export async function searchLeads({
  dealershipId,
  term,
  prefix,
}: SearchOpts): Promise<SearchResult[]> {
  if (prefix && prefix !== 'd') return [];
  const safeTerm = sanitize(term);
  if (safeTerm.length === 0) return [];
  const ilikeTerm = `%${safeTerm}%`;

  const { data } = await supabase
    .from('sales_pipeline')
    .select(
      'id, deal_name, stage, expected_price, customer:customers!sales_pipeline_customer_id_fkey(first_name, last_name)'
    )
    .eq('dealership_id', dealershipId)
    .is('deleted_at', null)
    .ilike('deal_name', ilikeTerm)
    .limit(5);

  return (data ?? []).map((l) => {
    const customer = l.customer as { first_name?: string; last_name?: string } | null;
    const customerName = customer
      ? [customer.first_name, customer.last_name].filter(Boolean).join(' ')
      : '';
    const price = l.expected_price ? EUR_FORMAT.format(Number(l.expected_price)) : null;
    return {
      id: l.id,
      label: l.deal_name,
      description: `${STAGE_LABELS[l.stage] || l.stage}${customerName ? ` · ${customerName}` : ''}`,
      secondaryInfo: price || undefined,
      href: `/pipeline/oportunitati/${l.id}`,
      icon: Target,
    };
  });
}

export async function searchDocuments({
  dealershipId,
  term,
  prefix,
}: SearchOpts): Promise<SearchResult[]> {
  if (prefix && prefix !== 't') return [];
  const tokens = tokenize(term);
  if (tokens.length === 0) return [];

  const { data } = await supabase
    .from('contracts')
    .select(
      'id, contract_number, document_number, document_type, status, sale_price, deleted_at, customer:customers!contracts_customer_id_fkey(first_name, last_name, company_name, customer_type)'
    )
    .eq('dealership_id', dealershipId)
    .is('deleted_at', null) // #18: respect soft-delete
    .limit(300);

  return (data ?? [])
    .filter((d) => {
      const customer = d.customer as Record<string, unknown> | null;
      const customerName = customer
        ? `${customer.first_name || ''} ${customer.last_name || ''} ${customer.company_name || ''}`
        : '';
      return tokensMatch(
        [
          d.contract_number,
          d.document_number,
          d.document_type,
          DOCUMENT_TYPE_LABELS[d.document_type] || '',
          d.status,
          CONTRACT_STATUS_LABELS[d.status] || '',
          customerName,
        ]
          .filter(Boolean)
          .join(' '),
        tokens
      );
    })
    .slice(0, 5)
    .map((d) => {
      const customer = d.customer as Record<string, unknown> | null;
      const customerName = customer
        ? customer.customer_type === 'business'
          ? (customer.company_name as string) || '—'
          : [customer.first_name, customer.last_name].filter(Boolean).join(' ') || '—'
        : '';
      return {
        id: d.id,
        label: d.contract_number,
        description: `${DOCUMENT_TYPE_LABELS[d.document_type] || d.document_type} · ${
          CONTRACT_STATUS_LABELS[d.status] || d.status
        }`,
        secondaryInfo: customerName || undefined,
        href: `/documente/${d.id}`,
        icon: FileText,
      };
    });
}
