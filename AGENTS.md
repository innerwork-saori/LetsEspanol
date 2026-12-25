# AGENTS.md

This file provides guidance to AI coding agents when working with code in this repository.

介面、文件和 commit 訊息都用繁體中文；西班牙文以西班牙本土用法為準（vosotros、móvil、coche）。

## 指令

沒有建置步驟，也沒有 npm 套件。需要 Node 22 以上（測試）和 Python（本機伺服器）。

```bash
node --test                                                        # 全部測試（Windows 不要寫成 node --test tests/）
node --test --test-name-pattern="重音規則" tests/core.test.js      # 單一測試
node tools/check-homework.js 作業.md                               # 檢查作業檔格式
python -m http.server 8765 --bind 127.0.0.1                        # 本機網站（Windows 可雙擊 start.cmd）
```

Dropbox 登入只接受登記過的網址，本機必須是 `http://localhost:8765/`。

推送到 `main` 就會由 GitHub Pages 直接上線。`CNAME` 是自訂網域，不要刪。瀏覽器快取約 10 分鐘，網站會在「今天」頁檢查新版並自動重新載入（`updateSite()`）。

## 架構

網站沒有後端，也不呼叫 AI。使用者的 Dropbox 是唯一的資料庫，網站和 AI 透過裡面的 Markdown 檔合作：

- **AI（雲端排程，或使用者貼上提示詞）**讀 Dropbox 的 `出題規則.md`，批改並出作業。它**只建立新檔**：`作業/`、`批改/`、`週報/`、`程度測驗結果.md`。
- **網站**顯示作業、當場對答案，並**負責所有既有檔案的更新**：作答寫回作業檔、`單字/` 和 `動詞/` 的卡片、`複習清單.md`。

這條分工線避免兩邊互相覆蓋，改功能時要守住。

### 出題規則

`ai/rules.md` 是規則的唯一來源，網站把它放進 Dropbox 成為 `出題規則.md`。`ai/schedule-prompt.txt`、`ai/run-now-prompt.txt`、`ai/extra-prompt.txt` 和 `ai/daily-espanol/SKILL.md` 只負責找到規則並照做，不要把規則複製過去。

網站會自動更新使用者 Dropbox 裡沒改過的舊規則，靠的是比對雜湊值。**改 `ai/rules.md` 之前，先把目前內容的 SHA-256（換行為 LF）加進 `js/app.js` 的 `OLD_RULES`**，否則已安裝的人會停在舊版。

`ai/*` 裡的 `{{APP}}`、`{{時區}}`、`{{今天}}` 由網站填入。

### 作業格式是共用的介面

格式同時由 `js/markdown.js`（解析）、`ai/rules.md`（AI 照著寫）、`docs/作業格式.md`、`tools/check-homework.js` 和 `js/sample-data.js` 定義，改格式要一起改。測試會檢查規則裡的範例、`ai/placement-test.md` 和範例作業都符合格式。

`markdown.js` 寫回檔案時只改目標欄位的那一行，其他內容原封不動，因為使用者也可能用 Obsidian 編輯。

### 程式

- `js/*.js` 是一般 script，不是 ES module，依 `index.html` 的順序載入並掛在 `window`。`markdown`、`grading`、`review`、`dropbox`、`sample-data` 也能用 `require` 載入，純邏輯放這裡才測得到。
- `js/app.js` 是全部的畫面和流程。它透過 `files` 存取檔案，實際上是 `dropbox.js`（正式）或 `storage.js` 的 `LocalFiles`（試用），兩者的 `list`、`read`、`write`、`readAll` 要保持一致。
- `load(menu, build, after)` 處理讀取中、錯誤和重試。需要在讀完後做的事放在 `after`，重試成功時才會執行。
- 作答先更新畫面並在 localStorage 留草稿，再於背景寫入（`commit` → `pump` → `writeMerged`）。寫入帶 Dropbox 的 `rev`；遇到衝突就讀回遠端版本，用 `mergeAnswers` 合併後重寫。

### 流程

- 第一份作業是網站提供的程度測驗（`種類: 程度測驗`）。做完當天，AI 另外建立 `日期-2.md` 作為第一份正式作業。使用者也可以按「再來一份」加做，所以同一天最多有 3 份（到 `日期-3.md`，上限是 `review.js` 的 `MAX_PER_DAY`，規則裡也寫了），`newestToday()` 取最新的那份。排程不能觸發加做。
- 比較日期檔名時先去掉 `.md`，否則 `日期-2.md` 會排在 `日期.md` 前面。
- 每個畫面都要讓使用者知道下一步，或正在等什麼、等多久。

## 容易踩到的規則

- 填空漏重音算對並提醒；動詞變化漏重音算錯；ñ 不能當成 n。
- 複習更新必須可以重複執行：同一天套用兩次不能重複計算（看卡片的 `上次複習`）。
- `index.html` 的 CSP 只允許連到自己和兩個 Dropbox API 網域，也不允許行內 script。新增外部資源要同步修改。
- App key 可以公開，App secret 不使用。登入憑證存在 localStorage，不要載入第三方 script。
- 不做推播通知；漏掉的作業不累積。

產品決定和目前進度在 `docs/規格.md`，做完一個步驟就更新。

每次改規格，都要在同一次工作裡一起更新：

- `README.md`
- `C:\Code\heysaori\letsespanol.html`（介紹頁，在另一個 repo，要分開 commit；這台電腦沒有這個檔案就略過，並在回報時說明）

逐一核對兩份內容和新規格是否一致；確認不用改的，也在回報時說明。
