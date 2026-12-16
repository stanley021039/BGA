# 共用 UI 元件與 token

2026-12-11／#459：時裝沿角色外觀分頁、稀有度排序和原版／異色選擇。暗夜之翼和光矩之翼以肩背為共同錨點，騎乘時跟隨乘客。靜態卡保持固定比例，場景在待機和移動時微幅收展，關閉動態、減少動態和背景頁面保留靜態外觀。機器人設定的兩個主要操作在寬版放到角色與行為下方，窄版則放在招式欄之後。

2026-12-10／#459：獎品卡片、設定、收藏、抽卡結果及兌換共用「原版／異色 · 稀有度 · 額外資訊」。一般卡面與兌換按鈕不顯示碎片價格，確認視窗保留兌換後餘額。寬版攻擊設定將配招放在 R 預覽旁，窄版依序排列。場上資訊由上至下為稱號、名字、血量、能量；卸下稱號時收起該列。聖潔石來源將金額對齊右側，連勝加成單獨換行。

2026-12-01／#452被動美術續修：本體反應使用原貼圖的姿態層，局部蒸汽／機械火花／污染滴落只放在適合的Boss；基多龜以同一張鱗片貼圖局部提亮。不得回加通用圓框、硬亮紋、光圈或平面裝甲圖案。沿BossPuppet既有owner與motion取消，發射位置讀包含姿態層的SVG矩陣；狀態不變不重播，結束／卸載即釋放，動態關閉時保留HUD提示。詳[#452](specs/LOBBY-PICKUPS-BOSS-IDENTITY-452.md)。

2026-12-01／#452補充：scenePortrait也用於SiteHeader帳號按鈕／選單及共用PlayerAvatar，透明內容置中需扣除圖片padding，依實際object-fit尺寸計算。Boss特效的地面材質、爆炸與安全區沿權威幾何裁切；空中的嘴部發射段、飛行物及伸出的武器另層繪製，不能套同一個地面clip，避免招式被截斷。發射點讀實際SVG動作矩陣，曲線尾跡與飛行物共用方程。基多龜HUD顯示三首蓄雷0–3／共鳴；依使用者最終回饋，不在本體額外疊被動圓框、亮紋或光圈。Boss操控解鎖提示不得顯示兌換碼的實際名稱。

2026-12-01／#452：場上普通角色透過 scenePortrait directive，沿收藏庫相同的透明留白中心對齊。帳號圖片的同源縮圖最多讀取128px alpha，128筆快取上限；load、ResizeObserver及朝向變更刷新，卸載清除。左右朝向反向補償，不移動名字牌、權威座標或Boss口部定位。AttackChoices預覽區依內容排列，不強制占滿一個視窗高度；選單清單保留上限捲動。SceneBotPanel隨機按鈕同時更新角色、Q/E/R及進場，沿原儲存流程；競技場新增時由服務端依人數分隊，加入後才顯示手動換隊。詳[#452規格](specs/LOBBY-PICKUPS-BOSS-IDENTITY-452.md)。

操控自己的 Boss 時，BossHealthHud 將本人排在最前，生命條下方重用 SceneEnergy 的 panel 尺寸，顯示 R 大招能量、目前／上限及蓄力狀態；僅對 selfId 且 controlledBoss 顯示。三階段共用同一條權威蓄力，滿值稱「蓄力已滿」，不誤稱冷卻已結束。死亡、斷線、恢復普通角色時移除。

SceneNpcControls 的自己分頁，在大廳與訓練場沿 SceneBossControl 的共用表單選擇已解鎖 Boss，使用 UiPanel／UiField／UiButton／UiList／StatusSlot；普通角色配裝保持獨立。SceneKda 的增益列採單列，桌機最多48rem且受安全區限制，窄螢幕局部橫向捲動，分組、說明與鍵盤焦點保留。玩家Boss仍用共用Boss血條，自己保留能量條；規格見[Boss操控](specs/PLAYER-BOSS-CONTROL-447.md)及[增益列](specs/SCENE-STATUS-ROW-448.md)。

CollectionCard 的圖片框、名稱、來源與操作群組置中；內建圖片透明留白在框內補正，不移動圓形頭像外框。手機與桌機的圖示操作均以44px格置中。FrameChoices 的未取得提示按 achievementId 區分成就與抽卡／碎片兌換，兩種風格共用；兌換碼結果沿 GachaRewardCard，compact 模式一次只啟用一套特效，關閉 dialog／離頁停止預覽及語音。

BossPuppet 的換階包覆共用 boss-transformation，依十三種 Boss 材質畫程序 SVG；2026-12-01依最新指示預設三倍：二階1980ms、最終2340ms。球體到60%爆散並揭示（1188／1404ms），只在包覆期間鎖血，取代原固定2秒。爆散沿權威近距離一次傷害，不畫地面範圍；退場碎片不延長鎖血。connected 與 active 分開，音效保留獨立偏好；取消後必須揭示最新造型，不留下舊身形。規格與資源上限見 [Boss 短換階](specs/BOSS-TRANSFORMATION-442.md)。

UiField外層保留相對定位，讓label-hidden的絕對定位無障礙標籤留在欄位內；不得讓捲動選項的隱藏標籤逃出捲動容器、撐高整頁。進場預設上限仍1秒；「替身・時之領域」原版／異色依2026-12-01指示改1.25秒，仍守全局1.5秒上限，整段時間軸與角色一起調速。

BossPassiveDetails沿權威被動active／主導頭狀態，用各Boss專屬靜態向量與本體alpha遮罩呈現材質改變，每體少於30節點；不得加逐Boss計時器、rAF、無限動畫或整張重下載貼圖。斷線／死亡／解除不留舊狀態，關閉動態仍可看見靜態提示；新增Boss需補對應被動材質與後階段錨點。

SceneNpcControls 的「個人化」分頁沿 SceneSelfPanel 共用表單：寬版 Q／W 與 E／R 各一列，窄版改單欄，長選項完整換行。底部將小型 Boss 操控放左側，配招與儲存按鈕放右側；空間不足時分列。只有選取個人化分頁時載入，對戰中鎖定；訓練場使用獨立設定，不改永久配裝。Boss 分頁將選單放左側（最多 24rem），「加入 Boss」放同列右側，窄容器可換行。

攻擊設定的 Q／W／E／R 目前特效卡共用三列 subgrid（名稱、預覽、重播），同列名稱區依最長內容自然增高，預覽與按鈕對齊。窄畫面按原欄寬重排，長名稱完整換行，不以截斷文字換取等高。

手機等待室的開局／就緒／藥材書捷徑共用RoomWaitingAction，放在等待內容最前方；1180px以下包含短橫向，使用UiLink及sticky布局，不能藏在高插畫之後。錨點預留44px操作與捲動邊距；捷徑只導向既有操作，依原權限及準備狀態提供，不繞過房主權限或郎中藥材書流程。桌機不額外增加捷徑。

背景角色操作共用sceneInputBlocked：焦點在表單內（包含送出鈕）時維持封鎖，不能只在文字輸入時隱藏、移焦到送出鈕就浮出攔截同一次點擊。離開表單才恢復既有鍵盤／觸控操作；dialog、抽屜、hidden及其他輸入條件持續保留。

RoomSceneLayout由寬版切入1180px以下時，先收合玩家與聊天兩側，不能把桌機展開狀態自動變成遮住主畫面的手機抽屜；使用者之後手動開關仍沿原遮罩、inert與焦點恢復流程。

手機介面與測試以橫向操作為主要基準，優先844×390／740×360等短橫向；直向保留基本相容與不溢出檢查。機器人管理依實際容器寬度：設定區至少640px時角色／配招並排，每張分區的內容至少360px時欄位並排；較窄則自然往下排。保留44px觸控目標與完整名稱。

UiField原生下拉選單可傳selectedLabel顯示可換行的完整目前選項；原生select保留鍵盤、觸控、disabled及v-model，外層沿共用輸入框token與focus-visible。NPC設定已套用，長名稱隨內容增高。UiDialog的before-content插槽可放固定分頁，與捲動內容分開；機器人／Boss切換在捲動設定時仍可見。

UiField 的 selectedLabel 可帶換行。配裝選擇器顯示主名稱，異色另起一行並以全形括號標記。下拉清單保留原生群組、鍵盤與觸控操作。

個人化的進場搜尋與選擇同列，角色外觀在下方依可用寬度排成三、兩或一欄。個人化與機器人的招式、進場搜尋先比對名稱，必要時才載入 Unihan 常用國語讀音資料進行同音比對。共用選單以招式、特效或外觀的名稱分組，只在組內顯示「原版」或各版名稱，目前選取仍顯示完整名稱。

競技場即時操作HUD採UiPanel的hud密度與translucent外觀，六個操作在同一個可換行按鈕列，時間／分數／HP為下一列；面板依內容自然增高，在手機橫向一屏完整顯示。沿44px操作尺寸，無內部捲軸。

只顯示背景模式的KDA固定在頂端16px或瀏海安全區，以較大者為準；不再沿主大廳原本較低的位置。與左側Esc保留寬度並允許狀態換行，窄螢幕不重疊；一般介面戰績位置不變。右側仍沿大廳對齊，旋轉時重算水平位置，Boss血條的窄螢幕避讓沿同一個頂端基準。

機器人管理沿SceneBotPanel共用：UiChoiceCard與PlayerAvatar顯示緊湊角色格，auto-fill保留空欄，避免只有一兩隻時卡片撐滿寬度；格內短名、可及名稱保留全名，選取沿共用aria-pressed與外框。選擇區留8px內距，避免外框／焦點被彈窗捲動區裁切。數量用UiBadge，角色／行為與Q／W／E／R用UiPanel／UiField分區；大招、進場通欄，窄螢幕改縱排，使用共用UiDialog原有捲動，不固定裁切內容高度。其他玩家的機器人可檢視但不可改動。

訓練場浮動工具列使用UiPanel的hud密度與translucent外觀，管理入口以等寬兩欄排列，「補滿能量」與SceneEnergy的panel尺寸能量條獨立成列；連線中且未滿才可補能，送出沿UiButton pending回饋，滿能顯示「能量已滿」。設定彈窗的重播／重置等寬，Q／W／E依欄寬換行、R與進場通欄，窄螢幕自然換單欄，不縮小文字或裁切按鈕。

