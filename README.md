# DeepSeek 峰谷价 · dsh-peak-price

[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

在 DSH（DeepSeek Harness）会话标题栏**右上角**显示一个小徽标：告诉你 DeepSeek API 现在按**高峰价**还是**低谷价**（空闲时段 5 折）计费，并倒计时到下次切换。点击徽标可展开明细：下次 / 再下一次切换的具体时刻、判定规则与数据来源。

> 纯本地时间判断，**不发网络请求**、不读会话内容、无遥测、无配置项。

| 状态 | 显示 |
| --- | --- |
| 低谷（空闲） | 🟢 `低谷价` · `1天9小时后转高峰` |
| 高峰 | 🟠 `高峰价` · `2小时10分后转低谷` |

标题栏变窄时自动只保留状态标签；每秒刷新，跨过切换时刻会立刻变色并改口。

## 安装

前提：已安装 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)，DSH 版本 ≥ `0.2.2-rc.5`（本插件在该版本上验证）。

### 方式一：插件索引（Discover，推荐）

1. 设置 → 插件 → 实验性插件 → 打开 **「自定义插件索引」/「Custom plugin indexes」**
2. 切到 **Discover** → **Add index source**，填入：

   ```text
   https://raw.githubusercontent.com/LanBR-DG/dsh-peak-price/main/market/index.json
   ```

3. 在列表里找到 **「DeepSeek 峰谷价」** → 安装 → 重启 DSH。

### 方式二：命令行（从 GitHub 直接安装）

```sh
# desktop profile 换成你自己的 profile 名（默认 web / desktop）
dsh plugin --profile desktop add github:LanBR-DG/dsh-peak-price
```

安装后重启 DSH（Web 版需重启 `dsh web` 进程，不是刷新页面）。之后在插件页能看到 `DeepSeek 峰谷价`，会话标题栏右上角出现徽标。

### 方式三：本地目录

```sh
git clone https://github.com/LanBR-DG/dsh-peak-price
```

插件页 → **Add plugin** → 选择该目录即可（本地目录以链接方式安装，改代码后刷新页面生效）。

### 更新 / 卸载

```sh
dsh plugin --profile desktop update @lanbr-dg/dsh-peak-price
dsh plugin --profile desktop remove @lanbr-dg/dsh-peak-price
```

也可以在「设置 → 插件」里停用或卸载。

## 判定口径

以 [DeepSeek 官方价格页](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/) 脚注为准：

> 空闲时段价格为高峰时段价格的一半。北京时间周一至周五（不含中国法定节假日）9:00 - 12:00、14:00 - 18:00 为高峰时段；其余时段，包括周末及中国法定节假日全天均为空闲时段。

- 时区固定为 `Asia/Shanghai`（UTC+8），与浏览器/系统时区无关。
- 中国法定节假日按国务院公布的放假日期判断，内置 **2026、2027** 两年数据（共 63 天）。
- 2028 年起没有节假日数据时退化为「周末 + 时段」规则：工作日按 `09:00–12:00` / `14:00–18:00` 判高峰，不再识别法定节假日（届时欢迎 PR 补数据）。
- 调休上班的周末按规则仍算「周末」，即低谷。

## 实现说明

- 挂载点：Client 槽位 `conversation.session.header.utilities`（会话标题栏右侧工具区，加法槽，不替换任何官方控件）。
- 状态判断：`classify(ms)` 纯函数；切换时刻由北京时间每天 `00:00 / 09:00 / 12:00 / 14:00 / 18:00` 这组边界推出，不依赖轮询猜测。
- 样式全部使用 DSH 主题 token（`--dsw-alias-*` / `--dsw-specific-menu` 等），跟随深浅色主题。
- 可访问性：按钮带 `aria-expanded` / `aria-haspopup`，弹层 `role="dialog"` 且可聚焦，`Esc`/点击外部关闭并把焦点还给按钮。
- 文案走 Client locale 服务，内置中文、英文。

## 已知限制

- 只出现在**会话标题栏**：没有打开会话时看不到（DSH 的该槽位是会话级）。
- 节假日数据有明确覆盖范围（2026–2027），之后按工作日规则，可能把法定假日算成高峰。
- 插件只做「时段判断」，不显示具体单价表；价格以官方页面为准。

## 开发与测试

```sh
node test/rules.test.mjs        # 42 项时间规则检查（边界/周末/节假日/跨年/UTC 等价/2028 回退）
node test/render.test.mjs       # 假 React 渲染冒烟：徽标、弹层、开关、定位、Esc、定时器清理
node scripts/make-index.mjs     # 重新生成 market/index.json（指向当前 commit）
```

测试用 `node --test` 之外的纯 `node:assert`，无需安装任何依赖。

## 参与贡献

- 2028 年及以后的国务院放假安排公布后，更新 `client.js` 里的 `HOLIDAY_RANGES`（每行 `[开始日, 结束日, 中文名, 英文名]`），跑一遍测试即可。
- 发现规则或显示问题，欢迎提 issue / PR。

## English

A DSH (DeepSeek Harness) client plugin that shows whether the DeepSeek API is currently billed at **peak** or **off-peak** (half price) rates, plus a countdown to the next switch, in the top-right corner of the Session header. Click the badge for exact switch times, the pricing rule, and the data source.

- Pure local time calculation — no network requests, no session access, no telemetry, no settings.
- Asia/Shanghai (UTC+8) fixed; official rule: peak = Mon–Fri 09:00–12:00, 14:00–18:00 Beijing time, excluding Chinese statutory holidays; everything else is off-peak.
- Statutory holiday data ships for 2026–2027; later dates fall back to the weekday rule.
- Requires DSH ≥ 0.2.2-rc.5 (verified on 0.2.2-rc.5).

Install from the plugin index (`market/index.json` above), with `dsh plugin --profile desktop add github:LanBR-DG/dsh-peak-price`, or from a local checkout.

## 免责声明

非官方插件，与 DeepSeek 官方无关。计价规则与节假日数据可能随官方调整而变化，实际费用请以 DeepSeek 官方价格页与账单为准。

## 许可证

[MIT](LICENSE) © 2026 LanBR-DG
