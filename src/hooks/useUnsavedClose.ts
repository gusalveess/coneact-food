import { useEffect, useRef, useState } from 'react'

/**
 * Detecta alterações em um modal e oferece confirmação antes de fechar.
 * Uso:
 *   const { attemptClose, confirmingClose, cancelClose, doClose } = useUnsavedClose(showModal, editing, () => setShowModal(false))
 *   <div className="modal-backdrop" onClick={e => { if (e.target === e.currentTarget) attemptClose() }}>
 *   {confirmingClose && <ConfirmModal ... onConfirm={doClose} onCancel={cancelClose} />}
 */
export function useUnsavedClose<T>(open: boolean, current: T, close: () => void) {
  const initial = useRef<string | null>(null)
  const [confirmingClose, setConfirmingClose] = useState(false)

  useEffect(() => {
    if (open && initial.current === null) {
      initial.current = JSON.stringify(current)
    } else if (!open) {
      initial.current = null
      setConfirmingClose(false)
    }
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  function attemptClose() {
    if (initial.current !== null && initial.current !== JSON.stringify(current)) {
      setConfirmingClose(true)
    } else {
      close()
    }
  }
  function doClose() {
    setConfirmingClose(false)
    close()
  }
  function cancelClose() {
    setConfirmingClose(false)
  }
  return { attemptClose, confirmingClose, doClose, cancelClose }
}