可拖曳浮動工具視窗共用createPanelDrag：標題空白區或UiButton拖曳把手啟動，展開／最小化共用同一位置；其他按鈕與輸入不啟動拖曳。容器攔截click，避免pointer capture放開後的點擊穿透成場地移動。拖曳把手可用方向鍵、Shift方向鍵及Home還原；pointer capture在放開／取消／卸載清理。視窗大小改變、旋轉或visualViewport改變時限制在可視區，不寫入伺服器偏好，不新增每幀計時器。手機短橫向預設放在左右戰鬥按鍵之間，展開仍完整露出補能操作，可局部捲動較長的狀態訊息。

2026-11-24：MobileLandscape由mount-page共用入口掛載，涵蓋主大廳、arena（含training）、所有isGameType路徑與觀戰，不影響設定／登入等管理頁。手機首次可信任觸控嘗試全螢幕與landscape方向鎖定，輸入框／彈窗／隱藏頁不自動觸發；不支援時保留共用UiButton轉橫提示，可手動重試，不用CSS旋轉整頁或裁切遊戲。離頁／BFCache卸載移除監聽並釋放自己取得的方向鎖與全螢幕，未取得的狀態不擅自退出。訓練場沿MobileSceneControls戰鬥搖桿與C／Q／W／E／R，觸控裝置與短視窗預設收合半透明訓練工具列，保留搖桿區。

BossPuppet依bossPhase切換boss-body-art的實際本體圖，十三款各有二階／最終兩張，不用舊身形上的紋路冒充換形。26張WebP走驗權、內容版本與128／256／512縮圖，ResizeObserver依實際顯示寬度取尺寸並卸載清理；只暖載場上Boss的後續階段，仍服從Save-Data／慢速網路偏好。基多龜嘴部遮罩與光束共用各階段座標。

2026-11-24：純背景／角色檢視的KDA與加成直接共用SceneKda，不另加外框；機器人與Boss、最小化及Esc回復均沿用大廳預設UiButton，不另用ghost外觀。右下管理保留共用半透明UiPanel及收合。BossArrivalNotice同時顯示大廳普通機器人的三秒伺服器倒數；倒數中的機器人不呈現為已站立角色，到期才播放既有進場特效。Boss警告音效獨立於視覺與動畫偏好，沿用AudioSettings重要音效單一名額、個人音量及靜音設定。

訓練場也使用SceneNpcControls的「機器人與Boss」共用入口；Boss分頁最多一隻，角色與配裝設定仍獨立。BossTelegraphs與Canvas的地面提示共用bossWarningOpacity：普通招式最後550ms、大招每波前850ms才顯示，透明度10–17%，出手後120ms淡出。範圍寬度、缺口與真正命中計畫不因淡化改變，關閉動態也保留同一短暫提示；不另加厚重長駐色帶。

Boss後兩階段的局部外觀共用BossPhaseDetails及boss-phase-art資料，以原圖透明遮罩限制裂紋／核心／眼部／散熱口，不在名字牌外再加框或整圖濾色。bossStageSpec與bossAttackPlan為伺服器命中、靜態BossTelegraphs、攻擊特效及反彈的共同來源；新增Boss需補齊二／最終階段資料及局部外觀配置，不各自猜測危險區。關閉動態保留階段紋路與完整靜態預警，動態停止沿既有原生動畫生命週期。

一鍵隨機配裝（#421）沿AttackChoices／EntranceChoices，玩家只抽已解鎖項目並保存，載入或錯誤時停用；SceneBotPanel與訓練設定先填好整套，再沿原確認／儲存流程。競技場亂鬥（#422）沿原開戰與戰況元件，權威抽選本局限定的招式、進場、戰鬥型態及共用地圖；戰況列出實際配置。展開戰況時收起HUD，戰況保留時間／HP與頂端關閉鈕，避免手機重疊。詳[隨機配裝規格](specs/RANDOM-LOADOUT-BRAWL-421-422.md)。

共用戰鬥命中反饋（#420）由LobbyAttackLayer沿權威已結算hit觸發，普通／暴擊／大招分級的局部回彈、命中圈與有上限輕震。只移動角色／攻擊視覺層，保留固定背景、HUD與操作；聲音沿GameSounds／AudioSettings獨立偏好。首次、過期、未命中與重送不補播，多段限流，動態關閉／reduce／hidden／離頁清理；細節見[反饋契約](specs/COMBAT-HIT-FEEDBACK-420.md)。

大廳陪練管理以「機器人與 Boss」單一UiDialog入口，內用UiTabs切換並保留各類上限與權限提示。SceneBotPanel共用於大廳、訓練場及競技場，不巢狀打開設定彈窗；重播進場時關閉外層彈窗。Boss攻擊狀態以地面預警及角色動作呈現，不再在頭上疊攻擊宣告文字。

競技場同一入口保留Boss管理（最多一隻），機器人行為固定主動攻擊；戰鬥中機器人設定鎖定。Boss登場用獨立WARNING圖與共用UiNotice做五秒預告，關閉動畫也保留必要警告；落地特效依權威時點清除。獵王祝福沿SceneKda既有狀態圖示列，瞬移耗能與按鍵／觸控鎖以伺服器teleportCost同步，不各自寫固定能量門檻。

BossHealthHud共用於大廳與競技場，透過body層固定生命長條，獨立於角色與鏡頭。UiPanel density="hud"採半透明底、名稱與權威HP數字；每隻Boss用一條16px原生progress紅色填量，中間兩道刻線分成三段，顯示第一階段／二階段／最終階段；鎖血僅顯示「鎖血」，免控僅顯示「免控」，不顯示秒數。大廳最多五組，競技場一組；超過兩組時血條區可鍵盤聚焦捲動，不裁掉其餘Boss。總生命顯示完整千分位數字，與傷害跳字使用相同原始單位，不單獨除以unitScale。桌機血條區寬度最多720px、水平置中；手機戰鬥血條放在左上操作區之下。斷線、移除及離開場景清除；零血立即隱藏該 Boss 的血條；手動重置後沿新快照回填。不增加逐條計時器或生命推測動畫，不攔截背景點擊，移除Boss身旁重複小血條。

只顯示背景與角色模式以body層保留操作：左上Esc恢復鈕沿共用UiButton；SceneKda（含加成）沿一般大廳的位置與無額外面板樣式，SceneNpcControls放右下半透明UiPanel並可最小化；不解除原大廳的inert。小螢幕把恢復介面、戰鬥資訊及Boss血條分區，管理彈窗仍走UiDialog的body傳送層。關閉動態不停止戰績／狀態資料同步，也不能隱藏必要管理入口。

所有角色進場一律由entrancePlaybackDuration套用1500ms上限，原本較短的保留；抽卡／收藏／大廳／房間共用，不另寫秒數，新進場也自動套用。Stitch使用同倍率縮放整個CSS動畫時間軸，九款原生進場以原始分鏡長度縮放繪製時鐘；角色與舞台同時結束，不能只提早刪除畫面。現行完整時間表見docs/specs/ENTRANCE-TIMINGS-410.md；異色與原版等長。

攻擊特效的訓練場與招式效果入口共用AttackChoiceTools，以16px間距排列並允許換行；收藏庫與設定頁放入UiPanel的actions槽位，AttackChoices設showTools=false避免重複。收藏庫純特效區不套用帶有空篩選／摘要保留槽的ResourcePanel，避免標題下出現無意義留白。操作與回能說明用16px內文及雙欄標籤對齊，窄螢幕只換內文行。

BossArrivalNotice的WARNING每次新預告播放一次共用音效服務中的boss-warning警笛；同批多隻只播一次。跟隨effects音量／開關，預告取消、到期、斷線、離頁、隱藏或卸載即停止，不在恢復可見時重播舊預告。目前使用使用者提供的megaman-x4-warning-sound.mp3（原檔5.642秒、91,262 bytes），交付版轉為24kHz單聲道96kbps，保留原音調與速度；共用音效鍵對應boss-warning-megaman-x4.mp3。只在預告存續時播放，五秒到期即停止，不循環；舊合成音檔與生成工具已移除，舊WAV網址相容轉接這份MP3。

設定與收藏的 `AttackChoices` 以 `UiTabs` 區分一般招式與大招，沿用 Q／W／E 與 R 的配裝分類。兩個分頁分別保留最後選取的招式，僅目前分頁播放。大招使用更高的預覽舞台，其他動態展示共用相同的取景。

## 股票抽卡演出（#341）

GachaNextBonusNotice（#417）共用於主頁及結果再抽區，使用該卡池計數及加成權重。下次十連包含50抽加成時標明第幾張，剩一抽則提示下一抽；以UiNotice persistent保留至計數改變。輪播#418縮小卡片尺寸約10%，保留原字級及不透明底、原扇形與操作。

抽卡招式與進場卡面（#416）直接使用 AttackArtwork／EntrancePreview，不以截圖作卡面。名稱置於演出上方，提供重播特效；十連總覽同時只啟用選中的一張。停止動態、減少動態、離頁與關閉後取消演出，恢復偏好不自動補播。背景預覽、輪播、卡面及設定縮圖共用 LobbyBackgroundArt fit="contain"，保留完整構圖；大廳本體維持預設 cover。背景為靜態向量，關閉動畫仍顯示。

卡牌稀有度新增 `UiBadge tone="epic"`，使用紫色徽章，史詩卡面搭配紫色光暈。機率清單依傳說、史詩、稀有、普通排序。

`GachaFeatured`（#359）由當前卡池資料組成輪播。先傳說、再史詩，同級交替展示各種類。標記語音顯示名稱，已擁有的語音才提供手動播放。輪播只在展示區呈現一份美術，文字欄保留名稱、稀有度與操作。

