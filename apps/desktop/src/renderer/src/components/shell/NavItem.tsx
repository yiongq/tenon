import type { JSX, ReactNode } from 'react'

export interface NavItemProps {
  icon?: ReactNode
  label: string
  current?: boolean
  onClick: () => void
  testId?: string
  shortcut?: string
}

export function NavItem({
  icon,
  label,
  current,
  onClick,
  testId,
  shortcut,
}: NavItemProps): JSX.Element {
  return (
    <button
      type="button"
      data-testid={testId ?? 'nav-item'}
      aria-current={current ? 'page' : undefined}
      onClick={onClick}
      className="shell-row group/nav w-full gap-2 px-2"
    >
      {icon}
      <span className="truncate">{label}</span>
      {shortcut ? (
        <kbd
          aria-hidden
          className="ml-auto hidden font-sans text-micro text-text-secondary group-hover/nav:block group-focus-visible/nav:block"
        >
          {shortcut}
        </kbd>
      ) : null}
    </button>
  )
}
