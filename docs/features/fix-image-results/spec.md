# 连接器返回图片后会话不能继续

Status: draft
Tier: heavy — 新增发给模型的固定文字（提示层），并改两条线路的编码结果。按「本项目补充」第 2 条升档
Changes: 02 §提示层：范围、位置、版本与组装（增补）；02 §压缩时机与估算（增补）
Related: [03-mcp-host](../../architecture/03-mcp-host/spec.md)（连接器结果）；[custom-vendors](../custom-vendors/spec.md)（自定义行不支持图片）

## 给你看的一页

做什么：连接器返回图片后，会话能照常继续。能看图的模型收到图，其余情况收到一句说明。图片占用的用量按张估，不再按文本长度估。

你会看到：
- 用 GLM-5.3-Flash 或 FlashX 时，连接器截了图，模型能看图接着做，之后的消息照常发送。
- 用 GLM-5.3、GLM-4.6、Ollama 或自定义厂商时，模型会知道有一张图没发给它，对话继续。
- 图片太大、格式不收或读不出时，同样换成说明。Anthropic 模型也按这条处理。
- 升级前已经卡住的会话，升级后可以直接继续。
- 一张 500 KB 的截图不会再让会话提前压缩。

不做：不缩放、不转换图片。不让自定义厂商支持图片。不改界面。不加用户上传图片。

代价和已知限制：
- 改了发给模型的固定文字，合并前要在基线模型上重跑评测，约 5 元，上限 10 元。
- 智谱的接口只允许图片放在用户消息里。图片前会写明「这是工具返回的，不是用户说的」，但图里的恶意文字仍可能影响模型。工具要不要执行仍由权限判定决定。
- 头部完整、后半截损坏的图片查不出来，厂商仍可能拒绝整个请求。
- Anthropic 一次请求超过 20 张图时，对每张图的边长要求更严。超出时仍会报错，本次不处理。

要你定的：D1 智谱能看图的模型是否真的发图；D2 是否同意评测和一次真实接口验证的花费；D3 Anthropic 的超限图片是否一起修。都有推荐项，见 [decisions.md](./decisions.md)。

怎么算做完：智谱会话收到图片后还能连续对话（验收 1）；不支持图片的模型和旧会话也能继续（验收 2、3）；超限图片不再卡住会话（验收 6）；用量估算不再被图片撑大（验收 8）。

## 现象和根因

- 现象：在智谱或其他 OpenAI 兼容线路上，连接器返回一张图片，这一轮报错。之后每条消息都报同样的错，一个请求也发不出去。换 Anthropic 模型或另开会话才能继续。
- 根因：`packages/kernel/src/provider/wire/openai-chat.ts` 的 `resultParts` 遇到工具结果里的图片就抛错。图片已写进会话记录，每次请求都会重新编码历史，于是每次都抛。`ModelInfo.supportsVision` 声明了模型能不能看图，但没有代码读它。
- 同类：Anthropic 线路原样发送图片。图片超出接口上限，或该行不支持图片时，接口拒绝整个请求，结果相同。这一条依据厂商文档推出，没有实测（E3）。
- 估算：`packages/kernel/src/loop/compaction.ts` 的 `roughTokens` 把图片的 base64 当文本算，500 KB 的图估成约 17.9 万，超过 15 万的压缩阈值。

## 外部依据

厂商对图片的位置、格式、大小、张数和计费的规定，见 [evidence.md](./evidence.md) 的 E1–E4。

## 接口

只列新增。都在 kernel 内部，不改 IPC、Tape 和 `ModelInfo`。

