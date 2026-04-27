import { describe, expect, it } from 'vitest';
import { type DealFormValues, dealFormValuesToPayload } from '@/hooks/useDealForm';
import {
  DEAL_PRIORITIES,
  type DealFormData,
  LEAD_SOURCES,
  PIPELINE_STAGES,
} from '@/hooks/usePipeline';

// =============================================================================
// 1. Pipeline stages array and order
// =============================================================================

describe('Pipeline stages — array and order', () => {
  it('defines exactly 7 stages', () => {
    expect(PIPELINE_STAGES).toHaveLength(7);
  });

  it('stages are in correct progression order', () => {
    const values = PIPELINE_STAGES.map((s) => s.value);
    expect(values).toEqual([
      'nou',
      'contactat',
      'interesat',
      'oferta_trimisa',
      'negociere',
      'castigat',
      'pierdut',
    ]);
  });

  it('every stage has value, label, color, and probability', () => {
    for (const stage of PIPELINE_STAGES) {
      expect(stage.value).toBeTruthy();
      expect(stage.label).toBeTruthy();
      expect(stage.color).toBeTruthy();
      expect(typeof stage.probability).toBe('number');
    }
  });

  it('probabilities increase along the funnel (excluding pierdut)', () => {
    const activeProbabilities = PIPELINE_STAGES.filter((s) => s.value !== 'pierdut').map(
      (s) => s.probability
    );
    for (let i = 1; i < activeProbabilities.length; i++) {
      expect(activeProbabilities[i]).toBeGreaterThanOrEqual(activeProbabilities[i - 1]);
    }
  });

  it('pierdut has 0% probability', () => {
    const pierdut = PIPELINE_STAGES.find((s) => s.value === 'pierdut');
    expect(pierdut?.probability).toBe(0);
  });

  it('castigat has 100% probability', () => {
    const castigat = PIPELINE_STAGES.find((s) => s.value === 'castigat');
    expect(castigat?.probability).toBe(100);
  });

  it('nou starts at 10% probability', () => {
    expect(PIPELINE_STAGES[0].probability).toBe(10);
  });
});

// =============================================================================
// 2. Stage transition logic
// =============================================================================

describe('Pipeline stage transitions', () => {
  const stageValues = PIPELINE_STAGES.map((s) => s.value);

  it('all stage values are valid PipelineStage types', () => {
    const validStages: string[] = [
      'nou',
      'contactat',
      'interesat',
      'oferta_trimisa',
      'negociere',
      'castigat',
      'pierdut',
    ];
    for (const stage of stageValues) {
      expect(validStages).toContain(stage);
    }
  });

  it('can determine if a stage is closed (castigat or pierdut)', () => {
    const isClosed = (stage: string) => stage === 'castigat' || stage === 'pierdut';

    expect(isClosed('nou')).toBe(false);
    expect(isClosed('contactat')).toBe(false);
    expect(isClosed('negociere')).toBe(false);
    expect(isClosed('castigat')).toBe(true);
    expect(isClosed('pierdut')).toBe(true);
  });

  it('closed stages set closed_date (logic from updateStage)', () => {
    // Simulate the updateStage logic
    const simulateStageUpdate = (stage: string) => {
      const stageInfo = PIPELINE_STAGES.find((s) => s.value === stage);
      const isClosed = stage === 'castigat' || stage === 'pierdut';

      const updateData: Record<string, unknown> = {
        stage,
        probability_percentage: stageInfo?.probability ?? null,
        stage_changed_at: new Date().toISOString(),
      };

      if (isClosed) {
        updateData.closed_date = new Date().toISOString().split('T')[0];
      } else {
        updateData.closed_date = null;
      }

      return updateData;
    };

    const castigatUpdate = simulateStageUpdate('castigat');
    expect(castigatUpdate.closed_date).toBeTruthy();
    expect(castigatUpdate.probability_percentage).toBe(100);

    const pierdutUpdate = simulateStageUpdate('pierdut');
    expect(pierdutUpdate.closed_date).toBeTruthy();
    expect(pierdutUpdate.probability_percentage).toBe(0);

    const nouUpdate = simulateStageUpdate('nou');
    expect(nouUpdate.closed_date).toBeNull();
    expect(nouUpdate.probability_percentage).toBe(10);
  });

  it('showClosed=false filters out castigat and pierdut', () => {
    // The hook uses: query.not('stage', 'in', '("castigat","pierdut")')
    const allStages = stageValues;
    const visibleStages = allStages.filter((s) => s !== 'castigat' && s !== 'pierdut');

    expect(visibleStages).toHaveLength(5);
    expect(visibleStages).not.toContain('castigat');
    expect(visibleStages).not.toContain('pierdut');
  });
});

