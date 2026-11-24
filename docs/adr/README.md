# 架構決策紀錄

| 編號                                                 | 標題                                                                    | 狀態                   | 來源                            |
| ---------------------------------------------------- | ----------------------------------------------------------------------- | ---------------------- | ------------------------------- |
| [ADR-0001](0001-compile-time-translation-overlay.md) | fork 的介面翻譯採編譯期 overlay，不逐檔包 gt-react                      | superseded by ADR-0003 | change `add-zh-tw-i18n-overlay` |
| [ADR-0002](0002-portable-build-flag.md)              | Windows 免安裝版以打包旗標觸發，在 DesktopEnvironment 改寫路徑          | proposed               | 免安裝版規劃訪談                |
| [ADR-0003](0003-ride-upstream-gt-catalogs.md)        | fork 繁中改走上游 gt-react 的 zh-TW catalog，overlay 只補上游未包的字串 | proposed               | change `sync-upstream-gt-zh-tw` |
