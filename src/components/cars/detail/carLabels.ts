/**
 * Romanian display labels for Car enum columns. Colocated with the detail
 * tab cards that consume them. (Other modules — reports, share page —
 * still keep local copies; migrate opportunistically.)
 */

export const FUEL_LABELS: Record<string, string> = {
  gasoline: 'Benzină',
  diesel: 'Diesel',
  electric: 'Electric',
  hybrid: 'Hibrid',
  hybrid_gasoline: 'Hibrid Benzină',
  hybrid_diesel: 'Hibrid Diesel',
  lpg: 'GPL',
  cng: 'GNC',
};

export const TRANSMISSION_LABELS: Record<string, string> = {
  manual: 'Manuală',
  automatic: 'Automată',
  semi_automatic: 'Semi-automată',
};

export const DRIVETRAIN_LABELS: Record<string, string> = {
  fwd: 'Tracțiune față',
  rwd: 'Tracțiune spate',
  awd: 'Tracțiune integrală',
  '4wd': '4x4',
};

export const CONDITION_LABELS: Record<string, string> = {
  new: 'Nou',
  used: 'Second-hand',
  demo: 'Demo',
};
