import { chooseFromRow, freshProfile, launchSessions, listLoaded } from './helpers/sessions.js'
import { expect, test } from './helpers/test.js'

// #166 owns both widths. Measure each on its own disposable profile.
for (const action of ['rename', 'delete'] as const) {
  test('restore-dialog 验收 1: 普通框宽 440（依赖 #166） ' + action, async () => {
    const { app, page } = await launchSessions(freshProfile('restore-control-' + action))
    try {
      await listLoaded(page)
      await chooseFromRow(page, 'MIDX', action)
      await expect(page.getByTestId(action + '-dialog')).toHaveCSS('width', '440px')
      await page.getByTestId(action + '-cancel').click()
    } finally {
      await app.close()
    }
  })
}
