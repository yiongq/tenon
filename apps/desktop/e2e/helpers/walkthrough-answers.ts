/**
 * What the walkthrough report does with the owner's answers (docs/features/error-logs plan 「Open」,
 * owner 2026-11-29): the two pieces of logic of the page's answer area, as plain functions so that
 * node can import and test them.
 *
 * The page has one `<script>`, and these two functions are written into it as they are: the report
 * puts `String(formatAnswers)` and `String(summarizeAnswers)` in the script block, so the logic that
 * is tested here is the logic that runs in the browser. For that each function stands alone: it
 * reads nothing but its parameters, imports nothing, and names no DOM or node API. Keep it so when
 * changing them (no module-level constants, no helpers shared between the two, no inner functions
 * that are named: a transform that keeps names would add a call to a helper the page does not have;
 * and no `??` or `?.`, which a transform that rewrites them may hoist a variable for out of the
 * function).
 *
 * The text that is copied, in a fixed shape, one line to a section, in the order of the page:
 *
 *     error-logs 走查回答（报告生成于 <时间>，提交 <短号，没有就不写>）
 *     1. <场景标题>：对
 *     2. <场景标题>：不对 —— <说明>
 *     3. <场景标题>：有疑问 —— <说明>
 *     4. <场景标题>：（没答）
 *
 * A note that runs over several lines goes on the same line after 「——」 and carries on in lines that
 * start with four spaces, so a line that starts with a number and a dot is always a section.
 */

export interface AnswerSection {
  /** The scenario's title, as the page shows it. */
  readonly title: string
  /** `right`, `wrong` or `doubt`; anything else, the empty string included, is no answer. */
  readonly choice: string
  /** What the owner wrote in the box; may be empty. */
  readonly note: string
}

/** The answers as the text that is copied (see the file's head for its shape). */
export function formatAnswers(
  generatedAt: string,
  commit: string,
  sections: readonly AnswerSection[],
): string {
  const choices = ['right', 'wrong', 'doubt']
  const words = ['对', '不对', '有疑问']
  const lines = [
    `error-logs 走查回答（报告生成于 ${generatedAt}${commit === '' ? '' : `，提交 ${commit}`}）`,
  ]
  sections.forEach((one, index) => {
    const at = choices.indexOf(one.choice)
    const note = String(one.note)
      .split(/\r?\n/u)
      .map((line) => line.trim())
      .filter((line) => line !== '')
    lines.push(
      `${index + 1}. ${String(one.title)}：${at === -1 ? '（没答）' : String(words[at])}${
        note.length === 0 ? '' : ` —— ${note.join('\n    ')}`
      }`,
    )
  })
  return lines.join('\n')
}

/**
 * How far the owner is: `line` says how many sections are answered and how many are not, `missing`
 * names the ones that are not (empty when every section is answered). A section counts as answered
 * when one of the three options is picked; a note without a choice does not.
 */
export function summarizeAnswers(sections: readonly AnswerSection[]): {
  line: string
  missing: string
} {
  const left = sections
    .filter((one) => !['right', 'wrong', 'doubt'].includes(one.choice))
    .map((one) => String(one.title))
  return {
    line:
      left.length === 0
        ? `${sections.length} 节都答了`
        : `已答 ${sections.length - left.length} 节，还有 ${left.length} 节没答`,
    missing: left.length === 0 ? '' : `没答的：${left.join('；')}`,
  }
}
