// 一次性研究程序，输出到终端，不进产品代码。
/* eslint-disable no-console, unicorn/prefer-array-find, unicorn/consistent-function-scoping */
// stream-progress 挑刺评审（2026-12-11，审 5c25527）用的小程序。
// 把 spec §步骤组 的「分组」「组的状态」「排队的步骤」「做完」「一步的结局」与 §接口 的步骤位按字面写成函数，
// 枚举长度 ≤ 5 的事件序列（live 与重画各跑一遍），机械检查四条不变量，再跑几段手写的情形。
// 跑法：node docs/features/stream-progress/research/grouping-orders.mjs
// 只编码 spec 文字；结局、文案、标记的事实取自仓库（见各段注释），不 import 仓库代码。

// ── 模型 ──────────────────────────────────────────────────────────────────────
// 一段对话压平成先后有序的项（跨几条助手消息也只是先后）：
//   user | text(t) | think(t) | tool(key,name,batch,outcome,seenAt) | end(code)   end 只在 live 有（Turn.end）
const ok = { state: 'completed', source: null, isError: false }

// §步骤组「分组」+「排队的步骤」，照字面。返回组、不在任何组里的工具调用、含糊处。
function groupsOf(items, { live, pending }) {
  const groups = []
  const loose = [] // 不进任何组的非 Ask 调用：步骤位「不是某组第一步就什么都不画」
  const notes = new Set()
  let cur = null
  let askBatch = null
  const close = () => {
    if (cur) groups.push(cur)
    cur = null
  }
  const anchor = pending ? items.find((i) => i.k === 'tool' && i.key === pending) : undefined
  items.forEach((it, idx) => {
    if (it.k === 'user') {
      close()
      askBatch = null
    } else if (it.k === 'text') {
      if (it.t.trim() !== '') close()
    } else if (it.k === 'think') {
      if (it.t.trim() !== '') (cur ??= { idx, steps: [] }).steps.push({ ...it, idx })
    } else if (it.k === 'end') {
      if (!live) return
      if (it.code === null)
        notes.add(
          'Run 以 error 结束、endReason 为 null：「以 paused 以外的码结束」断不断，规则没说',
        )
      if (it.code !== 'paused') close() // 按「null 不是 paused」读
    } else if (it.name === 'AskUserQuestion') {
      close()
      askBatch = it.batch
    } // Ask 行照 02 另画
    else if (askBatch !== null && it.batch === askBatch) loose.push(it) // 「排在它后面的调用不进任何组」
    else {
      const queued =
        anchor !== undefined &&
        anchor.batch === it.batch &&
        idx > items.indexOf(anchor) &&
        it.outcome === null
      ;(cur ??= { idx, steps: [] }).steps.push({ ...it, idx, queued })
    }
  })
  close()
  return { groups: groups.filter((g) => g.steps.some((s) => !s.queued)), loose, notes: [...notes] }
}

// §步骤组「组的状态」，照字面：待批卡所在组 → waiting；running 且「这一组是这一轮到目前为止最后的东西
// （后面没有正文、没有别的组）」→ running；其余 → done。括注只排除正文与别的组：用户消息、Ask 行、不进组的调用都不算。
function stateOf(g, all, items, { pending, running }) {
  if (pending && g.steps.some((s) => s.key === pending)) return 'waiting'
  const after = items.slice(g.steps.at(-1).idx + 1)
  const blocked =
    after.some((i) => i.k === 'text' && i.t.trim() !== '') || all.some((h) => h.idx > g.idx)
  return running && !blocked ? 'running' : 'done'
}

// §步骤组「一步的结局」，照字面（从上到下第一条成立的）。注意：没有 outcome 为 null 的一支。
const BLOCK = new Set(['policy', 'user-disabled', 'protected', 'inspector', 'sandbox'])
function outcomeOf(o) {
  if (o?.state === 'uncertain') return '可能已执行'
  if (BLOCK.has(o?.source) || o?.approval === 'denied-on-rejudge') return '被拦下'
  if (
    o?.approval === 'denied' ||
    o?.state === 'not-run' ||
    o?.source === 'user-rejected' ||
    o?.source === 'superseded'
  )
    return '没执行'
  if (o?.source === 'stopped' || o?.source === 'app-exit') return '已停止'
  if ((o?.source ?? null) !== null || (o?.state === 'completed' && o?.isError === true))
    return '没做成'
  return '做成'
}

