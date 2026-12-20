# 多人效能 benchmark（#311）

現有 `perf:check` 繼續檢查素材與編譯容量；`perf:benchmark` 量測實際瀏覽器及 HTTP server。開發工具不改產品行為，不升產品版號。

## 固定情境

`lobby-ten-effects-v4`：10 個獨立登入 session／BrowserContext，1920×1080、動態開啟。先同時冷載大廳、同一 context 重載，再量 10 秒閒置及兩波 10 人同時 Q／E 特效與移動（波距 2500ms，最後再觀察 1500ms）。使用實際瀏覽器 fetch、正式 REST 與 renderer；不是 UI 鍵盤輸入時間測試。所有頁面必須維持可見且觀察到十位 benchmark 玩家，十位都要成功發動至少一次特效，事件投遞率至少 95%，每頁須在可見的攻擊 canvas 發生至少一筆實際繪製呼叫。

每頁最多三個同時特效是既有顯示契約。事件投遞將 HTTP 與 SSE 的完整／增量狀態按事件 ID 去重，保留首筆到達時間；visual 改為每個 client 第一筆可見攻擊 Canvas 繪製，從第一個成功出招起算，預期 10 筆。支援舊個別 canvas 與 #322 共用 canvas，排除空畫布、清除呼叫與隱藏頁面；首筆繪製後立即恢復原生方法。共用畫布無法直接歸因每個事件，因此不把此數值當作逐事件的渲染延遲。v2、v3 與 v4 報告不相互比較。409 `SCENE_RESPAWNING`／`NO_ATTACK_TARGET` 保留為玩法拒絕，HTTP 總拒絕率仍包含它們；另外列出非預期錯誤，不能把 429、500 或網路失敗當成正常玩法。特效後截圖在量測窗口外拍攝。

## 執行

使用 Node ≥22.13 與鎖定的套件：

```sh
npm ci
npm --prefix frontend ci
npm run frontend:build
npx --no-install playwright install chromium
npm run perf:benchmark -- --out work/benchmark/run1.json
npm run perf:benchmark -- --baseline work/benchmark/run1.json --out work/benchmark/run2.json
```

Windows 預設使用已安裝 Chrome；Linux 使用 Playwright Chromium。可用 `BGA_CHROMIUM_PATH` 指定執行檔。預設只啟動全新暫存 DB 的 loopback fixture，不讀 `.env`、不接正式帳號或外部同步；結束時清除自己建立的資料。首次的瀏覽器安裝只需執行一次。

已啟動的持久化測試站可搭配 `existing-test.cjs`，需要明確提供 QA 程序 PID、原始碼位置、測試 DB 及 loopback URL。工具檢查 PID 確實是 `persist-qa-server.cjs`、來源及資料目錄相符，拒絕正式 `server.js` 程序。它建立十個隨機、無可登入密碼的合成帳號，只在私有 stdin/stdout pipe 傳送暫時 session；結束撤銷 session 並刪除本次帳號。不要直接把 sidecar stdout 存入報告或 Git。

```sh
node tools/benchmark/run.cjs \
  --ssh TEST_HOST --root /path/to/test/source \
  --fixture /path/to/benchmark/tools/benchmark/existing-test.cjs \
  --test-pid TEST_PID --test-db /path/to/test/data/db.sqlite \
  --test-base http://127.0.0.1:3150 \
  --out work/benchmark/test-site.json
```

SSH 模式只將 loopback 服務轉送到本機；不重啟既有站台。測試帳號會在大廳短暫可見，未開遊戲房間；離線存在狀態由原本時限清除。冷載前先等待上一輪的存在狀態過期；其他使用者持續在線時拒絕開始。量測途中若出現其他玩家，也判定情境無效。背景工作仍可能影響 CPU／GPU 指標。

## 指標及界線

- API 完整回應時間 p50／p95／p99／max；攻擊開始到每位觀察者收到事件、到建立動畫 canvas 的時間。後兩者使用同一 client 主機的時鐘，不拿 client 與 server 時鐘相減。
- CDP 記錄冷載／重載及各階段下載 encoded bytes、快取／304、請求數；上傳只計 UTF-8 body bytes。下載包含 CDP 回報的 response 資料，並非封包擷取的 TLS／TCP 總量；未結束 stream 另累加實收 encoded chunks。
- client CPU：本次 Chrome process tree 的累積 CPU 時間；100% 代表一個 logical core，另提供除以 logical cores 的整機百分比。記憶體列出 process tree RSS、private bytes 峰值；加總 RSS 可能重複計算共用頁面。這是同一部 client 模擬十人的總成本，不能直接視為單一玩家的需求。
- Windows client GPU：WDDM 依 Chrome PID 過濾各 engine 使用率、dedicated／shared GPU memory。`gpu3DEnginePercent` 為各採樣的 Chrome 3D engine 指標分布；不是整張 GPU 總使用率。NVIDIA 另用 `nvidia-smi` 記錄整張卡的使用率與 VRAM，包含其他應用程式，不能全部歸因於網站。
- server CPU／RSS／private bytes：fixture 直接讀取自己的程序；既有 QA 站由 `/proc/PID` 外部採樣，包含該程序的其他活動。既有站未加 event-loop instrumentation 時該欄為 null。GPU 同時記錄可取得的 device 遙測；VMware `vmwgfx` 若沒有 GPU 使用率／VRAM counter，明確記錄 unavailable、null 及原因，不填 0。
- 資源約每兩秒採樣，保存原始資料與實際時間，峰值是採樣峰值。rAF 間隔及 long task 用來觀察卡頓，不能宣稱是實體 GPU FPS 或實機手機結果。這個情境涵蓋大廳與共用特效，尚未代表每款遊戲的對局／觀戰／教學負載，也不測 WAN 延遲或數百人容量。