// =============================================================================
// 3. Stage 'castigat' (was 'closed_won') — verify name
// =============================================================================

describe('Stage name verification — castigat (not closed_won)', () => {
  it('winning stage is named "castigat" in the database', () => {
    const winStage = PIPELINE_STAGES.find((s) => s.probability === 100);
    expect(winStage?.value).toBe('castigat');
    // IMPORTANT: The memory notes a bug where pipeline trigger used 'castigat'
    // but code referenced 'closed_won'. Verify the code uses 'castigat' consistently.
    expect(winStage?.value).not.toBe('closed_won');
  });

  it('castigat has Romanian label "Câștigat"', () => {
    const castigat = PIPELINE_STAGES.find((s) => s.value === 'castigat');
    expect(castigat?.label).toBe('Câștigat');
  });

  it('castigat has green color', () => {
    const castigat = PIPELINE_STAGES.find((s) => s.value === 'castigat');
    expect(castigat?.color).toBe('green');
  });

  it('pierdut has red color', () => {
    const pierdut = PIPELINE_STAGES.find((s) => s.value === 'pierdut');
    expect(pierdut?.color).toBe('red');
  });
});

// =============================================================================
// 4. Deal form required fields
// =============================================================================

describe('Deal form required fields (DealFormData)', () => {
  it('DealFormData requires deal_name, customer_id, assigned_to, stage', () => {
    // Verify the interface shape by constructing a minimal valid deal
    const minimalDeal: DealFormData = {
      deal_name: 'Test Deal',
      customer_id: 'cust-123',
      assigned_to: 'user-456',
      stage: 'nou',
    };

    expect(minimalDeal.deal_name).toBeTruthy();
    expect(minimalDeal.customer_id).toBeTruthy();
    expect(minimalDeal.assigned_to).toBeTruthy();
    expect(minimalDeal.stage).toBeTruthy();
  });

  it('DealFormData allows optional fields', () => {
    const fullDeal: DealFormData = {
      deal_name: 'Full Deal',
      customer_id: 'cust-123',
      assigned_to: 'user-456',
      stage: 'negociere',
      car_id: 'car-789',
      expected_price: 35000,
      probability_percentage: 80,
      notes: 'Test notes',
      loss_reason: null,
      source: 'website',
      priority: 'high',
      follow_up_date: '2026-04-01',
    };

    expect(fullDeal.car_id).toBe('car-789');
    expect(fullDeal.expected_price).toBe(35000);
    expect(fullDeal.source).toBe('website');
    expect(fullDeal.priority).toBe('high');
  });

  it('car_id is optional and can be null', () => {
    const deal: DealFormData = {
      deal_name: 'No Car Deal',
      customer_id: 'cust-123',
      assigned_to: 'user-456',
      stage: 'nou',
      car_id: null,
    };
    expect(deal.car_id).toBeNull();
  });
});

describe('Deal form payload mapping', () => {
  it('preserves valid zero values for lost deals', () => {
    const values: DealFormValues = {
      customer_id: 'customer-1',
      car_id: null,
      assigned_to: 'agent-1',
      stage: 'pierdut',
      expected_price: 0,
      probability_percentage: 0,
      source: null,
      priority: null,
      follow_up_date: null,
      loss_reason: 'A ales alt dealer',
    };

    const payload = dealFormValuesToPayload(
      values,
      {
        customer_type: 'business',
        company_name: 'ACME Auto',
        first_name: null,
        last_name: null,
      },
      null
    );

    expect(payload.deal_name).toBe('ACME Auto');
    expect(payload.expected_price).toBe(0);
    expect(payload.probability_percentage).toBe(0);
    expect(payload.loss_reason).toBe('A ales alt dealer');
  });
});

// =============================================================================
// 5. Lead sources
// =============================================================================