// ── 1. 枚举 ───────────────────────────────────────────────────────────────────
// 字母表：T 新一批的已收口调用；S 与上一个调用同批、已收口；N 与上一个调用同批、还没收口（outcome null）；A 已答完的 Ask（新一批）；
// X 非空正文；W 空白正文；H 思考；U 用户消息；P / C / E 以 paused / completed / null 结束 Run。
const ALPHA = ['T', 'S', 'N', 'A', 'X', 'W', 'H', 'U', 'P', 'C', 'E']
function build(word) {
  const items = []
  let batch = 0
  let lastTool = null
  for (const [i, c] of [...word].entries()) {
    const key = `${c}${i}`
    if (c === 'T') {
      batch += 1
      items.push((lastTool = { k: 'tool', key, name: 'Read', batch, outcome: ok }))
    } else if (c === 'S') {
      const b = lastTool ? lastTool.batch : ++batch
      items.push((lastTool = { k: 'tool', key, name: 'Read', batch: b, outcome: ok }))
    } else if (c === 'N') {
      const b = lastTool ? lastTool.batch : ++batch
      items.push((lastTool = { k: 'tool', key, name: 'Bash', batch: b, outcome: null }))
    } else if (c === 'A') {
      batch += 1
      items.push((lastTool = { k: 'tool', key, name: 'AskUserQuestion', batch, outcome: ok }))
    } else if (c === 'X') items.push({ k: 'text', t: 'hi' })
    else if (c === 'W') items.push({ k: 'text', t: ' \n' })
    else if (c === 'H') items.push({ k: 'think', t: 'hmm' })
    else if (c === 'U') {
      items.push({ k: 'user' })
      lastTool = null
    } else items.push({ k: 'end', code: c === 'P' ? 'paused' : c === 'C' ? 'completed' : null })
  }
  return items
}
const words = (n) => (n === 0 ? [''] : words(n - 1).flatMap((w) => ALPHA.map((c) => w + c)))
const all = [1, 2, 3, 4, 5].flatMap(words)