翻牌時在滿版彈窗中央一次顯示一張大卡。翻開後點畫面可繼續，也可用 Enter 或空白鍵。未翻牌以 `UiChoiceCard action image-only` 讓整張牌背可點擊及以鍵盤操作，保留編號作為可及名稱。史詩與傳說牌背共用紫色閃光，普通及稀有牌背使用藍光外框。翻完後可查看總結果與同卡池的再抽按鈕。十連總結果在桌機排成上下各五張，窄視窗重排為三欄或兩欄，保留長品名、碎片徽章及類別。

`GachaSpotlight` 在同一滿版 `UiDialog` 裡暫時取代卡片。有專屬吟唱時，先播放光效、配樂及兩句吟唱，接著顯示獎品名稱、稀有度及對應演出。攻擊和進場異色沿用原版吟唱。沒有專屬吟唱時直接顯示獎品及演出。`UiDialog title-hidden` 可隱藏可見標題並保留對話框的可及名稱。減少動態時改用靜態展示，關閉或播放完回到當前卡片。

抽卡頁的進場特效，包括其他開發者後續加入的原版和異色，一律沿用共用的透明演出舞台及定格預覽。預覽容器不疊加面板底色、圓角框或陰影。驗收卡池輪播、抽中演出、觀戰與減少動態，並保留特效本身的造型。

碎片兌換和獎池機率清單以文字按鈕呈現所有獎品名稱，點擊即進入 `GachaSpotlight` 預覽模式。效果直接播放，可手動重播或關閉，語音由玩家點播。關閉後焦點回到來源名稱，兌換由清單原本的確認流程處理。

`UiHeading kind="card"` 預設為 16px，可用 `card-size="section"` 或 `card-size="page"` 套用 20px 或 28px 的共用字級，保留置中和換行。抽卡單張的語音預覽用 28px，總結果的語音預覽用 20px。單張獎品名稱、徽章和類別以共用間距分隔。

`GachaSpectator`（#357）在抽卡頁列出抽卡者主動開放的場次，觀看入口使用 `UiPanel`、`UiList` 與 `UiButton`。滿版 `UiDialog` 只呈現伺服器當下公開的走勢、牌面或吟唱。未翻牌的等待畫面使用 `UiPanel`，觀眾的獎勵卡與展示元件只供觀看。

