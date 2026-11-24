---
Status: proposed
---

# fork 繁中改走上游 gt-react 的 zh-TW catalog，overlay 只補上游未包的字串

取代 ADR-0001。上游在 2026-11 把整個 app 改用 gt-react／gt-i18n 翻譯，被 gt 包起來的字串 overlay 都碰不到，只靠 overlay 會讓大部分介面退回英文。因此我們決定在 web、mobile、desktop 新增 `zh-TW` gt 語系，提供與 `en.json` key 一致的 catalog；overlay 保留，只翻上游還沒包進 gt 的字串。

代價是每次同步上游都要補新增的 catalog key（上游 `scripts/i18n-check.ts` 會指出），且 overlay 與 gt catalog 要維持同一份用語。沒有改用上游簡中轉換：簡中的用語與 fork 既有譯法衝突，轉換後仍要逐則修改。

來源：Spectra change `sync-upstream-gt-zh-tw`（設計細節見其 design.md）。