const found = {
  loose: null,
  nowait: null,
  doneNull: null,
  liveReplay: null,
  userAfter: null,
  endNull: null,
}
const counts = Object.fromEntries(Object.keys(found).map((k) => [k, 0]))
const seenWords = Object.fromEntries(Object.keys(found).map((k) => [k, new Set()]))
const hit = (k, w, extra = '') => {
  if (!seenWords[k].has(w)) {
    seenWords[k].add(w)
    counts[k] += 1
  }
  if (found[k] === null || w.length < found[k].w.length) found[k] = { w, extra }
}
for (const w of all) {
  const items = build(w)
  const firstNull = items.find(
    (i) => i.k === 'tool' && i.outcome === null && i.name !== 'AskUserQuestion',
  )
  for (const pending of [null, firstNull?.key ?? null]) {
    for (const running of [true, false]) {
      if (pending !== null && running) continue // 02 §进行中、暂停：等卡时 Run 已以 paused 结束
      const ctx = { live: true, pending, running }
      const { groups, loose, notes } = groupsOf(items, ctx)
      // 不变量 1：每个非 Ask 调用要么在组里，要么作为排队步骤由影子卡代表。只数已收口的（Ask 已答完、它们也跑完了），
      // 排除「等提问时排在 Ask 行下」这种 02 本来就画排队行的情形
      const closedLoose = loose.filter((l) => l.outcome !== null)
      if (closedLoose.length > 0) hit('loose', w, closedLoose.map((l) => l.key).join(','))
      // 不变量 2：有待批的卡，就有一组是「需要你处理」
      if (pending && !groups.some((g) => stateOf(g, groups, items, ctx) === 'waiting'))
        hit('nowait', w, `pending=${pending}`)
      // 不变量 3：「做完」的组里没有 outcome 为 null 的调用（否则「一步的结局」落到「其余 → 做成」）。
      // 只看真会出现的那一段：最后一个 Run 以 paused 结束、卡还没读回（session-store.ts 收到 done 后才 void refreshPending()；
      // 02 §Run 结束：先 lease.finish()（run.state 推 running:false）再发 run-ended）
      const lastEnd = items.filter((i) => i.k === 'end').at(-1)
      if (lastEnd?.code === 'paused' && pending === null && running === false)
        for (const g of groups)
          if (
            stateOf(g, groups, items, ctx) === 'done' &&
            g.steps.some((s) => s.k === 'tool' && !s.queued && s.outcome === null)
          )
            hit('doneNull', w, `pending=${pending} running=${running}`)
      // 含糊处 a：组后面只有用户消息（插入的排队消息）时，字面规则仍算「最后的东西」
      for (const g of groups)
        if (
          stateOf(g, groups, items, ctx) === 'running' &&
          items.slice(g.steps.at(-1).idx + 1).some((i) => i.k === 'user')
        )
          hit('userAfter', w)
      if (notes.length > 0) hit('endNull', w)
      // 不变量 4：live 与重画分组相同，例外只在「失败后继续」（live 在非 paused 的 Run 结束处断开）
      if (pending === null && running === false) {
        const sig = (r) =>
          r.groups.map((g) => g.steps.map((s) => s.key ?? 'H').join('+')).join(' | ')
        const replay = groupsOf(
          items.filter((i) => i.k !== 'end'),
          { live: false, pending: null },
        )
        if (sig(replay) !== sig({ groups })) hit('liveReplay', w)
      }
    }
  }
}
const label = {
  loose: '不变量 1 破：Ask 之后的同批调用不进任何组，步骤位什么都不画',
  nowait: '不变量 2 破：有待批的卡，却没有组行是「需要你处理」',
  doneNull:
    '不变量 3 破：paused 之后、卡读回之前，「做完」的组里有 outcome 为 null 的调用，结局按字面落到「做成」',
  userAfter: '含糊：组后面只有用户消息时，「最后的东西」仍成立，组照字面是进行中',
  endNull: '含糊：Run 以 endReason 为 null 的 error 结束，断不断没写',
  liveReplay:
    '不变量 4（预期内）：live 与重画分组不同，都在非 paused 的 Run 结束处——对应验收 11 的「失败后继续」例外',
}
console.log(
  `== 1. 枚举：长度 1–5 的序列 ${all.length} 条 × live 的 pending / running 组合（计数按序列，不按组合） ==`,
)
console.log(
  '   记号：T 新一批已收口调用 S 同批已收口 N 同批未收口 A Ask X 正文 W 空白正文 H 思考 U 用户消息 P/C/E Run 以 paused/completed/null 结束',
)
for (const k of Object.keys(found)) {
  if (found[k] === null) continue
  console.log(
    `  ${label[k]}\n    ${counts[k]} 例；最短：${found[k].w}${found[k].extra ? `（${found[k].extra}）` : ''}`,
  )
}