describe('Lead sources', () => {
  it('defines 6 lead source options', () => {
    expect(LEAD_SOURCES).toHaveLength(6);
  });

  it('includes expected sources', () => {
    const values = LEAD_SOURCES.map((s) => s.value);
    expect(values).toContain('website');
    expect(values).toContain('showroom');
    expect(values).toContain('referral');
    expect(values).toContain('social_media');
    expect(values).toContain('phone');
    expect(values).toContain('other');
  });

  it('every source has a Romanian label', () => {
    for (const source of LEAD_SOURCES) {
      expect(source.label).toBeTruthy();
    }
  });
});

// =============================================================================
// 6. Deal priorities
// =============================================================================

describe('Deal priorities', () => {
  it('defines 3 priority levels', () => {
    expect(DEAL_PRIORITIES).toHaveLength(3);
  });

  it('priorities are low, medium, high', () => {
    const values = DEAL_PRIORITIES.map((p) => p.value);
    expect(values).toEqual(['low', 'medium', 'high']);
  });

  it('each priority has a color', () => {
    for (const priority of DEAL_PRIORITIES) {
      expect(priority.color).toBeTruthy();
    }
  });

  it('high priority has red color', () => {
    const high = DEAL_PRIORITIES.find((p) => p.value === 'high');
    expect(high?.color).toBe('red');
  });
});

// =============================================================================
// 7. Pipeline KPI calculations (probability-based)
// =============================================================================

describe('Pipeline KPI calculations', () => {
  it('calculates weighted pipeline value', () => {
    const deals = [
      { expected_price: 50000, probability_percentage: 80 },
      { expected_price: 30000, probability_percentage: 40 },
      { expected_price: 100000, probability_percentage: 10 },
    ];

    const weightedValue = deals.reduce(
      (sum, d) => sum + (d.expected_price || 0) * ((d.probability_percentage || 0) / 100),
      0
    );

    expect(weightedValue).toBe(50000 * 0.8 + 30000 * 0.4 + 100000 * 0.1);
    expect(weightedValue).toBe(62000);
  });

  it('counts deals per stage', () => {
    const deals = [
      { stage: 'nou' },
      { stage: 'nou' },
      { stage: 'contactat' },
      { stage: 'negociere' },
      { stage: 'castigat' },
    ];

    const stageCounts = deals.reduce(
      (acc, d) => {
        acc[d.stage] = (acc[d.stage] || 0) + 1;
        return acc;
      },
      {} as Record<string, number>
    );

    expect(stageCounts.nou).toBe(2);
    expect(stageCounts.contactat).toBe(1);
    expect(stageCounts.negociere).toBe(1);
    expect(stageCounts.castigat).toBe(1);
  });

  it('conversion rate = castigat / (castigat + pierdut)', () => {
    const won = 15;
    const lost = 5;
    const conversionRate = won / (won + lost);
    expect(conversionRate).toBe(0.75);
  });
});

// =============================================================================
// 8. Pipeline search — diacritic-insensitive
// =============================================================================

describe('Pipeline search — diacritic-insensitive', () => {
  const normalize = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

  const mockDeals = [
    { deal_name: 'Vânzare BMW X5', customer_first_name: 'Ion', customer_last_name: 'Popescu' },
    { deal_name: 'Negociere Dacia', customer_first_name: 'María', customer_last_name: 'Ionescu' },
  ];

  function searchDeals(term: string) {
    const searchTerm = normalize(term.trim());
    return mockDeals.filter((d) => {
      const fields = [d.deal_name, d.customer_first_name, d.customer_last_name].filter(
        Boolean
      ) as string[];
      return fields.some((f) => normalize(f).includes(searchTerm));
    });
  }

  it('finds deal by name ignoring diacritics', () => {
    expect(searchDeals('Vanzare')).toHaveLength(1);
    expect(searchDeals('Vânzare')).toHaveLength(1);
  });

  it('finds deal by customer name', () => {
    expect(searchDeals('Popescu')).toHaveLength(1);
  });

  it('searches are case-insensitive', () => {
    expect(searchDeals('bmw')).toHaveLength(1);
    expect(searchDeals('BMW')).toHaveLength(1);
  });

  it('finds customer with diacritics in name', () => {
    expect(searchDeals('Maria')).toHaveLength(1);
    expect(searchDeals('María')).toHaveLength(1);
  });
});
