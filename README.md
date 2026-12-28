# LetsEspañol

每天 15 分鐘上下的西班牙文練習，題目依照你的程度產生，用的是西班牙本土說法。

- **AI 每天出題**：先做一次程度測驗，之後依照答對率調整難度
- **間隔複習**：答錯的隔天再考，答對的慢慢拉長間隔
- **閱讀測驗**：每天一篇符合你程度的短文，答 3 題，答完可以看翻譯
- **跟讀（shadowing）**：跟著當天的例句一起念，先慢速、再正常速度
- **開口練習**：每份作業附一段提示詞，貼到你的 AI 用語音對話
- **可以裝到主畫面**：手機和電腦都能像 App 一樣打開（[安裝方式](docs/安裝教學.md#裝到主畫面選用)），使用時需要網路
- **資料都是你的**：作業、單字卡和紀錄是 Markdown 檔，存在你自己的 Dropbox，也能用 Obsidian 打開。瀏覽器會暫存讀過的檔案來加快速度，登出時清掉

網站是純 HTML 和 JavaScript，沒有伺服器，也不用安裝套件。介面和解說是繁體中文。

品牌名稱是 LetsEspañol。網址、Dropbox 資料夾和 GitHub 專案為了相容，使用沒有 ñ 的 `LetsEspanol`。

## 開始使用

開始前先準備好：

- Dropbox 帳號
- 已連接 Dropbox 的 Claude，或其他能讀寫 Dropbox 的 AI。這和登入網站是兩件事，要在 Claude 裡另外連接，並使用同一個 Dropbox 帳號（[連接步驟](docs/安裝教學.md#讓-claude-連接-dropbox)）
- 想每天自動出題，需要 Claude 付費方案，並[建立一次排程](docs/安裝教學.md#四建立每天的排程)，網站會提醒你

照著 **[安裝教學](docs/安裝教學.md)** 架設自己的一份，包括建立每天的排程和安裝 Skill。

只想先看看：下載專案後用瀏覽器打開 `index.html`，按「先用範例試用」。

## 開發

- 在電腦上執行：Windows 雙擊 `start.cmd`；其他系統執行 `python3 -m http.server 8765 --bind 127.0.0.1`，再打開 http://localhost:8765/
- 測試：`node --test`

| 位置 | 內容 |
|---|---|
| `ai/rules.md` | 出題和批改規則，唯一的一份 |
| `ai/schedule-prompt.txt` | 排程提示詞的範本，網站會填入 App 名稱和時區 |
| `ai/daily-espanol/` | 手動出題用的 Skill |
| `docs/作業格式.md` | 作業檔的格式 |
| `docs/規格.md` | 設計決定與進度 |
| `tools/check-homework.js` | 檢查作業格式 |

## 授權

[MIT](LICENSE)。可以自由使用、修改和散布，請保留版權聲明。
