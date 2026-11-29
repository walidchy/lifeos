import { useAppearance } from '../../lib/appearance'
import * as Dialog from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { useRef, type ReactNode } from 'react'

export function Modal({ open, onClose, title, description, drawer = false, fullscreen = false, children }: { open: boolean; onClose: () => void; title: string; description?: string; drawer?: boolean; fullscreen?: boolean; children: ReactNode }) {
  const { t } = useAppearance()
  const returnFocus = useRef(document.activeElement)

  return <Dialog.Root open={open} onOpenChange={value => { if (!value) onClose() }}>
    <Dialog.Portal>
      <Dialog.Overlay className="modal-overlay" />
      <Dialog.Content className={'modal-content' + (drawer ? ' record-editor' : '') + (fullscreen ? ' fullscreen-dialog' : '')} onCloseAutoFocus={event => {
        event.preventDefault()
        const target = returnFocus.current
        requestAnimationFrame(() => {
          if (document.activeElement === document.body && target instanceof HTMLElement && target.isConnected) target.focus()
        })
      }} {...(description ? {} : { 'aria-describedby': undefined })}>
        <div className="modal-heading">
          <Dialog.Title>{title}</Dialog.Title>
          <Dialog.Close className="icon-action" aria-label={t('Close')}><X size={20} /></Dialog.Close>
        </div>
        {description && <Dialog.Description className="muted">{description}</Dialog.Description>}
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}
