import { invokeRoute, workspaceAccess, workspaceRevokeAccess } from '@tenon-app/contracts'
import { useEffect, useState } from 'react'
import type { JSX } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { PathText } from '@/components/ui/path-text'
import { visible } from '@/lib/visible'
import { groupTitle, settingButton, settingRow } from './fields'

/**
 * 「权限与网络」's second block (spec 06 §界面「设置」「文件夹授权」): the folders 「以后都允许」 kept,
 * each revocable on its own. Revoking only brings the dialog back for later picks; a task already
 * using the folder keeps it.
 */
export function FolderAccessSection(): JSX.Element {
  const { t } = useTranslation()
  const [folders, setFolders] = useState<readonly string[] | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let live = true
    void invokeRoute(window.tenon, workspaceAccess, {}).then((result) => {
      if (live && result.ok) setFolders(result.data.folders)
    })
    return () => {
      live = false
    }
  }, [])
  const revoke = async (folder: string) => {
    setBusy(true)
    const result = await invokeRoute(window.tenon, workspaceRevokeAccess, { folder })
    if (result.ok) setFolders(result.data.folders)
    setBusy(false)
  }
  return (
    <section
      data-testid="folder-access"
      aria-labelledby="folder-access-title"
      className="font-sans text-ui-sm"
    >
      <h3 id="folder-access-title" className={groupTitle}>
        {t('folder.access.title')}
      </h3>

      {folders === null ? null : folders.length === 0 ? (
        <p data-testid="folder-access-empty" className="py-3 text-text-muted">
          {t('folder.access.empty')}
        </p>
      ) : (
        <ul className="divide-y divide-border-subtle">
          {folders.map((folder, index) => (
            <li key={folder} data-testid="folder-access-item" className={settingRow}>
              <div className="min-w-0 flex-1">
                <PathText className="font-mono text-ui-sm" text={visible(folder)} />
                <p id={`folder-revoke-hint-${index}`} className="mt-0.5 text-ui-sm text-text-muted">
                  {t('folder.access.revokeHint')}
                </p>
              </div>
              <Button
                variant="outline"
                className={settingButton}
                size="sm"
                disabled={busy}
                data-testid="folder-access-revoke"
                aria-describedby={`folder-revoke-hint-${index}`}
                aria-label={t('folder.access.revokeLabel', { path: visible(folder) })}
                onClick={() => void revoke(folder)}
              >
                {t('folder.access.revoke')}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
