import { cn } from '@/lib/utils'
import {
  Car,
  CheckCircle2,
  FileText,
  MessageSquare,
  Phone,
  User,
} from 'lucide-react'

type LeadStatus =
  | 'nou'
  | 'contactat'
  | 'activ'
  | 'test_drive'
  | 'in_negociere'
  | 'contract_pregatit'
  | 'client'
  | 'inactiv'
  | 'de_recontactat'

interface CustomerJourneyStepperProps {
  status: LeadStatus | null | undefined
  onStatusChange?: (status: LeadStatus) => void
  readonly?: boolean
}

interface Stage {
  key: LeadStatus
  label: string
  icon: React.ElementType
  stageIndex: number
}

const STAGES: Stage[] = [
  { key: 'nou', label: 'Nou', icon: User, stageIndex: 0 },
  { key: 'contactat', label: 'Contactat', icon: Phone, stageIndex: 1 },
  { key: 'test_drive', label: 'Test Drive', icon: Car, stageIndex: 2 },
  { key: 'in_negociere', label: 'Negociere', icon: MessageSquare, stageIndex: 3 },
  { key: 'contract_pregatit', label: 'Contract', icon: FileText, stageIndex: 4 },
  { key: 'client', label: 'Vândut', icon: CheckCircle2, stageIndex: 5 },
]

/**
 * Maps a LeadStatus to a numeric stage index used for comparison.
 * `activ` is between contactat (1) and test_drive (2), mapped to 1.5.
 */
function getStageIndex(status: LeadStatus | null | undefined): number {
  switch (status) {
    case 'nou':
      return 0
    case 'contactat':
      return 1
    case 'activ':
      return 1.5
    case 'test_drive':
      return 2
    case 'in_negociere':
      return 3
    case 'contract_pregatit':
      return 4
    case 'client':
      return 5
    default:
      return -1
  }
}

const SPECIAL_STATES: Record<
  string,
  { label: string; colorClass: string; dotClass: string }
> = {
  inactiv: {
    label: 'Inactiv',
    colorClass:
      'bg-gray-100 text-gray-600 border-gray-200 dark:bg-gray-900 dark:text-gray-400 dark:border-gray-700',
    dotClass: 'bg-gray-400',
  },
  de_recontactat: {
    label: 'De Recontactat',
    colorClass:
      'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800',
    dotClass: 'bg-amber-500',
  },
}

export const CustomerJourneyStepper = ({
  status,
  onStatusChange,
  readonly,
}: CustomerJourneyStepperProps) => {
  const normalizedStatus = status ?? 'nou'

  // Special states — render a compact badge instead of the stepper
  if (normalizedStatus === 'inactiv' || normalizedStatus === 'de_recontactat') {
    const cfg = SPECIAL_STATES[normalizedStatus]
    return (
      <div
        className={cn(
          'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium',
          cfg.colorClass,
        )}
      >
        <span className={cn('h-1.5 w-1.5 rounded-full', cfg.dotClass)} />
        {cfg.label}
      </div>
    )
  }

  const currentIndex = getStageIndex(normalizedStatus)

  return (
    <div className="w-full overflow-x-auto">
      <div className="flex min-w-[420px] items-start">
        {STAGES.map((stage, i) => {
          const Icon = stage.icon
          const isCurrentStage = (() => {
            if (currentIndex === 1.5) {
              // `activ` — highlight contactat as current
              return stage.stageIndex === 1
            }
            return stage.stageIndex === currentIndex
          })()
          const isCompletedStage = (() => {
            if (currentIndex === 1.5) {
              return stage.stageIndex < 1
            }
            return stage.stageIndex < currentIndex
          })()
          const isFutureStage = !isCurrentStage && !isCompletedStage
          const isLast = i === STAGES.length - 1
          const isClickable = !readonly && onStatusChange

          return (
            <div key={stage.key} className="flex flex-1 items-start">
              {/* Step node + label */}
              <div className="flex flex-col items-center gap-1">
                {/* Circle */}
                <button
                  type="button"
                  disabled={!isClickable}
                  onClick={() => {
                    if (isClickable) {
                      onStatusChange(stage.key)
                    }
                  }}
                  className={cn(
                    'relative flex h-7 w-7 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
                    isCompletedStage &&
                      'bg-green-600 text-white dark:bg-green-500',
                    isCurrentStage &&
                      'bg-primary text-primary-foreground',
                    isFutureStage &&
                      'border-2 border-muted-foreground/30 bg-background text-muted-foreground/40',
                    isClickable && !isCurrentStage && 'cursor-pointer hover:opacity-80',
                    !isClickable && 'cursor-default',
                  )}
                  aria-label={stage.label}
                  aria-current={isCurrentStage ? 'step' : undefined}
                >
                  {/* Pulsing ring for current stage */}
                  {isCurrentStage && (
                    <span className="absolute inset-0 animate-ping rounded-full bg-primary opacity-25" />
                  )}
                  <Icon className="h-3 w-3 relative z-10" aria-hidden="true" />
                </button>

                {/* Label */}
                <span
                  className={cn(
                    'text-[10px] leading-none text-center max-w-[52px] break-words',
                    isCompletedStage && 'font-medium text-green-700 dark:text-green-400',
                    isCurrentStage && 'font-semibold text-foreground',
                    isFutureStage && 'text-muted-foreground/60',
                  )}
                >
                  {stage.label}
                </span>
              </div>

              {/* Connector line (not after last) */}
              {!isLast && (
                <div className="mt-3.5 flex-1 px-0.5">
                  <div
                    className={cn(
                      'h-0.5 w-full transition-colors',
                      // Line is filled if the *next* stage is completed or current
                      (() => {
                        const nextStageIndex = STAGES[i + 1].stageIndex
                        if (currentIndex === 1.5) {
                          return nextStageIndex <= 1
                            ? 'bg-green-500'
                            : 'bg-muted-foreground/20'
                        }
                        return nextStageIndex <= currentIndex
                          ? 'bg-green-500'
                          : 'bg-muted-foreground/20'
                      })(),
                    )}
                  />
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
