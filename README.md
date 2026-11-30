# 循中AI強化數學教材產生器

為馬來西亞吉隆坡**循人中學**數學老師設計的 AI 教材產生器（永平高中 × 循人中學 AI 合作計畫）。

老師輸入六項資料：

1. 教學主題
2. 教學目標
3. 本單元節數（**一節 35 分鐘**）
4. 教材來源
5. 教師上傳檔案（PDF、Word、PPT、圖片）
6. 教學相關連結

就會產出四項教材：

| 產出 | 格式 |
|---|---|
| ① 教學活動設計表 | Google 文件（可下載 Word／PDF） |
| ② 教學簡報（含講稿） | Google 簡報（可下載 PowerPoint） |
| ③ 教學網頁 | 學生可直接開啟的網址＋可下載的 HTML 檔 |
| ④ 評量卷＋答案卷 | Google 文件，統考題型，分基礎／進階／挑戰三層 |

另外還有「隨時出題」與「教師培訓」頁面。

## 設計依據

- 董總《初中數學課程標準》（2018）與《高中數學課程標準》（2025）：章節選單、內容標準、學習標準（Ca–Ac）、表現標準、九項核心素養。
- 初中統考試卷格式：試卷一為四選一選擇題，試卷二為附配分的作答題。
- 每節活動時間由程式驗證加總剛好 35 分鐘；不符合時先請 AI 修正，仍不符合就自動微調。

## 架構

```
GitHub Pages（index.html + assets/）  ──POST──>  Google Apps Script（apps_script/Code.gs）  ──>  Gemini API
                                                         │
                                                         └──> 雲端硬碟：Google 文件、簡報、教學網頁
```

- 網站是純靜態網頁，不會休眠。
- Gemini 金鑰與通關密碼只存在 Apps Script 的「指令碼屬性」，不在網頁或 GitHub 上。
- `assets/config.js` 的 `API_URL` 留空時，網站以「示範模式」執行。

## 部署步驟

### 1. 申請 Gemini API 金鑰
用要使用的 Google 帳號登入 <https://aistudio.google.com/apikey>，按「Create API key」。金鑰不要貼到任何對話或檔案裡。

### 2. 建立存放產出的雲端資料夾
在雲端硬碟新增資料夾（例如「循中AI數學教材產出」），網址 `folders/` 後面那一段就是資料夾 ID。

### 3. 建立 Apps Script
1. 打開 <https://script.google.com> → 新專案，命名「循中AI數學產生器後端」。
2. 把 `apps_script/Code.gs` 全部內容貼上，取代預設內容，儲存。
3. 左側齒輪「專案設定」→「指令碼屬性」，新增：

   | 屬性 | 值 |
   |---|---|
   | `GEMINI_API_KEY` | 步驟 1 的金鑰 |
   | `OUTPUT_FOLDER_ID` | 步驟 2 的資料夾 ID |
   | `ACCESS_PASSWORD` | 自訂的通關密碼 |
   | `GEMINI_MODEL`（選填） | 例如 `gemini-2.5-flash`，可用逗號列多個 |

4. 回到編輯器，上方函式選 `testSetup` →「執行」→ 授權。執行記錄全部是 ✔ 就完成了。

### 4. 部署成網頁應用程式
「部署」→「新增部署作業」→ 類型「網頁應用程式」：
- 執行身分：**我**
- 誰可以存取：**任何人**

複製網址（`https://script.google.com/macros/s/…/exec`），貼到 `assets/config.js` 的 `API_URL`，推上 GitHub。

### 5. 之後修改 Apps Script
「部署」→「管理部署作業」→ 鉛筆 →「版本：新版本」→「部署」。網址不變。

## 本機測試

```bash
python3 -m http.server 8765
```

打開 <http://localhost:8765/?mock=1> 可以用示範資料走完整個流程。

後端純函式的測試：

```bash
node tests/test_code.js
```

## 注意

- Gemini 免費版有每分鐘與每日次數上限；一次完整產生約需 5–8 次呼叫。
- AI 產出請老師審閱後使用，特別是數學計算與答案。
- 請勿上傳學生個人資料。
