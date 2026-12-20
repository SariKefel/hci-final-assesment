import {
  CalendarIcon,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ChevronsUpDown,
  ChevronUp,
  EyeOff,
  PlusCircle,
  SearchIcon,
  Settings2,
  X,
  XCircle,
  type LucideIcon,
} from "lucide-react"
import type * as React from "react"

const lucideIcons = {
  CalendarIcon,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ChevronsUpDown,
  ChevronUp,
  EyeOff,
  PlusCircle,
  SearchIcon,
  Settings2,
  X,
  XCircle,
} satisfies Record<string, LucideIcon>

export type LucideIconName = keyof typeof lucideIcons

interface IconPlaceholderProps extends React.ComponentProps<"svg"> {
  lucide: LucideIconName
  tabler?: string
  hugeicons?: string
  phosphor?: string
  remixicon?: string
}

export function IconPlaceholder({
  lucide,
  tabler: _tabler,
  hugeicons: _hugeicons,
  phosphor: _phosphor,
  remixicon: _remixicon,
  ...props
}: IconPlaceholderProps) {
  const Icon = lucideIcons[lucide]
  return <Icon aria-hidden="true" {...props} />
}
