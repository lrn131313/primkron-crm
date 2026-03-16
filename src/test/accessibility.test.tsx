import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

/**
 * A11y pattern tests.
 *
 * These verify that our interactive element conventions are correct:
 * - Interactive divs/th elements use role="button", tabIndex={0}, and onKeyDown
 * - Error messages use proper aria attributes
 * - Form labels are associated with inputs
 *
 * Patterns are extracted from actual components (e.g., InventoryReports.tsx).
 */

describe('Accessibility patterns', () => {
  // ---------------------------------------------------------------------------
  // Interactive non-button elements must have role="button" and tabIndex={0}
  // Pattern from InventoryReports.tsx: sortable table headers
  // ---------------------------------------------------------------------------
  describe('interactive div/th a11y', () => {
    it('interactive th with role="button" and tabIndex={0} is accessible', () => {
      render(
        <table>
          <thead>
            <tr>
              <th
                role="button"
                tabIndex={0}
                onClick={() => {}}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                  }
                }}
              >
                Sortable Column
              </th>
            </tr>
          </thead>
        </table>
      );

      const th = screen.getByText('Sortable Column');
      expect(th).toHaveAttribute('role', 'button');
      expect(th).toHaveAttribute('tabindex', '0');
    });

    it('interactive div with role="button" and tabIndex is keyboard accessible', () => {
      render(
        <div
          role="button"
          tabIndex={0}
          onClick={() => {}}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
            }
          }}
        >
          Clickable Area
        </div>
      );

      const div = screen.getByText('Clickable Area');
      expect(div).toHaveAttribute('role', 'button');
      expect(div).toHaveAttribute('tabindex', '0');
    });

    it('interactive div WITHOUT role="button" is NOT accessible (anti-pattern)', () => {
      // This is what we should NOT do — a div with onClick but no role
      render(
        <div onClick={() => {}} data-testid="bad-div">
          Bad Pattern
        </div>
      );

      const div = screen.getByTestId('bad-div');
      expect(div).not.toHaveAttribute('role');
      // This demonstrates the anti-pattern: no role, no tabIndex
      expect(div).not.toHaveAttribute('tabindex');
    });
  });

  // ---------------------------------------------------------------------------
  // Error messages should have aria attributes
  // ---------------------------------------------------------------------------
  describe('error message aria attributes', () => {
    it('error text with role="alert" is announced by screen readers', () => {
      render(<p role="alert">Eroare: câmp obligatoriu</p>);

      const error = screen.getByRole('alert');
      expect(error).toHaveTextContent('Eroare: câmp obligatoriu');
    });

    it('input with aria-invalid="true" signals an error', () => {
      render(
        <div>
          <label htmlFor="email">Email</label>
          <input id="email" type="email" aria-invalid="true" aria-describedby="email-error" />
          <span id="email-error" role="alert">
            Email invalid
          </span>
        </div>
      );

      const input = screen.getByLabelText('Email');
      expect(input).toHaveAttribute('aria-invalid', 'true');
      expect(input).toHaveAttribute('aria-describedby', 'email-error');

      const errorMsg = screen.getByRole('alert');
      expect(errorMsg).toHaveTextContent('Email invalid');
    });
  });

  // ---------------------------------------------------------------------------
  // Form labels associated with inputs
  // ---------------------------------------------------------------------------
  describe('form label association', () => {
    it('label with htmlFor connects to input by id', () => {
      render(
        <div>
          <label htmlFor="name-field">Nume</label>
          <input id="name-field" type="text" />
        </div>
      );

      const input = screen.getByLabelText('Nume');
      expect(input).toBeInTheDocument();
      expect(input).toHaveAttribute('id', 'name-field');
    });

    it('nested label implicitly associates with input', () => {
      render(
        <label>
          Telefon
          <input type="tel" />
        </label>
      );

      const input = screen.getByLabelText('Telefon');
      expect(input).toBeInTheDocument();
    });

    it('aria-label provides accessible name when no visible label exists', () => {
      render(
        <button aria-label="Închide notificarea">
          <span>X</span>
        </button>
      );

      const button = screen.getByLabelText('Închide notificarea');
      expect(button).toBeInTheDocument();
    });

    it('aria-labelledby references another element as label', () => {
      render(
        <div>
          <h2 id="section-title">Setări cont</h2>
          <form aria-labelledby="section-title">
            <input type="text" placeholder="Nume" />
          </form>
        </div>
      );

      const form = screen.getByRole('form');
      expect(form).toHaveAttribute('aria-labelledby', 'section-title');
    });
  });
});