// ── 2. 手写情形 ───────────────────────────────────────────────────────────────
const tool = (key, name, batch, outcome = null) => ({ k: 'tool', key, name, batch, outcome })
function show(title, items, ctx) {
  const { groups, loose } = groupsOf(items, ctx)
  console.log(`\n  ${title}`)
  for (const g of groups) {
    const steps = g.steps.filter((s) => s.k === 'tool')
    console.log(
      `    组 [${g.steps.map((s) => s.key ?? 'think').join(',')}] 状态=${stateOf(g, groups, items, ctx)} ` +
        `结局=${steps.map((s) => `${s.key}:${s.queued ? '排队' : (s.outcome === null ? 'null→' : '') + outcomeOf(s.outcome)}`).join(' ')}`,
    )
  }
  for (const l of loose) console.log(`    ${l.key} 不在任何组：不画`)
}
console.log('\n== 2. 手写情形 ==')
show(
  '2a 收到 paused 的 done、refreshPending 读回之前（每张卡都有这一段；重开会话时 open() 读卡之前同理）',
  [{ k: 'user' }, tool('c', 'Bash', 1), tool('d', 'Bash', 1), { k: 'end', code: 'paused' }],
  { live: true, pending: null, running: false },
)
show(
  '2b 重启后重画、卡已读回：§接口 说 running / waiting / queued「只在 live 有」，验收 12 却要求重启后卡照出、组行照变',
  [{ k: 'user' }, tool('c', 'Bash', 1), tool('d', 'Bash', 1)],
  { live: false, pending: 'c', running: false },
)
show(
  '2c 同批 [Ask, Bash]，Ask 答完、Bash 在跑（02 §阶段 2：等提问时同批后面的调用排在 Ask 行下）',
  [
    { k: 'user' },
    tool('a', 'Read', 1, ok),
    tool('q', 'AskUserQuestion', 2, ok),
    tool('b', 'Bash', 2),
  ],
  { live: true, pending: null, running: true },
)
show(
  '2d 同批 [Ask, Bash]，Ask 答完、Bash 出卡',
  [{ k: 'user' }, tool('q', 'AskUserQuestion', 1, ok), tool('b', 'Bash', 1)],
  { live: true, pending: 'b', running: false },
)
// 子任务卡：父会话一批 [Agent, Bash]，子会话里的调用出卡。spec §步骤组「组的状态」按 Agent 调用定组；
// 「排队的步骤」取 02 原排队行的数据——02 写「子会话转上来的卡按 card.sessionId 读子会话」，所以父会话的 Bash 不算排队。
// 今天的 ToolRow.queuedBehindCard 与 <QueuedRows callKey={pending.anchorCallKey}/> 读的却是父会话那一行。
{
  const items = [{ k: 'user' }, tool('g', 'Agent', 1), tool('b', 'Bash', 1)]
  const spec = groupsOf(items, { live: true, pending: null }) // 照 02：父会话没有排队步骤
  const code = groupsOf(items, { live: true, pending: 'g' }) // 照今天的代码：按 anchorCallKey 读父会话
  const rows = (r) =>
    r.groups[0].steps
      .filter((s) => !s.queued)
      .map((s) => s.key)
      .join(',')
  console.log(
    `\n  2e 子任务卡（父会话一批 [Agent, Bash]）：照 02 原文组里画 [${rows(spec)}]（Bash 以 outcome null 的行出现），` +
      `照今天的代码画 [${rows(code)}]（Bash 当排队藏起）；影子卡数也随之不同`,
  )
}

// ── 3. 做完的小结 ─────────────────────────────────────────────────────────────
// §步骤组「做完」：类别同 presentation-r1 原表，含改文件、删文件；§一直要成立的规矩：「结算行与组小结不写同一类数字」；
// §结算行：结算行写改了、删了几个文件；§对 presentation-r1 §结算行：只「读文件、查找、命令、联网、连接器五行挪到步骤组」。
const CAT = {
  Read: 'read',
  Glob: 'search',
  Grep: 'search',
  Edit: 'write',
  Write: 'write',
  Delete: 'delete',
  Bash: 'command',
  WebFetch: 'online',
}
function groupSummary(steps, { withChanges }) {
  const done = {}
  for (const s of steps) {
    if (outcomeOf(s.outcome) !== '做成') continue
    const c = CAT[s.name] ?? 'connector'
    if ((c === 'read' || c === 'search') && s.outcome.permission === 'own-output-read') continue
    if (!withChanges && (c === 'write' || c === 'delete')) continue
    done[c] = (done[c] ?? 0) + 1
  }
  return Object.entries(done)
    .map(([c, n]) => `${c}×${n}`)
    .join('，')
}
const settlement = (steps) =>
  steps.filter((s) => outcomeOf(s.outcome) === '做成' && ['write', 'delete'].includes(CAT[s.name]))
    .length