```ts
// packages/kernel/src/provider/wire/image.ts
export interface ImageLimits {
  readonly mediaTypes: readonly ImageContentBlock['mediaType'][]
  readonly maxBase64Chars: number
  readonly maxEdge: number // 像素，宽和高都不能超过
}
export type ImageRefusal = 'no-vision' | 'unreadable' | 'format' | 'too-large'
/** 按文件头读出真实类型和尺寸。不是四种类型之一、尺寸读不出或 base64 不合法时为 null */
export function readImage(data: string): { mediaType: ImageContentBlock['mediaType']; width: number; height: number } | null
/** 能发时给出要写进请求的真实类型，不能发时给出原因。只看图片和模型，不看它在第几张 */
export function judgeImage(block: ImageContentBlock, model: ModelInfo, limits: ImageLimits):
  | { readonly send: true; readonly mediaType: ImageContentBlock['mediaType'] }
  | { readonly send: false; readonly reason: ImageRefusal; readonly note: string }

// packages/kernel/src/prompts/index.ts，MODEL_NOTES 新增一个键
image: {
  moved: string // {count}：写在工具消息里，说明图片在下一条消息
  label: string // {count} {id}：写在图片前，说明来自哪次工具调用
  notSent: Readonly<Record<ImageRefusal | 'too-many', string>> // format 槽位 {format}；too-large 槽位 {width} {height} {chars}
}

// packages/kernel/src/loop/compaction.ts
export const IMAGE_TOKENS = 4_784 // 暂定。Anthropic 高分辨率档的单张上限，智谱没有公布算法
```

两条线路的上限：

| 线路 | 类型 | base64 长度 | 边长 | 张数 |
|---|---|---|---|---|
| `openai-chat` | png、jpeg | 5 000 000 | 6000 | 50 |
| `anthropic-messages` | png、jpeg、gif、webp | 10 000 000 | 8000 | 不限 |

`openai-chat` 按智谱的规定取值，因为这条线路上只有智谱的两行支持图片。

## 规则

1. **先判断**。`supportsVision` 为假，原因是 `no-vision`。文件头读不出是 `unreadable`。真实类型不在表里是 `format`。base64 长度或边长超过上限是 `too-large`。按这个顺序取第一个。能发时一律按真实类型写，不用连接器声明的类型。
2. **不能发**。图片在工具结果里的位置换成对应的说明，其余内容和顺序不变。
3. **`openai-chat` 的工具消息**。`content` 一律是一个字符串：各段文字和说明按原顺序用换行连接，跳过空文字，全空时为空串。有图能发时，末尾加 `moved`。
4. **`openai-chat` 的图片**。同一条内部消息里的全部工具消息之后，紧跟一条用户消息。按工具结果的顺序，每个有图的结果先写一段 `label`，再写它的图片。该内部消息自己的文字接在最后，同在这条用户消息里。
5. **`openai-chat` 的张数**。要发的图片超过 50 张时，从最早的开始换成 `too-many`，每次多换 25 张：第 51 张出现时换掉最早 25 张，第 76 张出现时换掉最早 50 张。两次之间，已发过的内容不变。
6. **`anthropic-messages`**。能发的图片留在 `tool_result` 里，位置不变。
7. **估算**。图片按张算：`supportsVision` 为真时每张 `IMAGE_TOKENS`，为假时每张按 0 算。其余内容照旧按字符粗估，图片数据不计入字符数。
8. **版本**。`PROMPT_LAYER_VERSION` 加一。`OPENAI_CHAT_ENCODER` 和 `ANTHROPIC_MESSAGES_ENCODER` 的版本各加一。以后改 `image` 下任何一句，这三个都要加一。

## 对 02 的增补

1. **提示层：范围、位置、版本与组装**。`MODEL_NOTES.image` 属第 ③ 类。「一律存写好之后的全文」对它不适用：同一张图发不发取决于这次请求的模型，会话中途可以换模型，所以在编码时填写，不进 Tape。编码器版本随文字一起加，旧记录的复核仍只覆盖同一版本的编码器。
2. **压缩时机与估算**。「追加内容按字符粗估」增加图片按张计的规则，见上面第 7 条。

实现位置：packages/kernel/src/provider/wire/openai-chat.ts → encodeMessages
实现位置：packages/kernel/src/provider/wire/anthropic-messages.ts → resultBlocks
实现位置：packages/kernel/src/loop/compaction.ts → estimateInput

