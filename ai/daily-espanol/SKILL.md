---
name: daily-espanol
description: 為 LetsEspanol 網站批改作業並產生當天的西班牙文作業，寫進 Dropbox。當使用者說「出今天的作業」「出西班牙文作業」「批改西班牙文」「重做程度測驗的批改」「西文週報」時使用。只負責產生與批改作業檔；一般的西班牙文問題或翻譯不要用這個 Skill。
---

# LetsEspanol 每日出題

規則只寫在使用者 Dropbox 的 `出題規則.md`，這裡只說明怎麼找到它。

## 步驟

1. 找到根目錄。先讀 `letsespanol.json`，裡面的 `folder` 是使用者選的子資料夾，接在 App 資料夾後面就是根目錄。
   - App 資料夾名稱預設是 `LetsEspanol`。使用者自己架設時可能取了別的名稱，找不到就問使用者。
   - 有 Dropbox 連接器：`/應用程式/LetsEspanol/letsespanol.json`，找不到改試 `/Apps/LetsEspanol/letsespanol.json`。
   - 沒有連接器但能讀本機檔案：在本機 Dropbox 資料夾裡找同樣的路徑。
2. 完整讀過根目錄的 `出題規則.md`，照著執行。
3. 使用者只要求其中一部分（例如只批改、只寫週報）時，只做那一部分，規則的其他限制仍然適用。

找不到 `letsespanol.json` 或 `出題規則.md` 時，請使用者打開 LetsEspanol 網站，在「設定每日出題」按一次「放進 Dropbox」。不要自己編規則。

## 手動執行時的差別

- 使用者在線上，可以回答問題，但能從檔案查到的事不要問。
- 今天的作業已經存在時，告訴使用者，不要覆蓋。使用者想重出，請他先在 Dropbox 刪除或改名那個檔案；已經作答的內容會跟著消失，要提醒。