console.log('\n== 3. 组小结 vs 结算行 ==')
for (const [label3, steps] of [
  ['一组只有一次成功的 Edit', [{ name: 'Edit', outcome: ok }]],
  [
    '一组只有回读自己落盘输出的 Read（对话形态的 Read 只能读它）',
    [{ name: 'Read', outcome: { ...ok, permission: 'own-output-read' } }],
  ],
  [
    '一组 Read + Edit',
    [
      { name: 'Read', outcome: ok },
      { name: 'Edit', outcome: ok },
    ],
  ],
]) {
  const a = groupSummary(steps, { withChanges: true })
  const b = groupSummary(steps, { withChanges: false })
  console.log(
    `  ${label3}：读法甲（照「做完」含改/删）小结「${a || '（空）'}」；读法乙（照「五行挪到组」）小结「${b || '（空）'}」；结算行改动数 ${settlement(steps)}` +
      `${a.includes('write') && settlement(steps) > 0 ? '  !! 甲：同一个数在两处' : ''}${a === '' ? '  !! 甲：小结为空，组行只剩 ›' : ''}${b === '' ? '  !! 乙：小结为空，组行只剩 ›' : ''}`,
  )
}

// ── 4. 一步的结局 vs 行尾标记 ──────────────────────────────────────────────────
// 事实：kernel tools/executor.ts 把连接器 McpUnauthorizedError 收成 state not-run + connector-unauthorized（行上有「重新登录」钮）；
// tools/validate.ts、loop/batch.ts 的 unrunnableFacts 把 invalid-input、tool-unavailable 收成 not-run；02 §原因码表 timed-out 记 aborted / uncertain。
// spec「一步的结局」括注里 not-run 只列了：被拒之后的同批、取代、step-limit、blocked-repeatedly、停止时还没派发的。
// 05 §对 presentation-r1 §工具行「收起时的标记」：失败标记只给 completed 且 isError === true、且没有沙箱回执的行（lib/tool-row-effect.ts toolMarker）。
const rowFailed = (o) => o.sandbox === undefined && o.state === 'completed' && o.isError === true
console.log('\n== 4. 一步的结局（字面）与 05 的行尾「没做成」标记 ==')
for (const [label4, o] of [
  [
    'connector-unauthorized（带「重新登录」）',
    { state: 'not-run', source: 'connector-unauthorized', isError: true },
  ],
  ['invalid-input', { state: 'not-run', source: 'invalid-input', isError: true }],
  ['tool-unavailable', { state: 'not-run', source: 'tool-unavailable', isError: true }],
  ['timed-out（aborted）', { state: 'aborted', source: 'timed-out', isError: true }],
  ['crashed（aborted）', { state: 'aborted', source: 'crashed', isError: true }],
  ['completed + isError', { state: 'completed', source: null, isError: true }],
]) {
  const r = outcomeOf(o)
  const f = rowFailed(o)
  const flags = []
  if (
    r === '没执行' &&
    !['user-rejected', 'superseded', 'step-limit', 'blocked-repeatedly', 'stopped'].includes(
      o.source,
    )
  )
    flags.push('落进「没执行」，不在括注列举的来源里')
  if (r === '没做成' && !f) flags.push('小结数进「N 步没做成」，展开后那一行却没有「没做成」标记')
  console.log(
    `  ${label4}: 结局=${r}，行尾没做成=${f}${flags.length ? '  !! ' + flags.join('；') : ''}`,
  )
}

// ── 5. 进行中秒数 ─────────────────────────────────────────────────────────────
console.log('\n== 5. 进行中秒数 ==')
console.log(
  '  组里步骤 seenAt = [null（threadFromRows 画的）, 1000（重开后 live 收到的）]：§接口说 startedAt 是「组里最早一步在本窗口出现的时刻；重画为 null」，' +
    '取最早的非 null（1000，从这一刻重新计）还是因最早一步为 null 而走 runSince？两种读法  !!',
)
console.log(
  `  跨审批暂停的组：第一步 t=0 出现，卡等了 10 分钟，允许后 3 秒进行中行写 ${(600_000 + 3_000) / 1000} 秒（含人等卡的时间）  !!`,
)
