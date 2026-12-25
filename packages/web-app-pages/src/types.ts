export interface MenuItem {
  label: string
  icon: string
  run: () => void
  /** icons without a -line variant use 'none' */
  fill?: 'line' | 'none'
  /** starts a titled group in the menu */
  section?: string
}
