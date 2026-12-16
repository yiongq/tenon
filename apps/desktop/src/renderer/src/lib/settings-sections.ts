/**
 * Account menu order is the catalogue order. Only the settings rail uses railOrder.
 * Every id also supplies a hash target, a panel and an icon.
 */
export const SETTINGS_SECTIONS = [
  {
    id: 'providers',
    railOrder: 0,
    /** The rail's label. */
    labelKey: 'settings.providers.title',
    /** The account menu's label for the same section. */
    menuKey: 'account.providers',
  },
  { id: 'connectors', railOrder: 2, labelKey: 'mcp.title', menuKey: 'mcp.title' },
  { id: 'permissions', railOrder: 1, labelKey: 'sandbox.title', menuKey: 'sandbox.title' },
] as const

export const SETTINGS_NAVIGATION = SETTINGS_SECTIONS.toSorted((a, b) => a.railOrder - b.railOrder)

export type SettingsPane = (typeof SETTINGS_SECTIONS)[number]['id']

export const SETTINGS_PANES: readonly SettingsPane[] = SETTINGS_SECTIONS.map(({ id }) => id)

export function isSettingsPane(value: unknown): value is SettingsPane {
  return SETTINGS_PANES.some((pane) => pane === value)
}

const PREFIX = '#settings/'

/** The location hash that opens `pane` (`#settings/providers`). */
export function settingsHash(pane: SettingsPane): string {
  return `${PREFIX}${pane}`
}

/** The section a location hash names, or null for any other hash. */
export function paneOfHash(hash: string): SettingsPane | null {
  if (!hash.startsWith(PREFIX)) return null
  const id = hash.slice(PREFIX.length)
  return isSettingsPane(id) ? id : null
}
