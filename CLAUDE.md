# herdr-glass-cmd

Herdr 的指揮中心版面：HUD 框角、Claude 用量環形錶、agent 名冊、git、小夥伴與每日任務成就，可以分享給別人用。說明見 `README.md`，完整規格見 `RECIPE.md`。

- 實際在跑的檔案在 Herdr home（`~/.config/herdr-app`）：先在那裡改（存檔會自動重新載入），用 `herdr-app check mods/glass-cmd` 檢查、`herdr-app shot` 截圖確認，再跑 `node scripts/sync.js` 複製進這個 repo。不要只改 repo 裡的副本。
- 介面文字一律英文（要給別人用）；文件和回報用繁體中文。
- 不能放進 repo 的：個人路徑、專案名稱、帳號、email。sync 之後搜尋一次 `C:/Users`、`D:/` 和中文字。
- 淺色版 `layouts/glass-cmd-light.json` 由 `node scripts/make-light.js` 從深色版產生：改了深色版版面就跑一次再 sync，不要直接改淺色檔。面板顏色走 `kit.js` 的 `C`／`ink()`／`live()`，新加的顏色兩種都要看過。
- 費用帳本的 API 價格在 `mods/glass-cmd/prices.json`：有新模型或改價時照 https://platform.claude.com/docs/en/about-claude/pricing.md 更新，連 `as_of` 一起改。已經算進帳本的日子不會重算。`ledger.js` 讀的是完整對話，只能取數字欄位，不能存或顯示任何文字。
- `RECIPE.md` 要和實際檔案一致：改了外觀或行為就一起改。
- 寫 Herdr mod 的規則在 Herdr home 的 `AGENTS.md`。這裡踩過的坑寫在 `RECIPE.md` 的「Watch out」。
- 驗收時另外量 CPU：Herdr 的程序 `herdr-app`，各量 60 秒比較。
- git 遠端是公開的 GitHub repo `natkyn/herdr-glass-cmd`（分支 `main`，topic `herdr-layout`，會被 herdr.dev/layouts 收錄）。推送就等於公開發布：推之前照 `CLAUDE.md` 的規則確認沒有個人資料，並問使用者。
