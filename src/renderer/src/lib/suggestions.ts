import type { Suggestion } from '@shared/types'

export function suggestionLabel(suggestion: Suggestion): string {
  switch (suggestion) {
    case 'stronglySuggestDelete':
      return 'Strong delete'
    case 'considerDelete':
      return 'Consider delete'
    case 'keepFrequent':
      return 'Keep'
    default:
      return 'Neutral'
  }
}

export function suggestionBadgeVariant(
  suggestion: Suggestion
): 'destructive' | 'outline' | 'secondary' | 'default' {
  switch (suggestion) {
    case 'stronglySuggestDelete':
      return 'destructive'
    case 'considerDelete':
      return 'outline'
    case 'keepFrequent':
      return 'secondary'
    default:
      return 'default'
  }
}