抽卡觀看的走勢舞台使用滿高 Grid，提供 size containment 所需的確定高度。AttackChoices 的預覽舞台與清單共用一個依視窗高度計算的區域，清單取得剩餘高度並獨立捲動，設定與收藏沿用同一布局。修正及桌機／手機證據見 [#412](specs/GACHA-WATCH-PREVIEW-412.md)。

`SpectatorRoster`（#358）使用共用按鈕、彈窗與清單呈現觀戰人數及暱稱。遊戲房將入口放在房號旁，抽卡結果使用 `UiDialog` 的 `header-actions` 插槽，開啟名單時仍可獨立返回結果。

`GachaCinematic` 是正式抽卡的場景插畫，接收當次顯示暱稱與已確定的結局。演出和翻牌共用滿版 `UiDialog`，可略過翻牌直接看總結果。場景用 `UiBadge` 名牌、SVG 與 transform／opacity 動態，五個計時工作接入 motion-lifetime 並在完成或卸載時清除。`GachaRewardCard` 使用 `UiPanel`、`UiIcon`、置中的 `UiHeading kind="card"` 及 `UiBadge`。`GachaRewardThumbnail` 顯示攻擊招式、進場特效定格及大廳背景的原有美術。設定、卡池和獎品的動態招式預覽使用 `AttackArtwork` 共用置中取景。`--stitch-gacha-up` 與 `--stitch-gacha-down` 表達台股紅漲綠跌。獎池清單及翻牌共用 `UiBadge` 的 `primary`、`info`、`neutral` 表示傳說、稀有、普通。`GachaLegendaryBarrage` 共用頁面掛載，依彈幕與減少動態偏好，顯示抽卡者暱稱、傳說品名與張數。

2026-10-23 起全站只有一種外觀：Stitch，依 Figma 第三份「BGA｜03 Stitch 最終設計・共用元件」頁面「00｜共用元件」（最新共用規範 R6 node `2179:11730`；Stitch source `e7a7b9d5e7de4aac884b16f2ed44fb0b`；未被 R6 取代的 C07／C05 專用元件仍沿用）。Vue 頁面（`frontend/src/pages/`）只用本頁列出的元件與 `--stitch-*` token；`npm run ui:check` 在 CI 擋下新增的原始色碼、頁面原生控制項與舊 token。

## 手機角色操作（#301）

`MobileSceneControls` 使用既有 Stitch `UiPanel tone="raised"`／`UiButton`，在 ≤1180px 或具粗指標的裝置顯示「角色操作」入口，預設收合。開啟後提供目前攻擊一／二的配裝名稱、獨立冷卻、隨機瞬移及四向移動。固定底部安全區，長內容／橫向在面板內捲動；事件不穿透背景。大廳及 `RoomBackground` 共用，包含休憩區；不掛到觀戰畫面。聊天輸入、原生彈窗／popover、手機側欄與隱藏分頁時隱藏，關閉後恢復；遊戲專注模式停用。背景檢視模式仍可用。

鍵盤及手機動作透過 `useSceneControls` 共用鎖、冷卻與換房失效；伺服器保持最終授權。配裝僅用既有 metadata，不載入動畫預覽或新素材。使用原共用元件外觀，本票未新增／修改 Figma 設計稿。完整範圍及驗收見 [#301 規格](specs/MOBILE-SCENE-CONTROLS-301.md)。

## 共用頂端導覽列（#310）

SiteHeader C03 在大廳、設定、收藏庫、成就收藏冊及遊戲房間等頁面統一使用透明背景。導覽列以視窗寬度對齊，桌機緊湊斷點（≥960px、≥560px 高、fine pointer 且非大字型）使用 24px 左右留白，其餘使用 16px。頁面與遊戲內容沿用各自的容器和捲動配置。共用帳號按鈕保持 `transform:none`，遊戲專注模式仍可隱藏頁首。大廳背景檢視及特殊場景的導覽文字對比沿用原場景契約。初版驗證見 [#310 規格](specs/SETTINGS-HEADER-310.md)。

## 快速對照

共用 SiteHeader 的「導覽選單」保留同頻／送禮／畫猜題庫連結，並提供「素材來源與授權」（`/credits`，#327）；使用共用頁首的頁面沿用同一入口，大廳不另放捷徑。沿用原展開／收合、Tab、Escape 返焦及點外部關閉行為，授權頁內容與網址保持不變。

`LobbyBackgroundPicker`（#319）在原共用背景選擇器旁使用 `UiCheckbox`「顯示大廳背景」與儲存提示；只更新本機顯示偏好。隱藏時大廳卸載裝飾背景、改用 default 底色，角色與操作保留；共享背景 ID、權限與冷卻不變。詳 [個人顯示契約](specs/LOBBY-BACKGROUND-VISIBILITY-319.md)。

遊戲內的當前題目、台詞、待處理能力與檢定，使用 `UiHeading kind="prompt"`。可用 `label` 標示內容的角色或用途；當題目本身是面板標題時，用 `UiPanel` 的 `title` 與 `title-label`，將作畫或提交操作留在同一頁首。重點內容採頁面字級 28px、正文對比並可換行。回合指示可用一般區塊標題 20px，保留在相關操作附近；純備註才使用面板描述。

`UiPanel` 的 `title-before`／`title-after` slot 將規則入口、補充資訊或單行順序置於標題同列，沿用共用 header 對齊；`actions` 仍保留在列尾。title-after 自適應剩餘寬度，內容可自行設單行省略，不以頁面覆寫標題位置。

`UiHoverInfo helpOnly` 只呈現正常佔位的44px問號來源，沿用hover／鍵盤／點擊查看、Esc與點外部關閉，沒有額外關閉鈕；長內容可搭配 `interactive` 供移入捲動。預設卡面與社交說明行為不變。

共用Vue樣式提供`.ui-sr-only`無障礙輔助文字裁切，RoomMedia等Teleport元件不必載入舊ui-primitives.css。文字仍保留於DOM與可讀關聯，不能用display:none取代。UiButton自身scoped規則及手機可見caption變體保留。

`UiHoverInfo interactive` 提供可移入的第一層浮層，200ms僅用於跨越來源與面板的間隙，不延遲顯示；子層沿用 manual top layer，避免原生 auto popover 關閉第一層。Esc／點外部／卸載皆清理。一般被動說明仍移出即關；快速重入不使用時間冷卻，Esc 的重開抑制由實際指標移動或移出解除。`UiPopover manual` 預設關閉，不改既有社交選單。

`UiPopover contentSized` 的本文取消社交面板專用的固定第二列，依內容自然排高、段落不另加外距；只有超過可用視窗時才在內文捲動。480px 以下本文使用 `--stitch-text-hint`，桌機維持原字級。共用社交面板預設不變。

被動 `UiHoverInfo :showHelp="false"` 沒有關閉鈕，離開來源立即消失，說明浮層不延長 hover。`UiPopover showClose` 預設 true；`avoidAnchor` 可在左右空間不足時改放來源上下方，避免浮層蓋住來源而觸發離開。既有互動式選單維持預設。

`UiChoiceCard imageOnly` 僅呈現預設 slot 的圖片，省略卡外 label／選取文字及內距；保留 aria-label、aria-pressed 與選取圈。`UiHoverInfo :showHelp="false"` 隱藏獨立問號按鈕，仍可 hover／鍵盤聚焦閱讀。

`UiPopover contentSized` 讓含標題／關閉鈕的短說明依內容高度顯示，保留視窗最大高度及內部捲動；`UiHoverInfo` 使用此模式。觸控裝置不因合成滑鼠進入事件開啟被動預覽，說明按鈕聚焦不搶先遮住尚未完成的點擊。

| 需要 | 用 | 不要 |
| --- | --- | --- |
| 按鈕、圖示按鈕 | `UiButton` | `<button>`、`.ui-button` 手寫 class |
| 看起來像按鈕的連結 | `UiLink` | `<a class="button">` |
| 彈窗、確認 | `UiDialog`、`ConfirmDialog` | 自製 `<dialog>`、`GameUI.openDialog` |
| 框線區塊、卡片 | `UiPanel` | `border: 1px solid var(--stitch-line)` 再寫一次 |
| 文字輸入、下拉選單、多行 | `UiField` | `<label><input>`、`<select>`、`<textarea>` |
| 勾選 | `UiCheckbox` | `<input type="checkbox">` |
| 上傳檔案 | `UiFilePick` | `<input type="file">` |
| 分頁 | `UiTabs` | 自製 `role="tab"` |
| 按鈕旁的選單、面板 | `UiPopover` | 自製浮動 `<div>` |
| 圖示 | `UiIcon` | 內嵌 SVG、emoji 當圖示 |
| 狀態標籤、計數 | `UiBadge` | 頁面手畫徽章外框 |
| 短暫回饋 | `UiNotice`、相容 `StatusSlot` | 永久留著成功／錯誤提示 |
| 圖片／偏好選擇卡 | `UiChoiceCard`、`ImageChoiceGrid` | 頁面另寫選取框 |
| 頁首、區塊標題 | `UiHeading` | 逐頁黃條與分隔線 |
| 交錯底色清單 | `UiList`、`UiListRow` | 每列重畫一張卡 |

元件都在 `frontend/src/components/`。缺元件或缺變體時擴充這些元件並更新本頁，不在頁面另做一份。

`UiField prominent-label` 可用區塊字級放大欄位標籤，供設定區需要凸顯的主要欄位使用。

`UiChoiceCard` 可透過 `contentAlign="center"` 將圖片卡名稱與狀態置中；預設對齊不變。`ImageChoiceGrid` 統一啟用此選項，並依內建圖片可見範圍補正透明留白；圖片載入與容器縮放時重新計算。`ImageChoiceGrid` 依可用容器寬度自動換欄，預設最小欄寬 8.5rem；宿主可用幾何變數 `--stitch-choice-min-inline` 調整（設定頁 7rem），不要另鎖桌機／手機欄數而壓窄選擇卡。圖片、名稱與選取狀態的槽位仍由共用元件控制。

字體由 `frontend/src/runtime/mount-page.ts` 單一匯入 `frontend/src/styles/noto-sans-tc.css`：108 個 Google Fonts 官方 Noto Sans TC 可變 WOFF2 Unicode 分片放在 `frontend/src/assets/fonts/noto-sans-tc/`，隨 Vite 雜湊打包並自託管，不向 Google 字體服務發出執行期請求。字重範圍 100–900，共用正文使用 400、標題／按鈕使用 700。這是含繁中與拉丁字元的官方網頁子集，不代表全 Unicode CJK 覆蓋；缺字沿既有 sans-serif 字體堆疊回退。

授權為 SIL Open Font License 1.1，完整來源檔為 `frontend/src/assets/fonts/noto-sans-tc/OFL.txt`；CSS 同時包含完整 `/*! … */` 授權原文，建置成品須保留著作權及授權，不只複製字檔。


## 元件

### UiButton

透明場景頁首的共用 ghost 語意角色（#270）：`--stitch-ghost-ink`、`--stitch-ghost-hover-ink`／`-hover-bg`、`--stitch-ghost-focus`／`-focus-shadow`、`--stitch-ghost-text-stroke-width`／`-text-stroke-color`、`--stitch-ghost-icon-filter` 由共用 `scene-view.scss` 配置給頂層觸發鈕；一般頁面不自行覆寫。缺省仍回到既有主題，實底選取圖示移除輪廓，不改元件形狀。背景分組、輪廓取捨與四十組驗證見[場景對比規格](specs/HEADER-SCENE-CONTRAST-270.md)。

```vue
<UiButton variant="primary" icon="check" label="儲存設定" :pending="saving" type="submit" />
<UiButton icon="close" icon-only label="關閉題庫" />
<UiButton variant="danger" icon="leave" label="離開房間" @click="leave" />
```

- `variant`：`primary`（一個區塊最多一個主要操作）、`secondary`（預設）、`ghost`（行內低強調）、`danger`（刪除、離開等破壞性操作）、`success`、`contrast`。選取狀態用 `aria-pressed`／`aria-selected`，自動換成選取色。
- `label` 是可及名稱；`caption` 可給較短的可見文字；`icon-only` 時 `label` 會成為 tooltip 與 aria-label，手機可用 `caption` 顯示文字。
- `pending` 會停用按鈕並標 `aria-busy`；不要另外再管理同一顆按鈕的 disabled。
- 規格（立體按鈕，Figma 03 C05／C07-R2，2026-10-23 使用者選定）：高 `--stitch-control-height`（44px）、2px `--stitch-frame` 深色邊、圓角 `--stitch-radius-button`（12px）、字 14px／700、內距 8／12px、圖示 `--stitch-icon-size`（20px）。次要按鈕底色 `--stitch-surface` 加 2px 硬陰影；主要按鈕 `--stitch-primary` 加 3px 硬陰影 `--stitch-shadow-button-primary`（按下時陰影消失）；危險按鈕淡紅底、紅字、深色框及 2px 硬影；ghost 無底無邊。icon-only 為 44×44 圓形（`--stitch-radius-pill`）。停用為 `--stitch-disabled-*` 灰底灰邊、無陰影；送出中維持原色並半透明。焦點 `--stitch-focus-ring`。
- 頁面只能決定按鈕尺寸與位置；圓角、邊框寬度與顏色在 `controls.scss` 鎖定，頁面的 `--ui-button-radius` 等覆寫對共用按鈕無效。播放器外觀主題使用 `--stitch-button-bg`／`-color`／`-border-color`；透明場景頁首只由共用層配置本節的 ghost 語意角色。一般頁面不得使用這些入口自行換色。
- 面板、輸入欄維持細邊（1px `--stitch-line`），立體只用在按鈕與 `UiPanel tone="raised"` 的重點卡片。

### UiLink

```vue
<UiLink href="/collection" icon="book" label="前往收藏庫" />
```

與 `UiButton` 同外觀與 `variant`，用於換頁。內文中的一般文字連結直接用 `<a>`，顏色 `--stitch-link`。

### UiDialog／ConfirmDialog

```vue
<UiDialog ref="dialog" title="邀請朋友" compact @closed="reset">…</UiDialog>
<ConfirmDialog ref="confirm" />  <!-- await confirm.value.ask('確定刪除？') -->
```

原生 `showModal()`，Escape 與關閉鈕返焦觸發元素；`dismissible=false` 時不可關閉（例如送出中）。`compact` 為 28rem 寬，`wide` 最寬 72rem，用於個人化與陪練設定等多欄表單。`full-viewport` 用於填滿瀏覽器內容區的演出。外觀（2026-10-23 選定，同 C07-R2 加入房間）：白底、2px 深色邊、圓角 16px、硬陰影 `--stitch-shadow-raised`、內距 16px、標題 20px／700；底部按鈕列間距 `--stitch-gap-controls`。`UiPopover` 浮動選單同一套立體外觀。

### UiPanel

```vue
<UiPanel title="我的暱稱" note="1–16 字">…</UiPanel>
<UiPanel title="房間標記" description="挑選五個常用標記…" density="compact">
  <template #actions><UiButton label="全部恢復預設" @click="reset" /></template>
  …
</UiPanel>
<UiPanel tone="raised" as="article">…</UiPanel>
```

- `title` 自動成為 `aria-labelledby`；`description` 在標題下、`note` 在標題右側；`#actions` 放標題列右側的按鈕或連結。
- `tone`：`surface`（預設底色）、`subtle`（次要底色）、`selected`（選取）、`raised`（Stitch 立體卡：2px 深色邊、圓角 16px、硬陰影）、`translucent`（浮在遊戲場景上的半透明面板，文字和操作維持實色）。
- `density`：`regular`（預設，內距 24px、內部間距 20px）用於頁面主要內容；`compact`（內距 16px、間距 12px）只用於側欄、遊戲中資訊欄等密集區。面板之間 `--stitch-gap-section`（24px）。
- 頁面只給 class 排版（grid 區域、最小高度）；框線、底色、圓角、內距不要再寫。

### UiField

```vue
<UiField v-model="nickname" label="顯示暱稱" maxlength="32" required />
<UiField v-model="source" control="select" label="來源" :options="[{ value: 'all', label: '全部' }]" />
<UiField v-model="expression" control="select" label="預設表情"><option …>…</option></UiField>
<UiField v-model="note" control="textarea" label="說明" hint="最多 200 字" :error="noteError" />
<UiField v-model.number="count" type="number" label="回合數" />
```

- `control`：`input`（預設，`type` 照原生）、`select`（下拉選單）、`textarea`。下拉選項可用 `options` 或預設 slot 放 `<option>`／`<optgroup>`。
- `class`／`style` 給外層 label；其他屬性（`id`、`name`、`disabled`、`aria-*`、`maxlength`…）給控制項。`hint` 與 `error` 會自動接到 `aria-describedby`，`error` 時標 `aria-invalid`。
- 唯讀顯示用 `:model-value="…" readonly`，不要用 `:value`。
- 規格：label 與控制項間距 8px、14px／400；控制項文字 16px、高至少 44px、內距 8／16px、1px `--stitch-line` 邊、圓角 8px、白底；停用／唯讀為次要底色與灰字；錯誤為危險底色與邊；焦點 `--stitch-focus-ring`。

**下拉選單（dropdown）**：表單裡的選擇一律用 `UiField control="select"`（原生 select，保留鍵盤與讀屏行為，只統一外觀與箭頭）。需要圖片、搜尋或多欄的選擇器用按鈕開 `UiPopover` 或 `UiDialog`，列表項高 44px、內距 8／12px、間距 4px，選取用 `--stitch-selected-*`。

### UiCheckbox

勾選項預設使用抽卡頁的 `prominent` 樣式，已有自訂圖文結構的密集卡片可明確選用 `variant="compact"`。勾選框 24px，標籤 16px，保留 44px 點擊高度、原生勾選狀態及鍵盤焦點。新增選項時，依操作重要性選擇共用變體。關鍵偏好、篩選與主要設定應讓玩家能靠勾號和外框辨識狀態。密集表單可沿用基本樣式，長標籤允許換行。驗收時以桌機和手機檢查深淺主題、選取與未選取、停用及鍵盤焦點。

```vue
<UiCheckbox v-model="shared" label="分享給會員（未勾選則私人）" />
<UiCheckbox :model-value="isOn" label="常用" @update:model-value="toggle" />
<UiCheckbox v-model="selectedIds" value="zh" label="華語" />
```

框 16px、與文字間距 8px、勾選色 `--stitch-frame`（深色框）、label 14px／400、整列至少 44px 高可點。

`v-model` 支援布林值或字串陣列；陣列搭配 `value` 加入／移除該值。預設 slot 可放既有選項卡的圖示、名稱與數量，保留原生 checkbox 與標籤關聯；自訂內容仍須顯示可讀名稱。

### UiFilePick

```vue
<UiFilePick label="上傳頭像" accept="image/png,image/webp" :current="avatarName" @change="upload" />
```

原生 file input 透明覆蓋整列，label 14px、檔名 16px；選檔鈕使用 44px／2px 深邊／12px 圓角與硬影。每次選檔先保留 `File` 與可見檔名，再清空原生 `input.value`，最後以 `change` 發出 `File | null`；成功或失敗後再次選同一檔案都能觸發事件。`clear()` 清除已選名稱及原生 input，不重發事件，供儲存成功或切換目標時同步顯示；`current` 改變也會自動清除舊的選檔名稱。保留 `input` expose 供既有選圖／拖放介面操作。

### UiTabs、UiPopover、UiIcon

戰鬥狀態圖示同樣使用 `UiIcon` 登錄表：`health-up` 生命上限、`attack-up` 攻擊、`regen-up` 回復加成、`healing` 正在回復、`shield` 減傷、`timer` 等待。圖示徽章使用 `UiBadge`，提供中文 `aria-label`、`title` 與鍵盤焦點；正常滿 HP 不顯示額外狀態文字。

不死鳥燃燒禁回復期間，`healing` 徽章使用 `danger`，中文提示包含剩餘秒數；封鎖狀態優先於普通等待／回復。倒數由既有伺服器快照更新，不新增計時器。

```vue
<UiTabs v-model="tab" :items="tabs" label="收藏分類" panel-prefix="collection-panel" />
<UiPopover :id="id" ref="popover" title="自訂畫筆顏色" @closed="done">…</UiPopover>
<UiIcon name="save" />
```

`UiTabs` 有方向鍵／Home／End 與 `aria-controls`；外觀為底線式（Figma C07 收藏分頁）：列底 1px 線、分頁間距 24px、文字 14px，選取分頁 700 字重加 2px `--stitch-primary` 底線，高 44px。頁面只排分頁列的位置與欄數；計數使用 `UiBadge counter` 與獨立的 `ui-tab-count` class，避免沿用舊 `collection-count` 樣式。`UiPopover` 依按鈕位置在上方或下方開啟、限制在視窗內並在關閉時返焦。`UiIcon` 只接受登錄名稱（見 `UiIcon.vue`），24 viewBox、1.8 stroke、`currentColor`；新增圖示加到登錄表。

## Token（`frontend/src/styles/stitch-tokens.scss`）

只用 CSS 變數；不寫 hex、不用 SCSS `tokens.space()`／`space()`／`font()`、`--play-*`、`--ui-*`。深色模式由同名變數切換，元件不需另寫。

| 類別 | Token | 值／用途 |
| --- | --- | --- |
| 顏色 | `--stitch-base`、`-surface`、`-surface-subtle`、`-surface-hover` | 頁面底、卡片、次要底、hover |
| | `--stitch-ink`、`-muted`、`-link`、`-focus` | 主要字、次要字、連結、焦點 |
| | `--stitch-line`、`-frame` | 細邊線、深色框（按鈕、立體卡） |
| | `--stitch-primary`、`-primary-hover`、`-primary-active`、`-on-primary` | 主要按鈕與強調 |
| | `--stitch-selected-bg`、`-selected-ink`、`-selected-muted` | 選取狀態 |
| | `--stitch-success-*`、`--stitch-danger-*`、`--stitch-contrast*` | 成功、危險、反白（各有 `-bg`／`-ink`／`-line`／`-hover`） |
| | `--stitch-disabled-bg`、`-line`、`-ink` | 停用的按鈕 |
| 間距 | `--stitch-space-2/4/8/12/16/20/24/32/40/48` | 0.125–3rem |
| 語意間距 | `--stitch-gap-label` 8 | label 與欄位、圖示與文字 |
| | `--stitch-gap-inline` 8 | 同一列緊密的小元素（徽章、標籤） |
| | `--stitch-gap-controls` 16 | 同一列的按鈕／欄位 |
| | `--stitch-gap-fields` 20 | 表單欄位之間 |
| | `--stitch-gap-panel` 20 | 面板內各區塊 |
| | `--stitch-gap-section` 24 | 面板與面板之間 |
| | `--stitch-page-gutter` 32／`-mobile` 16 | 頁面左右留白 |
| 圓角 | `--stitch-radius-badge` 膠囊 | 徽章、小標籤 |
| | `--stitch-radius-control` 8 | 輸入、下拉 |
| | `--stitch-radius-button` 12 | 文字按鈕（立體） |
| | `--stitch-radius-panel` 12 | 一般面板 |
| | `--stitch-radius-dialog`／`-popover` 16 | 彈窗、浮動選單 |
| | `--stitch-radius-card` 16 | 立體卡（`UiPanel tone="raised"`） |
| | `--stitch-radius-pill` | 膠囊、圓形頭像、開關 |
| 邊框 | `--stitch-border`（1px line）、`--stitch-border-strong`（2px frame） | 一般／立體卡 |
| 陰影 | 預設無陰影；`--stitch-shadow-raised`（0 4px 0）、`-raised-sm`（0 2px 0）、`-overlay` | 立體卡、彈出層 |
| 焦點 | `--stitch-focus-ring`（3px）、`--stitch-focus-offset`（2px） | 所有可互動元素 |
| 控制項 | `--stitch-control-height` 44、`--stitch-control-padding-*` 8／12、`--stitch-field-padding-*` 8／16、`--stitch-checkbox-size` 16 | 按鈕、欄位 |
| 選單 | `--stitch-menu-padding` 8、`--stitch-menu-item-padding` 8／12、`--stitch-menu-gap` 4 | 下拉、Popover 列表 |
| 字級 | `--stitch-text-page` 28、`-section` 20、`-body` 16、`-hint` 14、`-data` 32；`--stitch-font-12…32`（含 28） | 頁標題、區塊標題、內文／label、輔助 |
| 字重 | `--stitch-weight-title` 700、`-button` 700、`-body` 400 | |
| 行高 | `--stitch-line-height-body` 1.5、`-heading` 1.25 | |
| 動態 | `--stitch-transition` 0.15s | hover／選取；`prefers-reduced-motion` 時關閉 |

## R6 五類共用模式

玩家卡 `RoomPlayerCard.progressLabel` 用於常駐的提交／等待文字，與僅供細節說明的 `status` tooltip 分開；`RoomRoster` 依本階段公開的完成 ID／布林值產生文字和完成框線，不讀取尚未揭曉的答案。離線與提交狀態並列，換階段後不沿用前階段的完成標記。

- `UiBadge`：`tone=primary|success|info|warning|danger|neutral|disabled`，深邊 2px、膠囊、14px／700；`counter` 保留 28px 計數槽。`compact` 用於場上角色名牌，沿用徽章外觀及隊伍、本人與其他角色的狀態配色。只表達狀態，不額外偽造可點語意。
- `UiNotice`：`message`、`tone`、`error`、`active`、`noticeKey`、`duration`（預設 4000ms）、`persistent`。狀態解除立刻隱藏；短暫訊息到時隱藏；保留外層寬高，內文過長可局部捲動。相同訊息再次發生時增加 `noticeKey`，重新開始計時。卸載會清除計時器。`StatusSlot` 轉交同一 API，使用 44px／14px 緊湊樣式；既有遊戲有明確較矮槽位時沿用該固定布局並允許內文捲動。
- 未確認的操作結果、必須重試的狀態、必要遊戲決策／指令及真正空狀態不能定時清除；依來源條件設定 `persistent`，並在狀態解除時清空 `message` 或關閉 `active`。不要將所有 error 一律永久顯示。
- `UiChoiceCard`：`label`、`selected`、`disabled`；淡色中性底、預設無邊，選取時同一底色、3px 深色外圈加 2px offset，以及可見的勾選文字。標記保留槽位，不改外框尺寸。`action` 表示立即操作，不附加持續選取語意；`unavailable` 表示只能預覽的鎖定內容。`readable-disabled` 保留停用卡片正文的正常文字對比，供輪到別人時仍必須閱讀的遊戲能力；原生停用與不可用標記不變，預設關閉。`#label`／`#selection` 可保留既有可讀內容，但不能隱藏必要資訊。`ImageChoiceGrid`、`FrameChoices`、`EntranceChoices`、`ArtworkPicker` 都沿用這個外觀。
- `UiHoverInfo`：包住卡片，`title`、`disabled` 與 `#info` 提供滑過／鍵盤聚焦說明；停用卡片仍可聚焦外層。觸控使用獨立「查看說明」圖示，與卡片選取按鈕互為相鄰元素，不巢狀按鈕、不攔截選取。內容沿用 UiPopover，可移入閱讀、Esc／關閉與點外面收起；hover 不搶焦點，明確點查看才移焦，離開後180ms關閉，卸載／換卡／切背景清理。`UiPopover autofocus=false` 用於這類被動預覽，預設 true 不變；額外原生事件／屬性轉交實際 popover 元素。
- `UiHeading`：`level=1|2|3`，`kind=page|section`。page 為 28px 與細分隔線；section 為 20px 與黃色直條；允許自然換行，不能縮小字或截掉字。
- `UiList as=div|ul|ol`、`UiListRow as=div|li`：單一細邊面板、交錯底色；列內最小操作槽 44px，標題、內容和 `#actions` 對齊。長內容換行，不能為等高刪減資訊。

字級 roles 為頁首 28、區塊 20、正文 16、輔助 14、數據 32；控制按鈕與 label 保持 14，輸入內容 16。UiField 宣告 hint／error（可用空字串）或 reserve-message 時，固定保留桌機 21px、手機 42px 的槽位；完全沒有說明／錯誤的欄位不造空槽，初始值可能 undefined 的非同步驗證請明確傳 reserve-message；超長文字可鍵盤或觸控捲動。成功／等待的小字對比在元件化時修為至少 4.5:1。

## 版面規則

- 同列面板對齊上下緣；相鄰區塊的邊線、欄寬、列間距與框內留白一致，用 Grid／Flex 與語意間距 token，不逐頁零散位移。
- 動態區塊預留寬高；狀態文字、倒數、非同步載入、按鈕顯隱或捲軸不應造成反覆縮放與位移。
- 長內容在既定區域換行或局部捲動；窄螢幕可換列。不得裁切必要資訊或隱藏決策資訊。
- 卡片選擇區需要內部捲動時，使用 `grid-auto-rows: max-content` 與靠上排列，讓卡片保留內容高度；捲動邊緣為 3px 選取外圈加 2px offset 至少預留 5px，通常使用 `--stitch-space-8`（8px）。檢查四邊及 hover／focus，不能因裁切或平均分配剩餘列高而藏住外圈與內容。
- 混合標題、標籤、數字與按鈕的橫列用 `align-items: center`；控制項維持 44px 以上。
- 操作按鈕可 icon-only，但保留中文可讀名稱、鍵盤焦點與觸控可理解的說明，不能只有 hover 或原生 title。

## 防倒退檢查（`npm run ui:check`）

`tools/ui-check.cjs` 同時檢查每個檔案的數量基準、可信任 Git base 的新增行，以及違規所在的程式區塊。清理舊寫法不用更新基準，但刪除一筆舊違規不能換成一筆新的；把相同文字搬到新區塊也不能沿用舊額度。

| 規則 | 範圍 | 擋下 |
| --- | --- | --- |
| `hex` | `frontend/src` 的 `.vue`／`.scss`／`.css`（token 定義檔除外） | 原始 `#rgb`／`#rrggbb` 及帶 alpha 的色碼；CSS 色彩函式 `rgb`／`rgba`／`hsl`／`hsla`／`hwb`／`lab`／`lch`／`oklab`／`oklch`／`color` |
| `raw-control` | `frontend/src/pages/**/*.vue` | `<button>`、`<input>`、`<select>`、`<textarea>`（不分大小寫），以及 `component` 的靜態原生 `is`／`:is`／`v-bind:is` |
| `old-token` | `frontend/src` 的 `.vue`／`.scss`／`.css` | 淘汰的 `space()`／`font()`、`tokens.type()` 等函式，以及 `var(--play-*)`／`var(--ui-*)`（含空白、換行寫法） |
| `important` | `frontend/src` 的 `.vue`／`.scss`／`.css` | 新增的 `!important`（含 `!` 與 `important` 分行的寫法） |

掃描以完整字串匹配後回填起訖行號，不以逐行搜尋略過跨行語法；色彩函式包含完整括號及巢狀內容，跨行修改參數也算新增位置。Vue 的 `#add` 等 slot 簡寫不當成色碼，屬性內的比較式也不能截斷 slot 辨識。

色彩函式掃描整份 CSS／SCSS 及 Vue 的 `<style>`；Vue 的 script／template 另攔數字起始的固定色彩構造，以及 `color(display-p3 1 0 0)` 等色彩空間加數字常值。使用者選色的變數運算不直接視為原始固定色碼，相關動態樣式仍須審查。`component is="input"`、`:is="'input'"` 及對應 `v-bind:is` 常值都會被攔；真正動態的 `:is="kind"`／條件式無法由此靜態規則判定，審查時須確認不繞過共用控制項。

- **可信任來源**：本機預設比較已提交的 `HEAD` 與工作目錄；需要整個分支的證據時，明確設定 `UI_CHECK_BASE_SHA` 為實際基底提交。CI 指定 PR base SHA 或 push before SHA，手動執行則比較 `HEAD^`，並取得完整歷史。工具輸出解析後的 base SHA；base 無法解析或 CI 未指定 base 時失敗，不默認放行。
- **新增位置**：使用可信任 base 的 Git diff 新增行；匹配跨越的任一行是新增行就會失敗。新增檔與未追蹤檔全算新增，不能挪用其他檔案或同檔已清理的額度。
- **區塊身分**：即使 Git 把搬動的相同文字對齊為 unchanged，工具仍比對 selector、模板祖先與同名同層區塊的序號。搬到新 selector／模板區塊不能冒充原位置。script 區塊不作細部語法推斷，而以清理註解、正規化空白後的整塊內容比對；內容改變後其中的既有違規須清理或逐項給必要例外；無法可靠建立的其他脈絡也採保守比對。Git 路徑、diff 或工作目錄變更無法可靠核對時失敗。
- **schema 2 基準**：`.ui-baseline.json` 的規則、檔案路徑及計數都須有效，每筆額度必須是非負安全整數。工具與可信任 base 比較，拒絕手改增加額度；已有額度不是新增違規的預算。`hex` 的數字基準保留原始 hex 計數；新增涵蓋的色彩函式只比對可信任 base 中的既有位置、文字與脈絡，不轉成可交換的數字額度，也不提高 baseline。新增、搬移或修改函式內容都不能靠刪除另一個既有色碼抵銷。
- **只降不升**：`npm run ui:baseline` 即 `node tools/ui-check.cjs --update`，先通過相同檢查才把目前基準降低。清理後不更新也可繼續開發；不能用更新基準替代修正新增違規。
- **一次性遷移**：schema 1 使用 `node tools/ui-check.cjs --migrate` 遷移到 schema 2，只能執行於舊 schema。新增掃描範圍的既有額度受可信任已提交來源與原基準約束，不能從未提交的新程式放寬，也不是一般開發重建或提高 baseline 的入口。
- **衝突處理**：合併 `.ui-baseline.json` 衝突時保留兩邊較低的既有額度，再執行檢查；不能任取較高一邊掩蓋新增違規。

必要例外只能放在真正的 `//`、`/* … */` 或 `<!-- … -->` 註解，格式為 `ui-check-allow <已知規則>: <具體理由>`。理由不能空白或只有標點；未知規則及無效理由會使檢查失敗。JavaScript 字串或 HTML 屬性中的同名文字不產生豁免。

註解需落在該次匹配涵蓋的行內，或匹配起始行的前一行；跨行 `var()`／`!important` 按完整匹配範圍處理。例外會豁免範圍內的同一規則，應保持程式列及理由精確，不用一條籠統註解遮住無關問題。例如既有原生 UI 相容層可寫：

```scss
// ui-check-allow important: 此變數必須覆蓋既有 ui-primitives 的 important 形狀契約
--ui-button-radius: var(--stitch-radius-button) !important;
```

Stitch 匯出特效的 CSS 類名包含既有色碼字元時，僅在該選擇器前標註精確的 `hex` 例外以保留素材類名；實際色彩宣告仍必須使用 `--stitch-artwork-swatch-*` 固定色票。這些色票不隨明暗主題改色，避免改變已確認的特效美術；選擇器例外不得延伸到新的色彩宣告。

## 舊頁（`public/`）與 GameUI

`public/` 的舊頁仍使用 `public/shared/ui-primitives.css`、`ui-foundation.css` 與 `window.GameUI`（`icon`、`decorateButton`、`setBusy`、`setStatus`、`openDialog`、`bindPopover`）。這一層只維護、不擴充：新功能寫在 Vue 頁面。修改舊頁時沿用 [舊頁 GameUI 合約](UI-GAMEUI-LEGACY.md) 與 [共用對齊規格](specs/SHARED-UI-ALIGNMENT.md)。


### 房間收合與角色互動（#215，候選）

`RoomSidePanel` 以 `UiPanel tone="raised"` 呈現可滑動的面板；保留既有 grid 欄位，收合露出32px寬、與原面板同高的空白框邊，22px 視覺箭頭（保留44px透明點擊槽）貼齊視窗左右並位於面板垂直中央。面板與把手使用同一個 280ms 節奏，依減少動態／動畫偏好停用位移過渡；內容保留 DOM，收合時 inert 並隱藏資訊。

`ReactionPicker` 預設 `mode="all"` 保留既有角色／emoji 分頁；`mode="emoji"` 只載入並顯示 emoji，`mode="character" external-trigger` 由角色元素呼叫公開 `open(element)`，只顯示角色表情。郎中使用這兩個獨立入口，其他遊戲維持原預設。

`UiMoveMarker` 在宿主背景內以百分比 `point` 顯示目的地光點，採主色 token、pointer-events:none；動畫偏好關閉時保留靜態標記，由宿主清除。詳 [驗收紀錄](specs/ROOM-BACKGROUND-215.md)。

#215最新候選：郎中超寬背景延伸至可見視窗寬度，桌機原左右欄寬取平均保持遊戲尺寸並置中；專注全螢幕仍為單欄。RoomEffects以可見視窗25%–75%與頁首下緣作彈幕垂直安全帶，內側保留32px裝飾空間，依實際高度放置，空間不足略過但保留聊天原文。此輪新增外觀未完成瀏覽器驗收，見ROOM-BACKGROUND-215第三輪。

RoomSidePanel提示只由滑鼠停留或鍵盤可見焦點觸發，4秒自動隱藏，點擊／離開／失焦／Esc與狀態改變立即清除；不使用focus-within維持顯示，觸控不觸發黏住的hover。按鈕保留中文名稱與鍵盤焦點。

郎中已入座房間的超寬toolbar延伸至外層視窗；遊戲app保留原內容上限與置中，手機沿用既有換列，其他遊戲不套用。


### 2026-10-24：新增遊戲宿主接入

`RoomWaitingCover` 依遊戲識別碼沿用大廳封面，畫畫系列共用畫畫天堂封面。窄版優先用 128px WebP，桌機用 360px 版本。封面區在淺色使用暖色底，深色使用共用次級底色，文字沿用當前主題。

`RoomWaitingTemplate flow` 用於自然高度頁面；不套桌機固定高度的裁切／內捲動規則，摘要與開始列隨內容展開。原有固定高度遊戲維持預設模式。`UiButton` 自帶 icon-only 的可及文字隱藏樣式，`UiIcon` 自帶 20px 描邊圖示幾何；共用 controls 直接提供按鈕框線與圓角，讓新 Vue 文件不需額外載入舊 ui-primitives.css。

`GameRuleGuide` 由共用面板與徽章組成。規則總覽與遊戲說明使用同一份資料，顯示遊戲目標、有序步驟、結算與勝負，例外放在可展開的補充規則。規則文字中的成對 `**` 標記會呈現為語意上的粗體，並使用共用連結色標示重點。

## 十一款房間共用場景（2026-10-24）

### 房間唯讀觀戰（#296，2026-10-26 候選）

`RoomSpectator` 是各房間共用的觀戰宿主，從獨立公開契約讀取桌面，不掛載玩家控制器或恢復席位。入口使用 `UiLink`，等待、玩家、公開結果與錯誤沿用 `UiPanel`／`StatusSlot`／`RoomCountdown`。觀戰全螢幕沿用 `RoomFullscreenToggle`，僅隱藏周邊頁首，保留離開及退出入口。

`SpectatorCanvas` 只呈現已被伺服器接受的向量與逐點時間，不接筆跡寫入；畫布離開視野或文件隱藏時釋放 backing/cache，回來由已接受快照重建。傳情畫意的故事畫布也使用這個元件；公開內容以各遊戲原有揭曉時機為準。新觀戰頁取代專用 `TelephoneSpectator`，原有玩家作畫宿主維持既有責任。

`RoomSceneLayout` 統一背景、玩家側欄、聊天室、手機抽屜與 inert／焦點返回。一般遊戲經 `GameRoomPage` 使用；畫猜保留中央畫板版型，直接接同一元件。新遊戲依此契約繼承場景功能，不另複製快捷鍵或面板邏輯。股市頁本批不加入。

2026-10-27 #305：GameRoomPage與RoomSceneLayout兩層 `panelsOpen` 預設皆為true。大於1180px初入房間左右展開；1180px以下仍收合抽屜，使用者已明確確認。手動左右切換、行動版單側開啟／Esc及同房狀態更新保留；重新載入／換房套用尺寸預設，既有明確prop仍優先。

`RoomHeader` 的 `RoomGameSwitcher` 在等待室提供房主「更換遊戲」入口，沿用 `UiDialog`／`UiField`／`UiButton`。選擇與確認分開，人數上下限說明保留欄位槽，超限停用確認；一般狀態推播不關閉視窗，房主／階段變更才關閉。撲克攤牌後另提供返回等待室入口，再發一手仍保留原流程。房間 store 先辨識遊戲代次，再交給個別遊戲 contract；切換時自動導向同房號的新遊戲，避免舊草稿與延遲操作套用到新局。

`has-room-space` 不套用舊 C00 整桌及側欄底板；收合時只留 32px 框邊，內容卡保留表面。畫猜的 display:contents 中央卡片必須各自高於互動背景，避免攔截作畫。

場景提供 Q/E、R 與四向穿越；輸入、組字、對話框、畫布及 inert 區域不觸發快捷鍵。依2026-10-27最新指示，活著角色腳下顯示細HP比例條，本體不寫生命數字；本人KDA下顯示HP數字與狀態圖示，倒地顯示共用墓碑。背景檢視有獨立退出入口及 Esc，沿用原本遊戲專注模式。


## 房間全螢幕與背景入口（#251）

`RoomFullscreenToggle` 供共用房間及你畫我猜使用。四角展開圖示進入原生全螢幕，只顯示中央遊戲區；保留右上四角縮回圖示與「退出全螢幕（Esc）」按鈕。遊戲宿主保持掛載，畫布及輸入不重建。原生 API 不可用時仍提供遊戲區佔滿視窗的 CSS 備援。原生退出、Esc 與按鈕退出均還原頁首及焦點；已有彈窗／浮動選單時先交給該層處理 Esc。

`SceneViewToggle` 的風景圖示是「背景：只顯示背景與角色」，沿用原本暫藏介面的行為，不要求原生全螢幕。房間內由 `RoomFullscreenToggle` 緊接在全螢幕右側渲染背景入口（全螢幕 ghost、背景 secondary 外框以示區別），站台頁首只在大廳顯示背景入口。手機收合的側欄抽屜把手維持在垂直中央，避免蓋住站台頁首。恢復介面按鈕及 Esc 可還原。兩個入口各自保留中文可讀名稱、44px 觸控區與鍵盤焦點；股市明燈沿用原控制。

`RoomSidePanel` 的收合箭頭在面板上方，與標題同列；只在標題旁預留控制空間，內容區不預留整條控制欄。收合後仍在同一頂部高度提供展開入口；手機抽屜、未讀數及原始收合狀態保留。

## 公開操作回饋與隔離教學（#297／#299）

2026-10-26 使用者最新修訂：近期互動**只顯示在聊天室內**，不得另加浮動提示、頁首「近期互動」按鈕或獨立互動視窗。`useChatStore` 合併原聊天訊息與成功公開操作，`RoomChat` 在同一訊息清單依時間呈現玩家、動作及可公開對象，以「遊戲互動」標示來源。聊天與操作ID分開命名、按ID去重；保留最近50則聊天及20筆操作，收合時新操作計入未讀、展開歸零，換房不殘留上一桌。資料不送入彈幕動畫或另一個聊天頻道。郎中購買項目沿用lazy `QuacksGlyph` 藥材圖像，秘密答案、底牌、秘密送禮對象與私人草稿不進操作紀錄。此規則取代本批初版浮動提示／獨立歷史視窗。

各遊戲 `?learn=1` 入口使用 `TutorialPage` 的 `Ui*` 外殼、目前角色／下一步說明、手動／自動模式與暫停／重試／離開。十三款桌遊經各自真實引擎及原有 snapshot reader；畫猜提供簡化 SVG 練習筆刷，支援鍵盤及 ACK／重試保留筆跡，不取代正式作畫 renderer。股市使用獨立本機教學及正式計分函式。雷霆舊完整課程保留於 `?learn=1&detail=1`。

教學透過 room store 的 scoped transport 僅呼叫 `/api/tutorial/*`；不保存正式座位，卸載後拒絕延遲請求。原有 domain store 自行採用操作回覆，transport 不提前更換 snapshot，以免將自身操作判定為中斷。新增遊戲須註冊規則、reader、兩種模式及契約測試，見 [本批規格與驗收](specs/INTERACTIONS-TUTORIALS-297-299.md)。

## 房間邀請通知音效（#304，2026-10-27 候選）

`InvitationInbox` 保留原邀請收件匣四列結構；拒播說明與「啟用邀請音效」按鈕放在介紹列，沿用 `StatusSlot` 的 persistent warning及`UiButton`。入口可讀名稱指出點開可啟用；不自動打開視窗、搶焦點或取代加入／婉拒。長提示縮短以維持手機可讀性，`invitation-inbox.scss`只負責介紹內的間距及排版。

聲音由邀請store的單一owner處理，畫面重繪／開關收件匣不觸發；播放與拒播狀態不阻擋邀請回覆。沿用個人效果音設定，詳細行為與驗證見[本批紀錄](INVITATION-SOUND-304-PROGRESS.md)。

## 場景多人能量（#329，3.13.0候選，最新修訂）

SceneHealth只在活著的本人HP條下渲染共用SceneEnergy，兩條同寬42px／高2px，能量使用Stitch info ink。他人角色不顯示能量；條本身沒有可見標籤、數字或說明，保留progressbar及連線可及性。SceneKda只保留K／D／A和增益圖示，移除HP數字列；房間與大廳共用LobbyVisitor。此修訂取代最初大廳HUD與RoomHeader能量條位置。手機操作共用Q／E普通、R多人、C瞬移；AttackChoices分類／所有權及玩法說明沿用。驗證與界線見[本批紀錄](specs/SCENE-ENERGY-329.md)。

UiField 的 `labelHidden`（預設 false）供具可見欄／列標題的密集表格使用；標籤仍以 ui-sr-only 保留名稱及欄位關聯。COC 技能配點表採用此變體，一般表單維持可見標籤。


## #335 計分與持續操作狀態

`UiStatistic` 以 `label`、`value`、可選 `suffix` 呈現數據；使用 R6 的14px label、32px數據與tabular-nums，不在遊戲頁面自訂數字外觀。

`UiDie` 以 SVG 顯示伺服器核定的 1–6 點骰面，並提供中文可讀名稱。呼叫端只為新的公開事件播放動畫，靜態畫面、重新連線及減少動態仍能直接讀到點數。

`UiNotice density="action"` 保留144px固定槽位（space-48 × 3），可用具名 `#actions` 放重試等操作；訊息長文於槽內捲動，動作保留44px一列。提供actions時使用div而不是p，避免互動按鈕落入無效段落。訊息隱藏時不掛載操作，不留下可聚焦的隱形按鈕。處理中、未確認與必要失敗使用persistent；一般短暫提示維持原預設。角色／隊伍姓名、原版圖片與完整能力維持可讀，不因圖片化隱藏必要文字。

`UiBadge nowrap` 固定短標記不換行；`shape="circle"` 為32px圓形位置字母，保留預設膠囊。手機收合的共用RoomSidePanel完整移出視窗，只保留44px展開把手，避免邊框遮住主內容。


### 特效訓練場與背景機器人（#408）

攻擊與進場特效設定共用「進入訓練場」入口，連到獨立的 `/arena?training=1` 頁面，不另做只有播放動畫的示意頁。訓練場沿用實際角色、移動、能量、命中與特效控制器，個人測試設定不得寫回正式配裝或共用大廳。手機操作鍵必須使用訓練配裝顯示名稱與啟用狀態。

大廳與競技場共用 `SceneBotControls`、UiDialog、UiField 與 UiButton。機器人選項必須來自伺服器安全清單；新增、修改、移除、容量、所屬玩家及開戰鎖定均由伺服器驗證。大廳最多三隻；遊戲中已入座的 AI 以原玩家 ID 出現在背景，不新增帳號或席位。走動與還擊沿用場景投影時鐘及權威戰鬥，不增加每隻機器人的 timer／rAF。訓練與含陪練機器人的競技場不發正式成就。

新增預設角色使用穩定 ID，改顯示名稱不得改 ID 或檔名。`character-additions.json` 保存來源與六種表情素材的 SHA256／容量；使用透明 WebP、共用裁切範圍與一致腳底基線，每張上限 256 KiB。生成原稿保留於工作區來源目錄，不把大型表情總圖放入執行期。沿既有尺寸縮圖、版本網址與角色設定入口接入玩家及機器人。

### 靜態背景與招式說明（#407）

2026-11-13／#407：主大廳、所有遊戲房間及背景獎勵預覽固定使用靜態美術，不提供背景動態開關，也不讀取舊動態偏好。新增背景不可包含 CSS／SVG 動畫、影片、rAF 或計時器；不能只暫停動畫而保留背景排程。背景顯示仍以共用 UiCheckbox 切換，偏好僅保存此瀏覽器，不能寫入共用背景或其他玩家設定。角色移動、進場與攻擊效果維持各自的動態偏好。

攻擊設定的「招式效果一覽」依共用 attack-effects、attack-timing 與 scene-rules 顯示，原版／異色合併一項。新增或調整招式時，同步提供簡短機制說明；特殊命中段數、持續／追加段或回能例外須擴充 SkillGuide 並以實際判定測試驗證。桌機兩欄、手機單欄，詳細規則可展開。登入獎勵必須以交易與冪等紀錄發放，免費抽取另標記，不混入付費第50抽計數。

登入獎勵沿核准UiPanel／UiButton／UiLink／UiBadge呈現一天大招券、三天史詩十連與七天傳說單抽。一天大招券可供舊帳號補領一次，顯示待解鎖／可領／已領前往抽卡／已使用；抽卡頁沿既有操作列提供免費抽大招，收據明示大招券，沿用原演出。

2026-11-11 驗收調整：招式一覽不顯示傷害量，也不列能量型的額外數值；攻擊設定不顯示「立即套用」。所有遊戲的普通招式命中回能與大廳一致：12／6／6／0，角色類型仍在實際計算生效。

登入的史詩十連獎勵先發放抽卡券，玩家前往抽卡機主動使用後，沿用共用抽卡演出與翻牌流程。登入面板只顯示券的領取／可用／已使用狀態；領券不抽卡、不增加收藏。

## 程序進場分鏡（#400）

九款 arrival-* 共用 apparition 的配額、跟隨與 motion-lifetime；不要直接把 Stitch 展示頁或固定示意角色塞入遊戲。新款登錄於 entrance-palette 的 gachaOnly 清單，並在 gacha-rarities 設定稀有度；目錄、收藏、抽取與兌換都須有對應驗證。

arrival-effects 只動畫目前玩家的 img，前後 SVG 層負責道具遮擋；所有層在完成、重播、元件卸載、偏好關閉、reduce／hidden／pagehide 取消時移除並還原角色。arrival-svg 重用節點、為每次演出分配 gradient namespace，繪圖最多 60Hz，不快取逐幀影像。畫筆輪廓以角色真圖的有界 alpha 取樣取得，不硬寫示意人物。

EntranceChoices 的 image／name 由設定或收藏父頁帶入目前選用角色；抽卡預覽沿用 EntrancePreview frameless，不加第二張縮圖、展示框或固定角色。

異色的版本選單名稱明示「異色」（如薄荷禮盒異色），完整獎品名稱也只標一次；各版本共用一張卡但持有權獨立。arrival 的 paletteColors 僅替換指定道具色，不以整體濾鏡改變玩家角色或膚色。

異色名稱優先使用符合分鏡與配色的主題（如蝕月金環、紫墨畫境），避免只有顏色或多款共用「異色」泛稱；保留原招式名方便辨識。美術異色的本體材質、能量、輔色及高光分開處理；照片保留原色。更新分鏡或配色時，同步從正式繪圖函式產生相符的抽卡縮圖，維持既有尺寸與快取版本規範。

兌換碼禮包使用共用 UiDialog 顯示實際獎品與券數，重複領取顯示原紀錄，不以成功提示重新抽樣。抽卡券在抽卡機主動使用，按鈕標示用券且顯示餘額；新增獎品沿用共用 catalog 與配裝分類，不另建固定獎品名單。詳見 [兌換碼禮包規格](specs/REWARD-CODE-PACKS-351.md)。

異色不能只用整體換色代替設計：原本雙色且細節單薄的效果，可增加少量分面、刻紋或光線層次；本輪精修每版以三個主色以內為準，原版也可同步補強但保留主題辨識。角色照片不套整層色調；新增細節沿用原動畫 owner、取消與跟隨機制，不增加不必要的粒子、畫布或獨立排程。

特效簡述統一使用短句。進場描述主要畫面與動作，不寫「重現原版」「原版與異色分開持有」或實作方式；招式先寫觸發條件，再寫效果與時間，保留每段／首次、當前／最大生命、機率、百分點、回能上限等必要差異。設定區塊不重複顯示「立即套用」與本機儲存補充。新增異色應同時核對簡述、版本名稱、局部素材配色與縮圖。

新增傳說獎品須接入GachaSpotlight兩句吟唱詞；進場異色沿原款繼承，不漏掉新登錄的gacha-only獎品。完整獎池覆蓋由gacha-chants回歸檢查；預覽沿既有行為直接展示特效，實際抽取才播放前段吟唱。

傳說吟唱開始前透過silence事件釋放本頁翻卡音；配樂沿共用音量、靜音與有界聲道，冷載入最多等三秒，不能套普通短音的一秒期限而漏掉尚在載入的配樂。所有傳說需同時驗證吟唱文字與實際掛載的playEffect呼叫，原版／異色皆涵蓋；收藏預覽與遲到觀戰不補播前段。

RoomInvite支援一般房間與競技場兩種scope，沿同一名單、通知、接受／婉拒及複製連結元件；切換目標或卸載時取消舊請求，舊回應不能覆蓋新房間。競技場收到邀請時不提前加入，不建立普通遊戲seat。私有角色圖的顯示須沿實際所在audience授權；結算保留本場參與者的已選角色，不能用公開所有角色檔案來修補缺圖。

場景角色的分層美術不可使用會命中舊版 `.lobby-avatar span` 名牌或 `.lobby-avatar img` 頭像尺寸的結構。BossPuppet 採專用 div 容器與 SVG image 圖層，名牌保持獨立；新增部位須驗證透明底、無框線、左右朝向、手機尺寸與減少動態模式，並保留實際元件渲染的回歸測試，避免黑框或縮圖尺寸污染。

大廳機器人與Boss分別最多五隻，預告中的Boss也占上限；競技場維持原上限。共用GameCarousel不顯示左右箭頭、目前／總數與拖曳提示列，仍支援拖曳和左右鍵，保留讀屏狀態。依使用者本輪修訂（2026-11-23，#413），主遊戲卡恢復不透明：卡片底使用完整共用surface、封面opacity為1，沿共用carousel token控制；此決策取代先前卡片透視角色的要求。SceneHealth死亡名牌統一為「玩家名稱死了」，長名稱可省略但「死了」不能被截掉。


AttackChoices一般／大招預覽不採sticky；固定的Grid列分配預覽與局部捲動清單，清單使用原生thin scrollbar並預留gutter，外層頁面捲動不能讓預覽覆蓋卡片或捲軸。鍵盤End可抵達清單底部；桌機與手機橫直向都需驗證。


UiHeading可指定tone="artwork"，使用--stitch-artwork-preview-ink供固定深色特效舞台；預設tone="default"保留一般標題字色。抽卡攻擊招式靜態縮圖採artwork，透明底進場縮圖仍採default，避免淺色模式深底黑字。

角色外觀、進場與攻擊的版本卡共用 EffectVariantGroup。選單中的原版只顯示「原版」，異色保留主題名稱，長名稱用 UiField 的 selectedLabel 換行。以卡片原版在抽卡目錄的稀有度由高至低排序，基本墓碑固定在前。UiChoiceCard 的 lockedPreview 提供與播放器相同的 55% 暗化，保留可用的預覽按鈕與版本控制；未取得時獨立停用裝備。

場上與名字外觀預覽共用 SceneNameplate。兌換限定外框沿共用 UiBadge 字體與尺寸，並保留長暱稱、隊伍與狀態顯示。進場演出以角色本體量尺寸，坐騎沿同一演出生命週期顯影。步行軌跡依當前角色及名牌底緣調整位置，遠離遮擋。

純背景的個人化／機器人／Boss 使用 UiDialog 的 outlineColor，沿用已選播放器外框的線色。收藏庫用 FrameChoices 顯示彈幕框和播放器，卡片標題、稀有度與套用狀態各有自己的空間，列高依內容延伸。

### 聊天與試聽外觀（#480）

房間聊天紀錄使用 ChatBarrageFrame 顯示送出當下的彈幕框，保留完整訊息及獨立的作者、時間欄。預設樣式、停用彈幕框和沒有外框的舊訊息沿純文字顯示。大廳對話沿 LobbyVisitor 現有的外框、位置避讓及動態設定。

MediaFrameSurface 共用房間播放器的表面、線條與閱讀對比計算。適用音樂庫／收藏試聽、猜歌片段控制和抽卡語音按鈕外層。選用的是個人播放器風格，原有播放控制、音量偏好和猜歌揭曉時機保留。

MediaFrameSurface 的 choices 變體在同一題組共用一次色彩與邊框取樣。戲精酒吧本輪情境、電波畫家題組、猜歌前奏選項、多數決投票與淘汰賽對決卡、瞎掰王候選題、截碼戰密碼區保留選取環、正解標示和停用語意。房間聊天的彈幕使用隨文字增高的側欄尺寸，遊戲事件沿作者、時間和事件正文顯示。
