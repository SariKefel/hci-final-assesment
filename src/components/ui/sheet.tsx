import * as Dialog from "@radix-ui/react-dialog"
import { X } from "lucide-react"
import type { ComponentProps } from "react"

export const Sheet = Dialog.Root
export const SheetTitle = Dialog.Title
export const SheetDescription = Dialog.Description

export function SheetContent({ children, ...props }: ComponentProps<typeof Dialog.Content>) {
  return (
    <Dialog.Portal>
      <Dialog.Overlay className="sheet-overlay" />
      <Dialog.Content className="sheet-content" {...props}>
        <Dialog.Close className="sheet-close row-action" aria-label="Close request details">
          <X aria-hidden="true" size={21} />
        </Dialog.Close>
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  )
}