## 版本比較與自動化

報告寫入 ignored 的 `work/`；包含 commit、產品版號、Node／Chrome／CPU／GPU、情境參數及有效性。比較會拒絕無效資料、不同情境、瀏覽器／硬體環境不一致。`--max-regression 30 --baseline FILE` 可明確啟用 30% 的相對退步門檻；預設只報差異，沒有經過確認的絕對效能 SLA。

`npm run perf:history -- --refs BEFORE,AFTER --runs 3` 會從指定 commit 建立 Git archive，各自安裝鎖定套件及建置，使用同一份 harness，依 AB／BA／AB 順序執行並保留每輪 JSON 和 `summary.json`。只刪除本次 mkdtemp 目錄；不切換目前 checkout 或正式服務。舊版需要支援相同大廳協定，不支援時標為失敗，不假造比較。

`Performance benchmark` workflow 可手動指定 before／after，並在 main 的 major／minor 版號變動時自動跑三組比較、保存 JSON artifact。它不取代原有素材預算及正確性 CI；新增 workflow 檔不代表已在 GitHub 執行或通過。

## 已完成的跨版本實測

2026-10-27 已透過同一Windows Chrome client與SSH，在VM隔離測試站依序切換3.6.0、3.7.0、3.8.0、3.9.0、3.11.1，各三輪正／反／正序。十五輪來源及情境有效、投遞100%、非預期HTTP錯誤0；完整數值與同步輪詢波動限制見[近期版本比較](specs/PERFORMANCE-BENCHMARK-HISTORY-311.md)。此為實際跨版本測試站批次證據；單機`perf:history`命令及GitHub workflow尚未實際執行。

[共用 Google 試算表與八張圖表](https://docs.google.com/spreadsheets/d/1r5XVEMSVoY-4glURUqH9qAYbae7xhfx6SjKtMiSvzQI/edit)（知道連結即可檢視），保留十五輪量測、公式與不可取得的 server GPU／VRAM 說明。

## #489 量測修正及複驗（2026-12-20）

GitHub 3.63.0、3.64.0 的失敗報告仍有 20/20 筆攻擊成功，事件投遞率為 96.5% 與 100%，但舊 selector 的 visual 為零。改用 v3 Canvas 實際繪製偵測。Windows/Chromium 151.0.7922.34 同一台 client 與隔離 loopback fixture，固定 Git archive 各一輪：

| 版本 | 攻擊成功 | 投遞 | 首筆繪製客戶端 | HTTP 錯誤 | API P95 |
| --- | --- | --- | --- | --- | --- |
| 3.62.1 | 20/20 | 200/200 | 10/10 | 0 | 105.1 ms |
| 3.63.0 | 20/20 | 200/200 | 10/10 | 0 | 97.3 ms |
| 3.64.0 | 20/20 | 200/200 | 10/10 | 0 | 112.8 ms |

三份報告有效且成功產生 summary.json。單輪時間只能提供觀察值，尚未執行 GitHub 修正分支的三輪交替比較；未更動正式站。首次 Edge 複驗已有 10/10 首筆繪製，但多次 `/favicon.ico` 404，該輪維持無效判定；改用 CI 同版本的 Chromium headless shell 後未出現。原始資料保存在本機 ignored work/benchmark/489-chromium。

## #491 即時投遞複驗（2026-12-20）

#490 合併後 GitHub benchmark run 50635006530 的首組有效繪製回到 10/10，但事件投遞為 171/200（85.5%）。原因為原 HTTP fetch observer 未追蹤 `/api/lobby/events` 的 SSE state/state-delta。v4 probe 保留 HTTP 與 SSE 首次到達時間，以各 EventSource 的獨立基準 tag 及 ID order 追蹤增量；基準不匹配或未知 row ID 時放棄該增量，等待有效完整狀態。既有 95% 投遞門檻維持。

Windows Chromium 151.0.7922.34 隔離 fixture 同一 harness、固定 3.63.0（bc49f0c4）及 3.64.0（02989ab5）各三輪交替比較，六份報告全部 valid=true。各輪 20/20 攻擊、200/200 投遞、10/10 首筆繪製、0 非預期 HTTP 錯誤，成功產生 summary.json。API P95 三輪中位數 152.9 ms／172.4 ms，事件投遞 P95 中位數 207 ms／236 ms；屬該次本機量測，GitHub 修正分支三輪待驗。