## 一直要成立的规矩

- 工具结果里的任何图片都不能让 `encode()` 抛错。
- `supportsVision` 为假的行，请求里没有图片。
- `anthropic-messages` 上，一张图发不发只取决于图片本身和模型，与前后有多少张图无关。历史里已发出的内容不因新图片而改变。
- 图片只以内联 base64 进请求（02 不变量 10）。
- 图片数据不进日志和错误信息。
- 没有图片、每个工具结果至多一段文字的会话，两条线路的请求字节与改动前相同。

## 防谁和怎么定级

- 保护什么：会话在任何连接器结果之后都能继续；工具带来的内容不能冒充用户。
- 边界：连接器返回的数据不可信（总览「信任边界」），包括声明的类型、图片头和图里的文字。
- 防谁：返回畸形、超大图片，或在图里写指令的连接器。
- 不防什么：图里的文字影响模型的回答。能不能执行工具由权限判定决定，本次不改。头部完整而后半截损坏的图片也不防。
- 资源预算：判断一张图只读文件头，并线性检查一遍 base64 字符。不解码整张图。
- 定级：连接器返回一张图仍能让会话无法继续，或图片发给了不支持图片的模型，属 blocker。图片能发却没发、说明与原因不符，属 major。措辞属建议。

## 验收标准

1. 用 `glm-5.3-flash`，连接器返回一张 PNG。下一次请求里，工具消息的 `content` 是字符串，末尾是 `moved`；紧跟的用户消息是一段含该调用 id 的 `label` 和一张 `data:image/png;base64,` 图片。这一轮正常结束，再发两条消息，各发出一次请求。
2. `glm-5.3`、`glm-4.6`、Ollama 行，以及两种线路的自定义厂商行，收到同一张图后请求里没有图片，原位置是 `no-vision` 的说明，会话能继续。
3. 会话记录里已有图片、且上一轮因此报错的旧会话，直接发消息能成功。
4. 会话里有图时，在 GLM-5.3-Flash、GLM-5.3 和 Anthropic 模型之间来回切换，每次都能发出，图片按当次模型发送或换成说明。
5. 一轮里两个工具调用都返回图片，且用户中途插了一句话。用户消息里的顺序是：第一个调用的 `label` 和图片，第二个调用的 `label` 和图片，最后是用户的话。
6. 下列图片在两条线路上都换成对应说明，会话能继续：空数据、不是图片的数据、只有半个文件头、base64 不合法、边长或长度超过上限 1。恰好等于上限的能发。GIF 和 WebP 在 `openai-chat` 上是 `format`，在 `anthropic-messages` 上能发。
7. 连接器声明 `image/png`、数据是 JPEG 时，请求里写 `image/jpeg`。
8. 上一次请求之后追加了一张 500 KB 的 PNG：支持图片的模型估算只增加 `IMAGE_TOKENS` 和文字部分，不触发压缩；不支持图片的模型只增加文字部分。还没有主请求用量时，对整个请求的粗估同样如此。
9. `openai-chat` 上依次出现 50、51、75、76 张可发的图片，请求里分别有 50、26、50、26 张，换掉的都是最早的。第 51 到 75 张之间，已发过的内容逐字节不变。
10. 工具结果有多段文字时，`openai-chat` 的工具消息是一个用换行连接的字符串。
11. 没有图片、每个工具结果至多一段文字的会话，两条线路的请求体与改动前的样例逐字节相同。
12. 提示层版本为 14，`pnpm evals:gate` 通过。
13. （live）用真实的 `glm-5.3-flash`，连接器先后返回纯红、纯蓝两张图，模型分别说出颜色，之后再发一条消息成功。

## 开放问题

- 智谱的图片怎么计用量没有公开说明。验收 13 会读到真实用量，若明显高于 `IMAGE_TOKENS`，由 owner 定是否调整。

## 修订记录
