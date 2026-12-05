2026-12-03 #457 本機3.39.1最終：307檔後端完整2591過0失敗0略、前端完整444過；最後初始heartbeat前置順序調整後25直接回歸及兩尺寸browser重驗通過。最終首次推播延住時資料519ms／圖片562ms（基準10020／10070）；途中停送約3.5秒備援，角色／彈幕／共享背景均驗。最新3209獨立候選，取代3207；正式公開端點回530，沒有正式資料或部署操作。證據與時間順序見SCENE-APPEARANCE-SYNC-457.md，未PR／CI。

2026-12-01接續#452–#455：被動美術改原身姿態、局部蒸汽／火花／液滴及原鱗片反應，不恢復舊圈圈／刻紋。十三體實際元件合成、五體三階段原生動畫23軌與reduce清理通過。競技場可指定玩家邀請，補獨立房間的私有角色媒體授權及結算圖片保留；真雙玩家60秒PK、離場、重整及再玩一局通過。天元突破兩版本沿共用吟唱；釋放翻卡音與配樂冷載入三秒上限，五首延遲1.6秒原生播放通過。最新完整後端311檔2614過／0敗／1缺FFmpeg略（2217.3秒），前端完整456過，後續音效27／吟唱5複驗；型別、build、UI、預算、格式與release通過。詳[本輪規格](../specs/LOBBY-PICKUPS-BOSS-IDENTITY-452.md)追加；下方2609／450為先前輪次。3188仍未同步，未commit／PR／CI／部署。

2026-12-01 #452候選3.40.0前輪：主大廳五類道具、Boss十倍生命及十三款非招式被動；Stitch R4-A/B與39招精修、漩渦獸定點龍捲／分向掃波。修正空中招式被地面裁切，發射點沿實際SVG動作矩陣，飛行尾跡共用曲線；基多龜三首蓄雷強化R回能抑制至40%。使用者不喜歡的被動圈圈／亮紋疊加層已撤下，保留HUD及機制。球裂與270ms輕拾取音、帳號／共用頭像置中，Boss操控不顯示兌換碼名稱。機器人隨機角色／分隊、收藏／設定留白、UiField隱藏標籤逃逸及三倍換階／碎片近距傷害完成；時之領域1250ms。完整後端309檔2609過／0敗／1缺FFmpeg略，前輪前端450過，後續音效／特效32複驗；真HTTP及兩尺寸原生發射點／HUD／頭像／提示驗證。VM隔離51859，3188未同步；未commit／PR／CI／合併／部署。詳[本輪規格](../specs/LOBBY-PICKUPS-BOSS-IDENTITY-452.md)。


2026-11-28 #447能量HUD最終：前端439項、後端完整307檔2589項全通過，0失敗／0略過（有效FFmpeg）。54顯示狀態及6專注狀態、真Q/E/R蓄力同步通過；3204獨立候選、舊站保留。此完整回歸也覆蓋#449已修正斷言，取代其較早非全綠的交付限制。未PR／CI／部署；詳[Boss操控](../specs/PLAYER-BOSS-CONTROL-447.md)。

2026-11-28 #447補充：操控Boss的三階段皆沿既有R條件，需100蓄力；固定Boss血條下重用SceneEnergy panel，顯示目前／上限與蓄力狀態，本人置頂。前端439過，桌機／直橫手機深淺色54快照狀態＋6專注狀態及真Q/E/R 50→100→0通過。3204獨立候選，既有站保留；完整回歸以[本輪規格](../specs/PLAYER-BOSS-CONTROL-447.md)最新記錄為準。未PR／CI／部署。

2026-11-28 #449：Boss多人壓制與大招強化已接本機3.39.0：傷害1.65、移速1.65、普通空檔0.55／最終0.38；39招及階段覆寫擴大，單線改三線。R額外×1.2並依Boss加裂甲／拉扯／減速／扣能／抑療／回能抑制；保留預警及控制保護。117組多人與安全區、39組大招狀態、54直接相關測試通過，前端438通過；桌機／手機78次真施放與78組原生Canvas、途中關閉／reduce／hidden清理通過。完整回歸以本輪規格最後記錄為準。獨立3203，共用站未更新，未PR／CI／部署；詳[本輪規格](../specs/BOSS-PRESSURE-449.md)。

2026-11-28 #443–#448：收藏庫置中、風格取得提示、兌換結果卡片及券再十連完成；新增野獸前輩碼開放大廳／訓練操控13 Boss，新增機器人預設主動攻擊，增益單列。117組階段／槽及兩尺寸78次實際施放、自然蓄力與多人模型驗證通過；前端438過，完整回退一項5秒啟動逾時後單獨複驗通過，不冒稱全套本輪全綠。3202獨立候選，共用站未更新；詳[Boss操控](../specs/PLAYER-BOSS-CONTROL-447.md)、[增益列](../specs/SCENE-STATUS-ROW-448.md)及[前批UI](../specs/SCENE-FEEDBACK-443-444.md)。

2026-11-28 #443／#444：角色卡片與名稱置中（含原圖透明留白），三款傳說框／播放器已在風格與綜合池。瞬移0.42秒；修正飛行方向鍵409誤判斷線及容量滿時R演出被替換；Boss零血隱藏HUD。真Edge五輪鍵盤飛行完整、八組卡片及兩尺寸HUD／音效通過；完整2564過／0敗／1缺FFmpeg略，最終前端435過，runtime另過。3196隔離候選，共用站未更新；限制與證據見 [本輪規格](../specs/SCENE-FEEDBACK-443-444.md)。未PR／CI／部署。

2026-11-25 #350／#404，候選3.36.1：基於已合併#427的main 351c7af0，另開codex/mobile-flow-second-wind-350-404。Skipper與同玩家Re-Runner使固定骰循環漏判已先紅後綠修正，排定角色名單共用；120組四場模擬加入測試專用熵與操作重播，正式crypto不變。手機等待捷徑置頂且靠左，表單按鈕焦點不讓角色dock浮出攔截，寬→窄關閉兩側避免自動聊天遮罩。先完成兩票手機流程後接#315瞬移0.28→0.40。完整301檔2547過／0敗／1缺ffmpeg略，後續音量25複驗與最終408前端全過；兩尺寸三款入房／就緒／書面／第一次操作、桌機專注／Esc、390／320鍵盤與原生gain驗證通過。型別／build／UI／素材／1389格式／patch release通過。原始#404骰序已遺失，不冒稱重播原失敗；實機OS鍵盤／方向鎖／喇叭未驗。詳[修正與證據](../specs/MOBILE-FLOW-350-SECOND-WIND-404.md)。51857隔離候選，原站保留；未commit／推送／PR／CI／合併／部署，三票維持開啟待正式交付。

2026-11-24 #410發布整合：使用者已同意PR；升為3.36.0並整合main 948ba0e7（#419／#426），保留抽卡／背景、戰鬥反饋、隨機配裝與亂鬥。Boss進場與NPC開場倒數兩個AI限制均保留，戰況展開時HUD收起。下方未發布紀錄為歷史，最終兩輪審查、測試與CI依PR固定SHA紀錄，不將歷史結果算成新head通過。

2026-11-24 #410 PR準備：依使用者指示整理上次#411（e4a7f0fd）後至目前3.34.0候選的最終差異；已備妥work/scene-bosses-410/pr-title.txt、pr-body.txt與檔案／內容指紋清單。範圍為13Boss階段與美術、強度／訓練、橫向與介面、弱網與冷縮圖；既有三段生命／鎖血／祝福不重複算新增。383前端通過；後端2518全套含一舊斷言，修正後8及33複驗通過，缺ffmpeg略1，無未解失敗。13Boss加速流程證據採加強前數值，新強度另由focused驗證。八景匯入他案完成、Figma延後。此步只準備，未commit／push／建PR／CI；正式兩輪審查與最新main核對待發布前完成。

2026-11-24 #410裁切／單屏修正：NPC改實際容器640／360px重排，UiField selectedLabel完整換行仍用原生select，鍵盤ArrowDown／Enter／Tab不會誤新增或儲存；UiDialog before-content讓分頁固定。競技場HUD六個按鈕＋戰況列自然高度，在844×390／740×360／612×360觸控模擬約88px高、無內部捲軸且可實際點擊；320px直向僅相容。383前端全過、型別／build／UI／效能／1372格式通過；此次純前端，後端沿前輪完整與修正複驗。具體證據cut-browser、wrapped-select-keyboard及hud-single-screen；最初HUD開場遮罩未關的截圖不作視覺通過證據，已由後者實際遊戲畫面取代。最新隔離試玩http://127.0.0.1:51851/（123／preview407-123），原站保留，尚未PR／推送／CI／部署。

2026-11-24 #410 Boss強度與機器人格：生命8→12倍（+50%）、傷害+25%、移速+10%，不縮短預警。角色小格獨立配招、五隻上限、移除接續／他人唯讀；雙欄設定與配招、R與進場通欄、選取框留8px。手機以橫向為主要基準，844×390／740×360觸控模擬實測兩區並排、每項44px以上、可完整捲動，直向僅相容檢查。背景模式KDA頂端16px／安全區，與Esc不重疊，正常模式前後y=69不變；四尺寸與深淺色真瀏覽器通過。33直接測試、前端381與KDA相關7項通過；完整2518項為2516過／1舊移速斷言失敗／1缺ffmpeg略，斷言按新基礎修正後8項複驗全過，未解失敗0，去重通過2517，非單次全綠；也補齊上輪漏列的兩項。型別／最新build／UI／格式1372檔及增量／diff／release通過。詳BOSS-STAGE-IMPLEMENTATION-410.md與strength-summary.json。最新隔離試玩http://127.0.0.1:51850/（123／preview407-123），含訓練場；原站保留。未PR／推送／CI／合併／部署。

2026-11-24 #410最新收尾：13款Boss／39招／117階段組合、26張後階段本體、訓練場Boss、共用手機橫向與可拖曳工具列已實裝並通過前輪驗收。新增札基二階Q減速15%／800ms、弱網位置160ms平滑銜接及最多500ms快照年齡補償、冷縮圖等待共享單工編碼。最新前端381全過；90–800ms交替延遲與1100ms斷線實際瀏覽器兩輪通過，最新715個位置樣本最大一般逐幀位移0.724%；13款Boss在真實AI／攻擊時間軸及原始HP下加速時鐘逐隻打穿三階段。桌機與手機各用新DB及空cache首訪三頁圖片稽核均0問題；真HTTP驗證動畫縮圖格數與原圖位元組。前輪分批統計漏列schema12／13，不能作完整全套證據；已由本次strength-full-root.log完整覆蓋並更正。GIF格式斷言改驗新縮圖動畫，浮點比較採1e-9容差，直接受影響30項全過。型別／Vite／格式1372檔／UI／效能／模組／diff／3.34.0 release通過。詳docs/specs/BOSS-STAGE-IMPLEMENTATION-410.md。本輪隔離試玩http://localhost:51845/arena?training=1（帳號123／preview407-123），未重啟原51843／51844。使用者確認八款背景匯入已由其他專案完成，本分支不重複修改；Figma仍延後。實體手機方向鎖與缺ffmpeg限制仍在；未PR／推送／CI／合併／部署。

2026-11-23 #410歷史：原12款階段續作已完成；數量、薩諾斯與測試狀態以2026-11-24最新記錄為準。

2026-11-24 #423／#424：倒數期間暫停NPC AI並取消舊移動目標，PK／團隊／亂鬥回歸通過；瞬移成功播放220ms動漫風氣流滑音，音量×0.22，沿共用聲道與靜音／hidden清理，無新媒體。前端387、音效23及最終後端2,527過／0敗／1缺FFmpeg略；桌機手機模擬原生倒數／恢復、波形輸出、靜音、失敗與延遲確認，房間成功分支尚未獨立實測。3143隔離試玩，保留3142；見[本輪紀錄](../specs/ARENA-COUNTDOWN-TELEPORT-423-424.md)。未PR／CI／部署。

2026-11-24 #421／#422 候選3.35.0：已確認一鍵隨機固定配裝，玩家限已解鎖、普通Q／E與大招R分流，整套單次保存；機器人／訓練先填表再確認。新增競技場多人亂鬥，開局伺服器抽全獎池暫時招式、進場、五種戰鬥型態與共用地圖，離場／結束還原；手機戰況與HUD不重疊。前端387過，後端2,522過／0敗／1缺FFmpeg略；四組配裝、四組亂鬥、60秒結算、兩尺寸圖片量測通過。Boss累計命中另修，漩渦獸桌機／手機雙向反饋實測通過，未逐隻驗Boss；細節及測試順序見[本輪規格](../specs/RANDOM-LOADOUT-BRAWL-421-422.md)。3142隔離試玩，未PR／CI／合併／部署。

2026-11-24 #420 候選3.35.0：依使用者指定「爽快清楚、輕微震動」接共用權威命中反饋，普通／暴擊／大招／格擋分級，僅角色與攻擊層輕震，保留移動、傷害與回能。既有壓縮音源、節流及有界動畫，reduce／hidden／離頁清理。前端382項、正式build／UI／媒體預算、桌機手機深淺色等7組及受擊仍能移動1組通過；圖片稽核兩尺寸皆0問題。完整後端2,517過／0敗／1缺FFmpeg略過，實際pagehide清理通過；實機GPU未驗，未PR／CI／合併／部署，詳[本輪規格](../specs/COMBAT-HIT-FEEDBACK-420.md)。

2026-11-24 #417／#418 使用者續調：抽卡下一次十連含50抽加成時預告第幾張，剩一抽則明示下一抽，機率取當前卡池權重，獨立池計數不變。大廳輪播卡片縮小約10%，文字字級及不透明底保留。前端373過、桌機／手機及深淺色實際驗證；完整回歸及最終build結果見[本輪規格](../specs/GACHA-BONUS-CAROUSEL-417-418.md)。本機候選，未PR／CI／合併／部署。

2026-11-24 #407／#416 最新候選3.34.0：八款Stitch靜態背景已接入抽卡與碎片兌換，傳說火星／戰場精修及獨立吟唱；此筆取代八景僅為候選未入池的舊進度。招式與進場卡面改用正式特效，沒有截圖卡面；總覽最多一套播放，偏好／離頁／關閉會停止。完整後端2516過／0敗／1缺ffmpeg略，前端372過；實際元件28情境、背景35情境、兩款吟唱8情境及正式十連流程通過。桌機／Edge手機模擬，未驗實機GPU，Figma延後。詳[背景規格](../specs/STATIC-BACKGROUNDS-407-IMPLEMENTATION.md)與[卡面規格](../specs/GACHA-LIVE-CARDS-416.md)。本機驗收，未PR／CI／合併／部署。

2026-11-15 #410續作：全80進場上限1.5秒；玩家招式對Boss適配、最終免控／爆衝循環、彩虹熊隨機五隻與附身扣能。大廳機器人／Boss各5隻、純背景半透明分區HUD、輪播簡化與透視、死亡名稱加死了；WARNING改使用者Megaman X4音檔。完整回歸初跑2497過／3素材相關失敗／1略，素材凍結後對應複驗全過；前端366、型別／建置／格式／UI／效能及桌機手機深淺色通過，細節與限制見[階段規格](../specs/BOSS-STAGE-DESIGN-410.md)末節。Boss各自階段新招與外觀仍提案；51843已更新，未PR／推送／CI／合併／部署。

2026-11-13 #407：使用者確認主大廳與所有遊戲房間全部固定靜態；移除背景動畫排程／閒置監聽／動態開關及舊偏好API，保留角色招式與顯示選項。Stitch八景SVG候選已保存，火星R2改宇宙天空與立體撞擊坑，其他七景保留R1；尚未加入正式獎池，Figma延後。2451 root過／1缺ffmpeg略、前端347過；詳docs/design/candidates/407/README.md。未PR／CI／合併／部署。

2026-11-13 #405 三天登入進度條已補：LoginRewards沿用七天login-reward-progress，value=Math.min(visits,3)、max=3，可及性標籤獨立。123真實2天登入在正式對話框驗收2／3與三分之二黃色，保留七天2／7。追加UI後前端347、型別／Vite／格式／UI／素材效能／release過；同一286檔完整root於本輪完成2451過／0敗／1缺ffmpeg略（622秒），root檔及伺服器無新改，詳LOGIN-THREE-DAY-PROGRESS-405。51842已更新，未PR／CI／合併／部署。

2026-11-13 #403 後段配色續修：異色微型飛彈的後段亮條、顆粒與尾焰仍是暖橘，已改紫藍accent #a6a0ef／core #dfe7ff；保留冰青裝甲與深藍中軸、原版銅金及所有幾何／玩法。異色兩張縮圖重匯，正式設定E重播與Q原版／E異色配裝確認；51842已更新。相關繪圖35項、前端347及完整affected286檔2451過／0敗／1缺ffmpeg略（622秒）；型別／Vite／格式／UI／素材效能／minor release通過，證據work/missile-violet。未PR／CI／合併／部署。

2026-11-13 #400／#403 最新續調：三組新傳說吟唱已授權接入，抬棺舞改為「黑人抬轎，鼓點開路。／今夜不送別，只迎我登場」。全獎池70項皆有兩句，新增完整lookup／異色繼承回歸，六版受控吟唱畫面核對。飛彈原版加寬銅金分節箭身，異色改長深藍中軸、冰青分段裝甲與中心光脊，四張縮圖更新。前端347、型別／build／格式／UI／素材效能／minor release通過，最新完整affected回退286檔2451過／0敗／1缺ffmpeg略（561秒），證據work/missile-shafts/root.log；不沿用前輪root。51842試玩已更新，123的Q原版、E異色；未PR／CI／合併／部署。

2026-11-13 #400／#403 續修：40款進場異色簡述改畫面短句，移除持有權／重現原版補充；設定頁重複註記刪除，招式統一當前能量。地爆天星殷月星封改紅黑紫、伸縮自在的愛琥光繫心沿青眼異色的琥珀／古銅／冰青；微型飛彈原版銅金、異色冰青，八張縮圖同步。兩款進場110%清場及正式設定新版名稱／簡述驗收；345前端、型別、build、UI、效能、格式、minor release通過；最新完整affected回退286檔2451過／0敗／1缺ffmpeg略（552秒），結果以work/copy-palette/root.log為準；既有#404偶發模擬問題仍獨立追蹤。傳說70項有64項吟唱，新三款與異色6項缺詞；已設計三組草案，未套用。51842試玩站已更新，未PR／CI／合併／部署。

2026-11-13 #403／#400 護盾與冰輪丸續修：六角能量護盾兩版加透明蜂巢面、前後邊框厚度、沿邊流光及電路／葉脈刻紋；19格、三主色，沿原2秒防護顯示與readAnchor跟隨，不改玩法。冰輪丸兩版加分面冰羽、冰花與結晶尾部，沿原6120ms及清場owner；八張縮圖更新。前端345過及型別／Vite／格式／UI／素材效能預算通過，前輪root中斷不算通過；最新全套2450過／1項Second Wind模擬失敗／1缺ffmpeg略，該檔單獨5項複驗過，#404追蹤不穩定；不冒稱整套全綠。詳兩份最新spec。51842隔離站已更新，123可配裝四版，兌換碼未消耗；未PR／CI／合併／部署。

2026-11-13 #400 三款進場續修：王之財寶七座寶庫及三種金屬武器；青眼白龍依官方卡圖改刀刃頭冠／頰刺／獠牙／分節頸甲與厚實鉤爪；天罰閃電移除矩形底色，改錯時分叉雷擊。原版與異色共六版，各三主色內；十二張縮圖已重匯，試玩123可配裝六版。前端343項及完整affected286檔2451過／0敗／1缺ffmpeg略（722.1秒）；型別／Vite／UI／格式／效能預算通過。最終證據見進場巡檢最新節；初跑因卡圖需求追加中斷，不當成通過。Figma延後，未PR／CI／合併／部署。

2026-11-12 #400 進場異色命名：28個舊色名改主題名（鎏葉花宴、銅刻時停、薄荷繫心等），保留新九款與剛精修三款；40個版本名無重複。設定與收藏各40個版本選項、獎池與預覽名稱已在瀏覽器核對。剝除label／styleLabel後與改前資料完全相同；不改ID、配色或持有權。目錄／分組／禮包相關11項及型別／建置通過，完整affected286檔2451過／0敗／1缺ffmpeg略，最新結果見進場巡檢文件。本機51842已更新，未PR／CI／部署。

2026-11-12 #403／#400 續修：三款科技異色新增裝甲／晶面／離子尾，宅宅吞兩版加跟隨頭部的導流弧；完成40原版＋40異色受控分鏡巡檢，修掉粒子異色染到角色。使用者再確認原版陽春也可修，本輪完成煙渦／火花／裂縫共六版，三主色內且有不同紋理。最新固定素材全套 affected 回退跑286檔，2451過／0敗／1缺ffmpeg略過（1090.1秒），前端341過；型別、Vite、格式、UI、效能及minor release通過。共用美術準則已更新；本機51842，未PR／CI／合併／部署。

2026-11-12 #403：六款指定攻擊異色分材質／能量／輔色精修，保留照片、原版與玩法；46 個版本改主題名稱，六款異色共十二張縮圖重新從正式 renderer 匯出。最終完整 affected 2451 過／0 敗／1 缺 ffmpeg 略、前端 338 過；完整測試及 viewport 限制見 [本批規格](../specs/ATTACK-ALTERNATES-403.md)。本機 51842，未 PR／CI／合併／部署。

2026-11-12 #400／#351 最新：3.32.0 候選包含九款進場與九款獨立異色，版本名稱明示異色；作者／新手碼改 300／100 抽券與各五類隨機獎品，通知列實際內容，作者保留戰鬥加成且新版不授予全背景。完整 affected 2450 過／0 敗／1 缺 ffmpeg 略、前端 336 過；純名稱最後修改另跑目錄／分組 4 項、型別與建置。真角色分鏡與驗收界線見 [九款規格](../specs/NINE-STITCH-ENTRANCES-400.md)，扣券／冪等與通知驗收見 [禮包規格](../specs/REWARD-CODE-PACKS-351.md)。最新本機 51842，主測試碼未領。Figma 延後；未 PR／CI／合併／部署。

2026-11-06 #345 配色複修已接入本機候選。虛式用深淺赤焰融合，多色招式保留部位間的色彩對比，半月劍氣原版顯示藍色。驗證範圍見 [動畫記憶](ANIMATION.md)。

2026-11-06 #345 異色層次複查：比對 29 組攻擊、31 組進場。全層調色會合併有不同用途的色相，代表案例與待確認方向見 [動畫記憶](ANIMATION.md)。

2026-11-06 #345 使用者補充：收藏與設定將同款原版、異色放在同一張卡，配裝選單依招式分組。各版本分開持有、兌換與配裝。驗證範圍見 [程式記憶](PROGRAMMER.md)。

2026-11-05 #345：候選 3.20.0 補齊 21 款攻擊／31 款進場異色，依確認各自加入抽卡和碎片兌換。實作與逐款播放證據見 [動畫記憶](ANIMATION.md) 和 [程式記憶](PROGRAMMER.md)。

2026-11-05 #319／#327合併發布準備：依使用者要求一起PR，基於main 3f21bc48，分支codex/lobby-preferences-319-327，候選3.18.0；移植導覽授權入口並保留本機背景開關，不帶入舊arena玩法。整合產品12f4b5ff完整2221過／0敗／1缺ffmpeg略、前端273、導覽八組／背景四組與冷載reduce通過；兩個分開審查回合無待修項。最終head及限制見[整合紀錄](../LOBBY-PREFERENCES-319-327-PROGRESS.md)。新PR仍待具體發布確認，未CI／Ready／合併／部署。

2026-11-05 #319：基於main 3f21bc48的獨立候選3.18.0，在原大廳背景設定新增本機顯示開關；靜態／動畫一併隱藏，角色操作保留，共用背景與冷卻不變。雙帳號1920／390深淺色四組及隱藏期間換背景、重整／重入通過；前端273、store5、型別／建置／UI／媒體／格式通過；完整重跑2221過／0敗／1缺ffmpeg略過，首輪運動員失敗紀錄保留。完整測試及限制見[本次證據](../specs/LOBBY-BACKGROUND-VISIBILITY-319.md)。#327修改留在原worktree；未PR／推送／部署。

2026-10-27 #311 跨版本實測已接續完成：3.6.0／3.7.0／3.8.0／3.9.0／3.11.1各三輪，共15輪十人特效，詳[近期版本比較](../specs/PERFORMANCE-BENCHMARK-HISTORY-311.md)；此筆取代先前只有單版基準的進度。

2026-10-27 #311 多人效能基準：十人特效、client／server資源與流量、報告比較及來源變動失效規則見[工具說明](../PERFORMANCE-BENCHMARK.md)；固定3.11.1三輪實測與限制見[本批紀錄](../specs/PERFORMANCE-BENCHMARK-311.md)。

2026-10-27 #310候選3.11.1：設定頁與大廳共用vue-site-shell／透明頁首，桌機24px邊距與帳號hover固定；設定內容仍留原容器。後端2094／前端232通過，最終build 7視窗／指標×深淺色14組逐頁幾何／外觀一致、主內容還原原容器前後等尺寸，選單／分類／暱稱持久化通過。證據與初期hover／429測試修訂見[本批紀錄](../specs/SETTINGS-HEADER-310.md)。使用者已於2026-10-27回覆「可以pr了」，本次PR #312兩輪審查完成；最終head CI與合併結果以PR為準，未部署。

2026-10-27 #301候選3.11.0：使用者澄清手機場景操作，新增共用可收合攻擊一／二、瞬移、四向控制，包含大廳／休憩及13款遊戲；鍵盤共用鎖與冷卻。實際驗收發現並修正room store自動附加遊戲版本欄位造成room-space嚴格驗證拒絕，保留遊戲指令版本防護。後端2094、前端232及固定build雙玩家矩陣／focused通過，實機手機未驗；證據與初期失敗界線見[本批紀錄](../specs/MOBILE-SCENE-CONTROLS-301.md)。使用者已於2026-10-27明確要求「幫我pr」，本次PR #309兩輪審查完成；最終head CI與合併狀態以PR為準，未部署。

2026-10-27 #305候選3.9.1：使用者確認桌機左右預設展開、手機維持收合；修正GameRoomPage與RoomSceneLayout兩層Boolean預設，保留手動／單側抽屜行為。驗證以[本批紀錄](../specs/DEFAULT-OPEN-PANELS-305.md)為準，使用者已回覆「可以」授權本批PR；兩輪審查／最終head CI及合併狀態以PR為準，未部署。

2026-10-26 #297使用者最新修訂：近期互動只在聊天室顯示，已移除浮動提示／頁首入口／獨立視窗；原聊天室依時間混排操作及聊天，保留姓名／公開對象／郎中圖像，去重、未讀及換房隔離。前端220與三帳號實際聊天流程通過；使用者已回覆「可以處理」，進入PR #303修訂版兩輪審查／最終CI，不沿用舊CI；結果以PR為準。詳[最新修訂](../specs/INTERACTIONS-TUTORIALS-297-299.md#使用者修訂互動僅顯示於聊天室2026-10-26)，未部署。

2026-10-26 #297／#299候選3.9.0：公開操作姓名／動作提示與近期互動、十三桌遊及股市手動／自動教學。桌遊採獨立真引擎與 scoped transport，畫猜為簡化筆刷，雷霆保留原完整章節；教學不寫正式分數／成就。14款瀏覽器流程及後端2053通過，最新驗證與界線見[本批紀錄](../specs/INTERACTIONS-TUTORIALS-297-299.md)。使用者本機開啟82f3210隔離版後，已於同日回覆「ok 幫我pr」授權本批 PR；審查／CI／合併狀態以 GitHub 為準，未部署。

2026-10-26 永久交付偏好：建立 PR（含 Draft）前先詢問使用者並取得本次明確同意；驗收通過不等於開 PR 授權。開始工作時必讀 [AGENTS 永久規則](../../AGENTS.md#建立-pr-前的確認永久規則)及[共用偏好](MEMORY-LEDGER.md)。

2026-10-26 #298 代理驗收完成：八個獨立真人類型帳號連線完成極簡八輪、霧港六幕及撲克七席開局／第八席中途入房與下一手；第九席拒絕、重載、私牌及籌碼守恆通過。補正320px暱稱／籌碼擠出，380px以下七八席改單欄；七／八席多尺寸與內部溢出複驗通過。不是八位真人實測，未合併／部署。見[操作證據](../specs/EIGHT-PLAYER-GAMES-298.md#2026-10-26-代理操作驗收)。

2026-10-26 #298：候選3.7.0將極簡畫家／霧港跑團／德州撲克擴至8人，含引擎、房間／AI容量、前端契約與七八席撲克牌桌。後端2030與前端189通過；最終手機定位及瀏覽器證據見[本批紀錄](../specs/EIGHT-PLAYER-GAMES-298.md)。霧港仍六幕、最多兩人協助，不保證八席全輪領隊；待人工驗收，未合併／部署。

2026-10-25 最新 #227 UI：頭像＋hover玩家ID、積分／擲骰群組、兩欄剩餘跑者、標題順序與規則問號、Twist整合、能力區預設收合及純事件紀錄，取代先前對應UI決策；同批3.3.0，未決規則只留issue不代表已核定。詳 [本輪回饋](../specs/SECOND-WIND-UI-20261025-227.md)，未部署。

2026-10-25 最新：#226／#227 接續整合 main 4d9bc79（3.2.0），保留移除歷史、管理員與 Document PiP。#227 依新留言補 CMYK 初代36角色，提供 Second Wind36／初代36／混合72，候選3.3.0；取代先前2.47.0候選。來源、未決裁定與驗證見 [本輪紀錄](../specs/SECOND-WIND-BASE-227.md)。未部署。

2026-10-25 最新：CEO／運動員接續整合main 4982cf8（含先前ESM／新全螢幕與背景／場景戰鬥／回呼保存，以及媒體自動開窗），候選改2.47.0。兩次抓取的文字衝突與兩款入口相容處理、驗證及限制見[本輪整合](../specs/NEW-GAMES-MAIN-20261025.md)。取代先前2.46.0候選，未部署。

2026-10-24 最新：大廳CEO／運動員改共用Stitch施工圖，遊戲內原版圖保留，見[來源與驗證](../specs/LOBBY-CONSTRUCTION-226-227.md)。取代下文大廳圖片仍保留的狀態，未部署。

2026-10-24 最新：CEO／運動員整合 main b7e62ef 的共用人物場景、收合側欄、手機抽屜與背景檢視，候選改為 2.44.0，保留原功能／圖片。兩款完整流程與場景操作、證據及未決項目見 [本批接入](../specs/NEW-GAMES-SCENES-226-227.md)。取代先前 2.43.0 候選版號，未部署。

2026-10-24 運動員原版視覺候選：36 角色／13 Twist／兩張賽道、共 91 份 WebP 已接入等待、選角、棋盤、隊伍與結算；圖片來源、驗證及仍待動畫等限制見 [#227 最新節](../specs/SECOND-WIND-227.md)。Figma 暫放，未部署。

2026-10-23 新增／修改特效與媒體必讀[效能契約](../specs/EFFECTS-PERFORMANCE.md)，包含壓縮、快取、預載、動態取消、容量／並行上限與CI／瀏覽器證據；最新候選實作見PROGRAMMER。

2026-10-24：運動員依使用者要求接在 CEO 基底，兩款整合隔離試玩站；四場能力競速、Vue 與核准測試獎分之現況／限制見 [#227 進度](../specs/SECOND-WIND-227.md) 最新一節，取代先前只有規則核心的現況。未人工驗收／PR／部署。


# Agent 長期記憶索引

2026-10-27 #269／#295整合候選3.12.0：獨立分支保留main 7696eff的手機操作、教學及圖片快取；使用者確認右下授權與KDA／HP。多人分段、24款本體進場、新手隨機獎勵與最新定身／禁回復均在本機驗證；修正共用手機攻擊冷卻為1.6秒。後端2152過／1缺ffmpeg略、前端251過，桌機／手機瀏覽器範圍與未驗限制見[本輪整合紀錄](../specs/SCENE-REVISIONS-PR-269.md)。發布前仍待本次具體確認，沒有新PR／CI／合併或部署。

2026-10-24 新遊戲：CEO #226 已標進行中並實作規則、使用者授權的暫用牌庫及開發開關內 HTTP；運動員 #227 排後，已確認 Second Wind 原版。CEO 設計仍待核稿與 Figma 額度恢復，不是完整多人 UI 或人工驗收版；未決事項均記原 Issue，見 [兩遊戲規格](../specs/NEW-GAMES-226-227.md) 及 PROGRAMMER。

2026-10-23 R6共用介面候選：字體、提示、選擇卡、標題與清單契約見 [共用UI元件](../UI-COMPONENTS.md)；程式責任與布局注意事項見 [PROGRAMMER](PROGRAMMER.md)。

2026-10-20郎中圖像保留：藥材／特效藥效果接共用圖像元件，完整規則按需查看。使用者指定後續任何人修改都不得覆寫，除非特別要求；主與郎中目錄AGENTS已有規則，詳[圖像契約](../QUACKS-VISUAL-RULES.md)。未推送。

2026-10-20：已在本機整合 main PR #144～#146（5d9db49），保留本機題庫／原生音檔、同頻淘汰賽、成就及表情功能，改接最新 Vue／郎中／撲克／雷霆介面。全套2494通過、型別與建置通過，桌機／390px及實際操作範圍見 [整合紀錄](../MAIN-INTEGRATION-20261020.md)。兩份 stash 保留，未推送／PR／部署。

2026-10-19候選2.17.1：Vue／TypeScript／SCSS／Pinia／Vite 已接入十七份文件與畫猜／猜歌／極簡／瞎掰四款遊戲候選；大廳及部分實際遊戲流程已驗，其餘頁面、七款遊戲及完整 UI 驗收仍待完成，最新證據與限制見 [Vue 前端遷移](../refactors/VUE-FRONTEND.md)。

2026-10-18 最新續作：曲庫 555 首、188 主署名（合作歸戶），華語／台語177為最多；一般382、殘酷144、情境416、同頻歌曲554。兩種淘汰賽各完成原生瀏覽器16強15場，修復等待室／SVG MIME／手機跳轉／終局控制；完整2436、後續公開metadata／格式更新後focused46通過。YouTube個別嵌入及逐首切點仍有限制。[最新驗收](../CONTINUATION-ACCEPTANCE-20261018.md)取代下方較舊歌曲數量，不代表已發布。
2026-10-18歌曲最新：七個使用者連結合計新增7、移除華夏，共486，同頻485；取代下方483及480統計。最終相關28通過，第一批4首後full2428通過，後續3首未重跑全套。[來源與驗證](../MUSIC-REQUESTED-ARTISTS-20261018.md)。

2026-10-18最新使用者連結補充：新增4首並移除GAI〈華夏〉，共483首，同頻猜歌482；華語122、日語163、英文108、韓國53、短影音19、古典18。此數量取代前筆480／479，詳 [指定歌手清單](../MUSIC-REQUESTED-ARTISTS-20261018.md)。相關28/28通過，完整測試進行中，未發布。

2026-10-18歌曲最新增量：指定35位歌手／樂團再增172首，共480；同頻猜歌479。相關27、完整2427通過，逐首實播／副歌起點仍待校正，未發布。接手讀 [指定歌手擴充](../MUSIC-REQUESTED-ARTISTS-20261018.md) 及 [題庫統計](../QUESTION-BANK-COUNTS-20261018.md)；取代較早308首統計。

2026-10-16候選2.14.1：整合最新main f17ea43（共用架構、RoomChrome／聊天／手機與設計規範），保留本聊天功能；大廳與郎中候場依100%視窗配置，已放藥材格不再建立底下數字。Windows完整2301／2301、123受影響項、Edge20頁矩陣／48次選卡、十一款管理與媒體、雙席途中筆跡／ACK／SSE／倒數／換輪及郎中一輪通過。詳[本批紀錄](../specs/DEFAULT-LAYOUT-FIT.md)。本機3023獨立試玩、舊桌保留；真YT／實機觸控與九輪未新增驗收，未推送／新PR／部署。


2026-10-15本機候選2.12.1：換用最新要拚!.mp3；烏鴉頭骨等效果翻看／選擇無抽藥語音，連抽不積壓。完整2276與雙人藍2／連點、八人爆炸原生驗收通過；詳細[本批證據](../specs/QUACKS-DRAW-VOICE-ONCE.md)。3020另開試玩、舊桌保留，未推送／PR／部署。

2026-10-15本機候選2.12.0：郎中八人加大桌、640ms要拚尾音與延後爆鍋、金邊占卜卡；已整合main2d53f00新增彈幕框。完整2273／2273、Edge八席1280／390及原生音效時序通過，3019另建試玩，舊牌局保留。詳細範圍與限制見[本批驗收](../specs/QUACKS-PACING-EIGHT-PLAYERS.md)。未推送／PR／部署。

2026-10-15／2.9.0：新增 Stitch 20 款動態彈幕框與收藏庫分頁，保留原 4 款；靜態模板、框飾動畫與文字分離，沿用白名單事件及本地選框偏好。20 款隔離雙席傳送、現行整合服務代表款及聊天表單、1440／390／320px 選框與收藏庫、長文字／關閉框飾尺寸及減少動態設定已觀察。無測試套件、實體手機、全遊戲階段或 FPS 結論。詳 [設計、實作與驗收](../BARRAGE-STITCH-20.md)。

2026-10-15 架構 PR 驗證（2.8.1）：取代本批候選「套件未執行」的狀態。Linux Node v22.22.1 完整 `npm test` 2229/2229 通過，無失敗、取消或略過；設定保存競態新增 6 項，共用實體操作元件驗房主／容量／階段／pending／焦點／跨房間回應。修正測試 fixture 接線及過時 DOM 斷言，保留畫布像素／中途筆跡與協定斷言；復原測試等待 renderer，不等待刻意未回覆的筆畫 HTTP。67 個變更 JS 語法、CSS ownership、11 頁載入順序、patch release check 與 staged diff check 通過。瀏覽器證據沿用同日實作驗收，沒有新增九回合／實機觸控結論。詳 [UI 架構與驗收](../refactors/UI-ARCHITECTURE.md)。

2026-10-15 前端 UI 階層：以畫猜／郎中為基準，RoomUI 單次分派 snapshot；RoomLayout／DrawingLayout 集中 host 位置與畫板幾何，移除 primitives→Template 反向依賴及 Stitch 全 body 版面觀察；全遊戲房間操作改明確 adapter，設定保存失敗阻止開局。CSS 分成 tokens／skin／composition 與郎中 theme／layout，122 處等值 token；72 組真 Chromium 前後比較 computedStyle 一致。測試站已驗畫猜持筆／ACK／SSE／換輪／結束再玩及設定失敗恢復、郎中一回合採購／女巫、其餘九款房主／訪客／滿員／開局防重；pageerror 皆空。套件未執行，無完整九回合／實機觸控結論。詳 [UI 架構與驗收](../refactors/UI-ARCHITECTURE.md)。


2026-10-15 架構 2／3／4：郎中改用具名槽位、單次採購呈現、直接女巫動作與穩定焦點 key；房間玩家／AI／timer 共用 transitions，保留歷史失敗可離席與清理；畫猜 session 集中 canonical／draft／quota／ACK／reset／renderer。測試站真 Chromium 已驗一回合郎中買退與女巫、雙席持筆／ACK／SSE／reset、undo／clear／重連／換輪／倒數、桌機與390／320；隔離 HTTP 驗 kick 確認／禁重入及歷史 quota 失敗離席。套件測試未執行，語法及 diff check 通過；無九回合／實機觸控／全遊戲結論。詳 [實作與驗收](../refactors/ARCHITECTURE-234.md)。

2026-10-15 郎中房間操作 module：基於 cf80116，新增明確 read/run seam，郎中移除隱藏開始／準備按鈕及代理 click；共用 module 管理 pending、AI 名單槽與焦點，其他遊戲保留舊接線。設定保存失敗與一般操作錯誤分開，避免後者阻塞開始。測試站 Chromium 已驗設定失敗恢復、連點防重、房主／非房主、1440／390／320尺寸穩定、結束重載再開局與撲克相容；未執行測試套件，無實機觸控／九回合／全遊戲結論。詳 [接線契約與驗收](../refactors/ROOM-ACTIONS-ADAPTER.md)。

2026-10-15 整合分支測試修復：首次 Linux `npm test` 為 2091/2209、118 失敗；原因集中於測試 DOM 與畫布 fixture 未跟上 `createDrawingRenderer`、`document.body.dataset`、`CustomEvent` 及共用房間操作。修復後 Linux 完整 2210/2210，另有畫猜 185/185 與三倍像素畫布專項。只改測試與記憶文件，未改產品程式；本輪未作新增實機、PR 或正式部署驗收。詳 [程式架構記錄](PROGRAMMER.md)。

2026-10-15 候選 2.7.0：郎中 Stitch 與畫猜以同一等待室／聊天室元件整合；採購以圖片、價格與勾選呈現，保留購買取消、最新原生控制器及原音檔。五席、第一輪實際買退、主鍋／放大提示、1280及390／320採購與有限畫猜開局／筆跡已觀察；未新增完整九輪、實機手機或聽感結論。詳 [本輪整合與驗收](../STITCH-QUACKS-INTEGRATION.md)。

2026-10-14 畫猜高解析度候選：1536 × 768 向量重繪、固定座標契約與有限双席／桌機／390px 實際操作；完整 Figma flow 匯入仍待。已驗與未驗見 [本輪證據](../DRAW-HIGH-RES-PROGRESS.md)。

2026-10-14／2.5.0：Stitch 全操作補齊及原玩法文字，新增 PNG／ZIP、三分頁表情、角色快捷編輯、個人取消收藏及真實結算摘要。桌機／390px、途中筆跡與確認、亮暗及實際操作範圍見 [本輪驗收](../STITCH-UI-IMPLEMENTATION.md)，元件責任見 [模板契約](../specs/SHARED-GAME-TEMPLATE.md)。下方 2.4.1 的工具／動態描述為歷史。

2026-10-13使用者取代PR113診斷方案，指定台北23:59起30分鐘夜間重試與結算，不要診斷入口。候選2.2.0整合main a54a6b9；跨午夜固定目標日、持久七時槽、次晚回補舊exhausted，來源核對／ledger保留。詳[夜間重試](../specs/MARKET-NIGHT-RETRY.md)，未部署或驗正式主機夜間排程。

2026-10-10 音效秒數補驗：10／30／60 秒真實時間瀏覽器各取得 5→1 原生 playing，320ms、25% 音量、零錯誤／重播；隔離靜音及提前 ready 也通過。56 focused，未改 runtime／重跑全套；取代前筆『無原生 playing 證據』，喇叭主觀聽感仍未驗。詳細 [三種秒數證據](../BLUFF-KING-PROGRESS.md)，沒有 PR／部署／永久偏好更新。

2026-10-10 瞎掰王候選 1.28.0：隨機首位想想、按座位輪替每人一次；最後 5→1 秒重用 320ms turn 音，roundId＋秒數去重，沿用音效偏好、首載／hidden／斷線／BFCache 不補播。50 focused、Windows 完整 2000 通過；原生計分與輪替、0 秒完成，無喇叭聽感／playing 事件結論。測試音效暫開後恢復原偏好。詳 [驗證與限制](../BLUFF-KING-PROGRESS.md)，未發布 PR／部署。

2026-10-09 #93 共用配色候選：通用 widget 選取分頁／欄位錯誤有已重現的夜間對比缺口，已成對映射主題 tokens，另補中性裸按鈕與 opt-in 內容／紙卡；電話畫猜回顧採用。瀏覽器真 CSS fixture 日夜21樣本至少5.57:1，390px 無溢出，未驗全站及他人本機 `/bluff`。接手讀 [配色契約](../specs/SHARED-THEME-CONTRAST.md)；PR／測試狀態以 issue #93 的最新留言為準，未合併／部署。

2026-10-09 增量：#86 已按使用者授權合main 1fb45d5，雙平台CI success、未部署，取代下方#81/#83候選未合併現況，未驗不變。#87/#88候選1.27.0已做結算設定／可見小播放器續播；Windows完整1,975、focused124，有限原生一題結束與同iframe新增待播通過；[證據／限制](../ROOM-CONTROLS-87-88-PROGRESS.md)。每輪途中與推送／交付前仍需fetch main。

2026-10-09 最新增量：#85 傳情畫意已按使用者授權合 main `0d1f16d`，雙平台 CI success，未部署，取代下方 #80 Draft 現況，待驗不變。#59／#80 已在 issue 留已完成／未完成摘要。#81／#83 v1.26.0 候選實作，Windows 全套 1,967；使用者選傳統／古典旋律種子題，極簡以直線／圓與伺服器計數。詳 [證據／限制](../PARTY-GAMES-81-83-PROGRESS.md)。每輪開發途中及推送／交付前必須再次 fetch main，不沿用舊遠端狀態。

2026-10-09 增量：#84 跑團初版按使用者授權合 main `6785f35`，最新雙平台 CI success，未部署；取代下方 #59 未合併現況，待驗不變。#80 傳情畫意 v1.25.0 候選已實作，Windows 全套 1,951、有限四席工具傳遞／歷史驗收，保持 Draft。題庫生活／奇想各 20 原創情境，與畫猜分開；[本批證據與限制](../TELEPHONE-FIRST-EDITION-PROGRESS.md)。獨立遊戲版號仍只是本輪建議。

2026-10-09 #59：使用者選擇免 token 初版；v1.24.0 候選霧港跑團已實作，Windows Node22 全套 1,932/1,932，隔離瀏覽器走完六幕與歷史。真人樂趣、手機／觸控及完整可及性待驗，未合併／部署；現況與限制見 [本批驗收](../TRPG-FIRST-EDITION-PROGRESS.md)、[設計](../specs/TRPG-FIRST-EDITION.md)。本筆僅更新 #59，不改前批發布紀錄。

2026-10-09 驗收增量（base 2a5a197、受驗 head d610186）：Draft PR #82 已建立，CI run 37879539800 的 Linux／Windows Node22 jobs 均 success；本地 app/runtime/controller focused 41/41。內建瀏覽器完成有限兩席畫猜同步／倒數／返回及賽跑擲骰／三步移動鎖／返回／教學切章重試。手機 viewport 設定未生效，仍1280×720，不能算手機驗收；Chrome fallback 因工具無法可靠辨識網址而中止。使用者明確回覆沒有觸控設備，真實觸控與旋轉先記待驗，未豁免門檻。詳細矩陣見 [本地驗收](../refactors/BATCH-70-79-LOCAL-ACCEPTANCE.md)。本筆取代先前「沒有PR／CI／真瀏覽器操作」現況；完整UI矩陣與最終兩輪審查仍未完成，保持Draft／HOLD。

2026-10-09 本地接手：bundle SHA256、完整歷史、HEAD f5080e4904d004affd78ac9fd5aa53c5682dae2f、tree 4742535214385d144ed680c8a28703f3875a4773 與 base 2a5a197094c254d4a16cdec682d441af31692c76 已核對。遠端 main 仍等於此 base。使用者授權匯入、設定及推送新分支 codex/refactor-70-79-20261009。Windows 隔離 Node 22.23.3／npm 10.9.9 原生 networkInterfaces 正常，npm test 1916/1916、fail/skip/cancel 0、exit 0；npm ci、patch release check、教學來源及 diff check 通過。Node 26.2.0／npm 11.13.0 診斷全套 1915/1916、exit 1，schema 3 restore 測試 HTTP fetch 遇 bad port；根因未確認，不視為通過。測試僅用合成／隔離資料。本輪未執行真瀏覽器矩陣、遠端 CI、PR、tag、main 合併或部署；HOLD 保留，Node22 通過不取代 UI 驗收。

2026-10-08最新正式 **v1.16.0／8a9cbfd**：成就收藏分組、13枚徽章與正常回合單位持久化已發布，卡片以高亮區分取得狀態。Windows／Linux各1,518項通過，背景Chrome與三款正式回合驗證、資料保留及限制見 [成就單位進度](../ACHIEVEMENTS-UNIT-PROGRESS.md)。永久勝場、跨程序outbox與畫猜局內合併提示仍待；下方版本摘要屬歷史。

2026-10-08最新正式 **v1.15.1／c1e59d4**：使用者要求先撤回不一致的局部手繪風格，已恢復原大廳及四房標題外觀；保留v1.15彈幕框與既有功能，SVG/credits僅歷史留存。双平台各1,432、公開27資源、原生首頁／四房waiting通過，9帳戶allfields及21non-session表/BLOB保留；詳細source/部署SIGTERM逾時與proxy drain/不可覆寫receipt修正/備份/有限native/own cleanup見 [還原進度](../UI-STYLE-ROLLBACK-PROGRESS.md)。下面手繪與候選狀態屬歷史；後續局部美化须驗整體一致性，不由素材研究直接推定成熟全站方案。沒有新PR/push。

2026-10-08使用者回饋：局部手繪畫風造成網站整体不一致，先撤回手繪主題。候選 **v1.15.1／c1e59d4**恢復大廳及四房導入前的外觀，v1.15彈幕框及既有WebGL/共看/排版功能保留；素材與授權只作歷史留存。後續變更須以大廳、房間、設定、其他頁面的整體一致性評估，不把素材研究或局部preview當成全站成熟方案。Windows1,432／有限native與正式結果以 [還原進度](../UI-STYLE-ROLLBACK-PROGRESS.md)最新節為準；下面v1.14.2的「正在使用手繪」是歷史。

2026-10-08最新正式 **v1.15.0／f4cbdfa**：彈幕框Stage A發布，雙平台完整各1,432、公開25資源與五款三席frame/avatars通過。PNG上傳收藏／成就與勝場ledger仍缺；完整source/首輪Linux暫存I/O失敗與重跑/備份/native scope/9帳戶及21non-session表保留/own cleanup見 [最終進度](../BARRAGE-FRAMES-PROGRESS.md)與 [backlog](../SPEC-BACKLOG.md)。下方候選及1.14.2是歷史；tag固定受測程式，沒有新PR/push，不把有限取樣當全phase/讀屏/200%/FPS。

2026-10-08延續未完成spec：內建彈幕框 Stage A候選 **v1.15.0／f4cbdfa**，Windows1,432及有限背景三席／五入口通過；Linux／正式結果以 [本批進度](../BARRAGE-FRAMES-PROGRESS.md)最新節為準，正式基線仍v1.14.2。[backlog](../SPEC-BACKLOG.md)已按現在code區分缺功能與QA，不重新做已完成跨輪回看／共看／backup。StageB框上傳收藏與永續成就／勝場ledger仍缺；下方舊pending不直接當新任務。

2026-10-08最新正式 **v1.14.2／8ae5c4f**：Freehand官方SVG／紙卡大廳發布，最終Windows/Linux各1,415通過；v1.14.1 archive行尾失敗留歷史未部署，tag不移。本批只美化home與四房標題marker，四房原生waiting完整證據為隔離server，正式native只home，別將join landing或未完成矩陣算pass。 正式22資源exactbytes/no-store/MIME、21non-session表rows+BLOB/9帳戶allfields保留；sessions232→238為6次測試登入，都已revoked，own4房/代理/tabs已清理。精確source/備份/例外與限制見 [本批進度](../FREEHAND-UI-PROGRESS.md)、[spec](../specs/FREEHAND-UI.md)、[資產評估](../research/FREEHAND-UI-ASSETS-ASSESSMENT.md)、[視覺參考](../research/FREEHAND-UI-VISUAL-REFERENCES.md)。下方1.14.0/候選狀態為歷史，沒有新PR/push；不宣稱全playing/200%/讀屏/FPS完成。

2026-10-07最新正式 **v1.14.0／b4ebb15**：圓角骰子與連續暖色WebGL氮氣已發布，雙平台各1,413通過；正式三席13骰／9資源與真nitro移動、21non-session表rows+BLOB／9帳戶allfields保留。sessions225→232是驗證登入變化，own房／登入／代理／tabs已清理。Codrops外觀概念由原生renderer落地，未引入完整物理骰盘庫；美術授權與性能結論按實證記錄。 完整source／備份／原生範圍見 [本批進度](../RACE-FX-VISUAL-REFINEMENT-PROGRESS.md)／[spec](../specs/RACE-FX-VISUAL-REFINEMENT.md)。下方1.13與pending均為歷史，此筆取代其現況；沒有新PR／push。native hidden／200%／讀屏／玻璃跳台道路pan及FPS未驗，不以完整suite推定。

2026-10-07最新正式 **v1.13.0／353d8b6**：雷霆原生WebGL立體骰子／短符號及清理回退已發布；雙平台各1,408、正式三席13骰與7份資源／資料保留通過。17骰450ms原生圖為隔離定格，hidden原生未觸發、無FPS結論；結果和權限由server決定。完整source／備份／邊界見 [骰子進度](../RACE-DICE-WEBGL-PROGRESS.md)／[spec](../specs/RACE-DICE-WEBGL.md)。下方1.12與pending是歷史；tag固定受測程式，沒有新PR／push。


正式討論區→GitHub同步已啟用，設定與驗收見 [GitHub同步紀錄](../GITHUB-BOARD-SYNC.md)。新增／回覆／管理員關閉已驗，Issue48保留closed；無反向同步或舊留言補送。程式仍v1.12.0，僅私有設定／服務重載，不混同程式發行；帳戶與其他資料保持，敏感憑證不進角色文件。

2026-10-07最新正式 **v1.12.0／83ffcab**：雙平台各1,386、有限native／公開38media＋37draw資源／ACL／資料驗收完成；schema16／22表、9帳戶allfields／13市場圖片／21non-session rows與BLOB保留，sessions210→217為驗證登入變動。code／tag固定、own QA清理完成，沒有新UI PR。PR46外部已合併，其1,300項與本批分開；完整source／備份／限制見 [進度](../UI-COMPONENT-PATTERNS-PROGRESS.md)。下方候選／待驗為歷史，不宣稱全讀屏／200%zoom／FPS／真YT公開實播。

2026-10-07新批 **UI-COMPONENT-PATTERNS實作中**：五庫適合模式以原生widgets／notifications／短成就粒子落地，見 [spec](../specs/UI-COMPONENT-PATTERNS.md)／[進度](../UI-COMPONENT-PATTERNS-PROGRESS.md)。目前正式為v1.11.1、候選預期1.12.0但未固定結果；PR46獨立Ready不混本批、不新PR。人工鍵盤／焦點／可讀inline／hidden內容與粒子清理須分開驗，未安裝研究庫或宣稱已發布。

2026-10-07恢復基線：PR46第三P2已推送、Ready並再次請Stanley審查；正式v1.11.1的source／測試／清理見 [PR最新證據](../PR46-REVIEW-FIX-PROGRESS.md)。patterns候選1.12.0恢復實作但未驗／未發布，前批結果不替代本批。

2026-10-07最新正式 **v1.11.0／schema16**：PR46兩P2修正clear／undo可見提交與visibility音樂resume，合main市場圖片功能後保留既有UI／WebGL正式同步；固定source、雙平台各1,284與完整資料核對見 [最新證據](../PR46-REVIEW-FIX-PROGRESS.md)。PR46另推候選v1.9.1／雙平台1,263，已回覆Stanley／Ready／再次請審查，未合併；[PR45圖片庫](../MARKET-GALLERY.md)已合main，native仍僅空庫入口smoke。下方v1.10／schema15與更早「當前」是歷史；tag固定程式，詳情只集中最新進度，不由全套tests宣稱全玩法／FPS。

2026-10-07最新正式 **v1.10.0**：共用表面／邊界／選取／數字樣式及雷霆原生WebGL局部粒子已發布；Windows／Linux各1,165項通過，source／原生／資料證據見 [本批進度](../UI-POLISH-WEBGL-PROGRESS.md)／[spec](../specs/UI-POLISH-WEBGL.md)。實際畫出同kind才遮舊裝飾，idle／失context／reduce立即恢復，重要玩家／車隊／骰子／角色與互動保留。Threads五庫是 [模式與授權評估](../research/THREADS-UI-COMPONENTS-ASSESSMENT.md)，沒有安裝框架或FPS結論。下方v1.9.0與「WebGL未實作」為歷史；本批無新PR／push，PR46不變。

2026-10-08 候選 v1.12.0／schema18：股市數值預測與每日凍結曲線、五等分圖片，尚未合併／部署。舊場次與帳本保持原規則；詳 [曲線契約與相容性](../MARKET-PREDICTION-CURVE.md)。

2026-10-07 Issue47股市自動化候選v1.10.0／schema17：官方收盤交叉核對、自動原子結算、下一交易日、近一日曆月歷史、暱稱排行榜與休市override，尚未部署。先讀 [市場自動化](../MARKET-AUTOMATION.md)；PROGRAMMER與SERVER-DATA保存來源、單寫者、遷移與限制。

2026-10-07最新正式v1.9.0：畫猜防閃、真點時間viewer回放、平滑倒數與安靜成功回饋，以及媒體高度／原生本機時間明確發布已完成。接手先讀 [畫猜最新進度](../DRAW-TIMED-PLAYBACK-PROGRESS.md)／[spec](../specs/DRAWING-SMOOTHNESS.md)及 [媒體最新進度](../MEDIA-ICON-WINDOW-UI-PROGRESS.md)／[spec](../specs/MEDIA-ICON-WINDOW-UI.md)。PROGRAMMER／ANIMATION／PLAYER保存每輪中途與終點分開驗、callback取消及個人／全桌權限規則；完整source、測試與原生數據集中於進度，下方旧版本是歷史。正式成功不表示所有硬體、自然多輪、實體手機／讀屏或60fps已驗。

2026-10-07媒體圖示與視窗：永久操作圖示＋hover／focus提示準則已寫AGENTS、MEMORY與DESIGNER；重要內容保持可見。點播與單行清單獨立寬視窗，播放器入口、邊緣縮放及「上傳歌曲」首選項見 [spec](../specs/MEDIA-ICON-WINDOW-UI.md)。最新測試與版本只以 [進度](../MEDIA-ICON-WINDOW-UI-PROGRESS.md)為準，不沿用中間候選或宣稱全站按鈕已改完。

2026-10-07 [WebGL導入評估](../research/WEBGL-ADOPTION-ASSESSMENT.md)：已按v1.8.1程式與官方資料盤點；建議雷霆特效局部原型，大廳先比較transform，畫猜renderer與傳送瓶頸分開。這是研究提案，未安裝或實作WebGL、未跑效能原型，不改正式v1.8.1；接手先讀該文件及PROGRAMMER／ANIMATION最新記錄。

2026-10-07畫猜順暢度第一批 **P0／有限local-draft P1完成並正式v1.8.1**：140ms時間flush、有界單in-flight sender與rAF／coalesced；P1只有限明確local draft走opaque layer，settled／viewer原同surfaceclassic，任意fill sticky classic至reset，單組15checkpoints＋1base≤8MiB。P2並行POST／P3抽稀未做，API／codec／PR30額度不变。

正式v1.8.1／6707a9edf07839c3307dd230ff6eeca5fa92bf62已於UTC03:30:44.024Z零房間guard部署，PID107492→110715、service／tunnel active。Windows1076／1076／37689.229ms，Linux Node22.22.1 1076／1076／189955.125522ms，各fail/cancel/skip/todo0；本地受測tag固定，沒有新PR／push、PR43未改。schema15／21schemas／20non-session rows+BLOB與8帳戶全fields保留、integrity ok／FK0；sessions161→165為已登出的QA登入，不說sessions不變。SQLite線上備份與另時點files/env archive不是atomic cold snapshot。公開版號與5資源精確內容/no-store已驗，沒有逐項驗5資源MIME；正式3會員HTTP/SSE duplicate／nonartist400／undo-clear quota不退已驗。Chrome正式僅背景home版號；local像素／輸入證據另列，own房／auth／tabs／preview／control已清理，不改前景或偏好。

native19場景18個對fresh strict RGBA0；fill-dependent362 RGB／max13／alpha0／exactmask0，新wrapper與legacy SHA同而整體strict flag仍false。captured dense3場景均fresh0。實際1000 synthetic-move／948有效點／16chunks963含anchors兩席同JSON，但artistfresh0／viewerclassic67 RGB／max54、viewer baseCopies0／mutable0；同capture timeout20ms／warmup0及1的原classic與opt-in Infinity同樣67／max54、old/new直接diff0／SHA相同。此證據只限受測trace，不歸因layer／硬體／GPU／CPU，不寫19native全部fresh strict或所有雙席pixels相同；兩組rAF控制2秒未advance而未完成，不能列pass。工具慢線／背景970ms不作人體FPS。

來源、備份、精確scope、未驗rAF／原生取消／真收藏或其他硬體與後續提案见 [本批進度](../DRAWING-SMOOTHNESS-PROGRESS.md)與 [spec](../specs/DRAWING-SMOOTHNESS.md)。下方v1.8.0與更早紀錄為歷史，後續文件提交不移動受測tag；原HAR／cookies／帳密與.local偏好不提交。

2026-10-07正式 **v1.8.0**／`5687561`：五款單一current／混合queue／timeline、一般席點播、host／manager共享控制及角色、個人影片接受／退出、同emoji與角色入口已發布。Windows Node24.14.0／Linux Node22.22.1完整各1034，隔離背景Chrome三席真Audio／YouTube、排序／角色與最後390px／1280×720通過；台北10:24:21（UTC02:24:21）公开版號no-store／6資源與三自有會員API驗收完成。正式PID107492／services active；schema15、21schema、20非session rows／BLOB與8帳戶全欄位保留，sessions157→161是已登出的QA登入，不能宣稱sessions未變。own房間／session／preview／分頁已清理，等待房QA歷史保留；原PR43未改，無新PR／push，tag固定受測程式。接手讀 [九項證據及限制](../UNIFIED-ROOM-MEDIA-PROGRESS.md)及 [共用契約](../specs/UNIFIED-ROOM-MEDIA.md)。queue與manager只屬room instance；200%文字、真Google拒播／oEmbed、多設備／弱網／喇叭未驗，fixture導航的draw重連提示不作正式SSE診斷。下方v1.7.2為歷史基線。

2026-10-07正式 **v1.7.2**／`6fcd55c`：PR43新P2舊state晚於新social ACK補播過期音效已修正，server anchor按performance經過時間前進，old/equal/missing不重設age，gap亦用mono。原PR v1.4.2／`ca931b7`雙平台各815、正式雙平台各947，Chrome隔離真單調clock過期0／fresh1（播放替身）；正式schema15／8帳戶與21schema保留、20非session表rows／BLOB一致、PID103459／service／tunnel正常、rooms0。證據及legacy限制見 [亂序修正](../PR43-EXPRESSION-CLOCK-FIX.md)；下方v1.7.1為歷史，作畫效能改善仍只研究／spec，外站資料代未啟用。

2026-10-07畫猜順暢度研究完成：Chrome官方Gartic單席Masterpiece與隔離本站雙席對照，25點持筆本站0POST／觀看者空白，放開才送；Gartic24則放開前＋1則放開後小向量更新，含累積前綴。真renderer操作計數顯示活動長筆O(N²)，人工400ms回覆延遲8短筆queue3,314ms。研究與 [改善spec](../specs/DRAWING-SMOOTHNESS.md)已保存，完整條件／HAR缺漏／未解像素差異見 [實測對照](../research/GARTIC-BGA-DRAWING-COMPARISON.md)；沒有FPS排名或使用者另一台電腦結論。產品未改、仍v1.7.1；分頁與隔離server已清理，沒有新PR／部署。

2026-10-07最新正式 **v1.7.1**／`3d82e3f`：修角色表情ACK只改隱藏列、雷霆同version漏crew及舊poll蓋新表情；RoomHost共用snapshot freshness與callback，雷霆same-version只改crew／state不重畫track。原faker GIF副本重現並驗雙席／還原，正式五款雙席用既有測試角色通過，兩平台各940。原faker／8帳戶／schema15保留、20非session表所有rows／BLOB相同、PID88602／service／tunnel正常，own五桌／session／proxy／tab清理後rooms0。來源與限制見 [表情驗收](../CHARACTER-EXPRESSION-SWITCH-PROGRESS.md)；下方v1.7.0及更早為歷史，沒有新PR或push，外站資料代未啟用。

2026-10-07最新正式 **v1.7.0**／`82149a4`：YouTube影片窗可拖曳縮放、鍵盤微調、恢復大小及個人尺寸記憶，依實際字級／chrome保護210px播放器；正常resize零watch流量且保持iframe。Windows／Linux各914、公開兩會員實播／窄屏／200%文字及雙欄通過；8帳戶／schema15保留，20非session表所有rows／BLOB相同，PID85927／service／tunnel正常。own席位／session／proxy／tab及臨時設定清理，rooms0。完整證據及邊界見 [影片尺寸验收](../YOUTUBE-WINDOW-RESIZE-PROGRESS.md)；下方v1.6.0及更早為歷史，外站資料代未啟用，沒有新PR或push。

2026-10-07最新正式 **v1.6.0**／`74372ed`：上傳歌曲供登入會員共用，同房玩家皆可選曲，guest開始以select重播同曲；每次展開取新歌庫，個人收聽／音量及YouTube規則保留。Windows／Linux各896、背景Chrome跨會員真上傳／非房主選播／兩位實際Audio通過。schema15／8帳戶全欄位保留、20非session表所有rows／BLOB與新鮮備份相同，PID83301／service／tunnel正常；own曲目／房間／session／proxy／tab清理後rooms0。詳細來源及未驗範圍見 [最新歌曲驗收](../MUSIC-SHARING-PROGRESS.md)。下方v1.5.8及更早為歷史，沒有新PR／push，外站資料代未啟用。

2026-10-07最新正式 **v1.5.8**／`470ab26`：角色主圖、固定及自訂表情每張4MiB，角色頁／收藏庫同步；其他圖片仍1MiB，三route JSON cap5,600,600、schema15不變。Windows／Linux各889、背景Chrome三表單及公開4MiB真上傳／三route／+1拒且原圖保留、加密備份還原已驗。own測試角色／session／tab／proxy已清理，0房間；8帳戶全欄位及20非session表所有rows／BLOB與備份一致，PID80949／service／tunnel正常。詳 [最新圖片上限驗收](../CHARACTER-IMAGE-SIZE-PROGRESS.md)；下方v1.5.7及更早為歷史，沒有新PR／push，外站資料代未啟用。

2026-10-07最新正式 **v1.5.7**／`4c5b5e7`：畫猜名單／結算卡等尺寸，所有玩家以同一排名卡格線呈現；GameUI.playerName單文字／完整title／只超寬才跑馬燈，suffix固定在外，五款重用，hover／focus暫停及MotionPolicy／reduce／hidden停動。八席桌機／手機／200%已驗，Windows／Linux各883；正式30資源／3席尺寸、長名實際位移及hover通過。測試暱稱還原、own席位及proxy清理後0房間；8帳戶全欄位／schema15保留，PID78591／service／tunnel正常。詳細來源／備份／限制見 [姓名驗收](../DRAW-PLAYER-NAME-PROGRESS.md)。下方v1.5.6及更早為歷史，外站資料未啟用，本輪沒有新PR／push。

2026-10-07最新正式 **v1.5.6**／`5941c03`：畫猜玩家／聊天室共用剩高、底邊對齊，桌機單屏、input最後；canvas512×256及比例保留、倒數同寬，8席重要資訊保留並必要局部scroll，125%不足空間自然流／加高恢復fit已驗。Windows／Linux各867，公開26資源／3席720p／1440／1920通過；8帳戶／schema15保留，PID76509／service／tunnel正常，測試席位及proxy清理後0房間。詳細來源／備份／邊界見 [高度驗收](../DRAW-VIEWPORT-FIT-PROGRESS.md)。下方v1.5.5及更早為歷史，外站資料仍未啟用，本輪沒有新PR／push。

2026-10-07最新正式 **v1.5.5**／`18d21ae`：畫猜倒數文字32px／軌道14px較亮橙色，與畫布同寬；畫者工具仍對齊畫布，作畫題材／難度／字數行移除。手機及320px／200%文字通過；原生progress停用width transition後，正式截圖像素68.9573%與native值68.9625%相符。Windows／Linux各864、正式26資源及3席通過，8帳戶／schema15保留、PID73168／service／tunnel正常；測試席位／session與preview已清理。詳細證據與v1.5.4歷史見 [倒數進度](../DRAW-TIMER-VISIBILITY-PROGRESS.md)。下方v1.5.3及更早為歷史，外站資料仍未啟用、沒有新PR／push。

2026-10-07最新正式 **v1.5.3**／`0609c01`：全站20HTML載入共享primitives／GameUI；題卡背面unknown、settings close與D徽章修正，history header span auto-margin污染也已隔離。20入口背景Chrome、桌機／390手機／200%文字與hidden／pending已驗，Windows／Linux各863；正式3席題卡與25份資源通過，8帳戶及schema15保留、PID68975／service／tunnel正常，測試房間已離开及session登出。與程式設計師的實際討論、逐頁表及長期契約見 [規格](../specs/SHARED-UI-ALIGNMENT.md)，部署證據／未驗界線見 [進度](../SHARED-UI-ALIGNMENT-PROGRESS.md)。下方v1.5.2為歷史；原PR43保持Ready未合併，沒有新PR或UI push，外站資料仍未啟用。

2026-10-07最新正式 **v1.5.2**／`7939090`：PR43 Stanley 兩項 P2（跳台方向風險／表情音效時鐘）已修正，原 PR 已更新且 Ready、未合併。原 PR v1.4.1 雙平台各808；保留畫猜版面及附件相容性的正式 v1.5.2 雙平台各863。零房間切換，schema15／21表及8帳戶全欄位保留、PID66841／service／tunnel正常，公開7份資源及五款遊戲／大廳 serverNow通過。外站資料未啟用；下方 v1.5.1 為歷史。詳細證據見 [審查修正與正式同步](../PR43-PRODUCTION-FIX-PROGRESS.md)，tag固定受測程式、後續文件不移動tag。

2026-10-07最新正式 **v1.5.1**／`d4e3b4a`：畫猜左側玩家、框線及畫具對齊、底部直列聊天室與最後輸入框、倒數進度及緊湊結算已上線；Windows／Linux完整各845項，背景Chrome多角色／八席／手機及正式3席驗收通過。正式schema15、8帳戶全欄位保留，切換前0房間，PID62990／service／tunnel正常；外站資料仍未匯入，取代／合併範圍仍待選擇。完整證據見 [畫猜最新進度](../DRAW-DESKTOP-LAYOUT-PROGRESS.md)。下方v1.5.0候選／v1.4.0整合／v1.3.0正式為歷史；來源ZIP、金鑰與shadow資料代保留但未啟用。PR43沒有加入本輪，無新PR／push，受測tag不隨文件提交移動。

2026-10-06最新本地候選v1.5.0／`723fbe4`：舊版community PNG／GitHub對應檔完整移轉與可選保留匯入session logs，Windows／Linux各834項通過；實際來源在兩端shadow資料代first boot後49logs與全部檔／帳戶／BLOB核對一致。正式仍v1.3.0；來源3帳戶與現站7帳戶有同名異UUID，等待取代／合併選擇，未切正式或push新分支，PR43保持原範圍。詳 [最新相容性與匯入狀態](../LEGACY-IMPORT-PROGRESS.md)。

2026-10-06 最新整合：候選 **v1.4.0**、[PR #43](https://github.com/stanley021039/BGA/pull/43) 已建立，受測程式及本地tag為 `bdd77d146ef8f207c8d94c06390aefd2a857d986`。Windows／Linux完整各 **790/790**、schema15兩種舊14布局及完整移轉回歸通過；既有帳戶／音效／市場資料保留。已接main `b744464`，後續只含README／驗收文件，執行程式未變。正式仍v1.3.0，排版及整合候選尚未切換；先前PR及測試數字保留為歷史，送審狀態以PR頁及下方最新整批進度為準。

本輪 source、schema 相容性、測試及送審狀態見 [整批 PR 進度](../PARTY-PR-INTEGRATION-PROGRESS.md)。

2026-10-06候選 **v1.3.2**：送禮主區改依實際剩餘視窗高度伸展，包含v1.3.1的16px間距；Chrome高視窗／720p／八席等待及選禮／手機通過，Windows／Linux各761項，備份及16表副本預演通過，受測來源／本地tag `df7846d`。正式仍v1.3.0；v1.3.1未單獨部署，tag保持不動。以 [高度驗收及發布狀態](../GIFT-VIEWPORT-HEIGHT-PROGRESS.md)為準。

2026-10-06正式 **v1.3.0**：畫猜本人猜中／畫者輪次及雷霆骰聲／shot／slam／nitro／skid已接共用事件音效。Windows Node24.14.0 **761/761**（25286ms）、Linux Node22.22.1 **761/761**（130827ms），失敗／取消／跳過均0。受測程式 `4732450fe44d2640ecaf961cf2d8dee9d8bd5e95` 與本地 annotated tag `v1.3.0`，正式 current `releases/4732450`；零房間切換，PID50471→52510，service／tunnel active。schema14不變、integrity ok、外鍵錯誤0，原7帳戶全欄位保留；預演副本16張既有表逐列一致。匿名no-store版號、既有session、7份HTML、24份資源（含7WAV的精確bytes及MIME）一致，背景Chrome設定顯示「版本 v1.3.0」。7短音（2Kenney CC0改作＋5固定seed原創）、兩個新聲音模組、遊戲2／總4段上限及1秒載入timeout已驗；Chromeplaying／清理／靜音及所有限制見 [音效實證](../GAME-SOUNDS-PROGRESS.md)。第二批遊戲候選仍為規格，沒有真人聽感／喇叭測試；無新PR／push，純驗收文件不移動tag。

2026-10-06新增「音效師」：角色方法與限制見 [SOUND-DESIGNER](SOUND-DESIGNER.md)，不同素材網站的具體授權見 [素材來源](../research/SOUND-ASSET-SOURCES.md)，五款遊戲的既有音效、候選位置、優先序、事件時序及實際討論見 [音效計畫](../specs/GAME-SOUND-PLAN.md)。這筆是研究階段紀錄；第一批後續正式實作見上方v1.3.0，第二批候選仍未做。

2026-10-06先前正式 **v1.2.0**：角色自訂表情可加入最多10秒音效，作者上傳／試聽／移除，五款遊戲與大廳沿用共用效果音開關／音量。Windows Node24.14.0 **727/727**（24185ms）、Linux Node22.22.1 **727/727**（125824ms），失敗／取消／跳過均0。背景Chrome邊界、轉檔、停止、一次載入及靜音均驗。受測程式 `9b1fdd4148ea9e1ceec5215f8ca112ffd99cd893` 與本地 annotated tag `v1.2.0`；正式 current `releases/9b1fdd4`，零房間切換，PID 48811→50471，service／tunnel active。正式 schema14、integrity ok、外鍵錯誤0，原7帳戶全欄位完整保留；預演時15張既有表逐列一致，只新增空 `character_sounds` 第16表。匿名 no-store 版本API、既有session、7份HTML及14份資源比對通過，背景Chrome設定顯示「版本 v1.2.0」。schema1–13副本升級與完整音效備份還原已驗；無新PR／push，纯驗收文件不移動tag。詳細契約、備份、證據與測試範圍見 [角色表情音效](../CHARACTER-ASSET-TEMPLATE.md)，較早部署狀態保留為歷史。

2026-10-06先前正式 **v1.1.4**：PR #36共看失聯重試及HTTP安全UUID修正已整合，Windows／Linux各663/663、HTTP真Chrome實播及pause／stop各503後同revision恢復通過。受測93ba350／本地v1.1.4 tag，正式current releases/93ba350、schema13／7帳戶完整保留、公開版本與資源已驗。#34雙平台442與Chrome四輪回看收藏禁題補齊，另一端已合併；#36來源552雙平台、原PR已更新5f2dd93／main／Ready、無衝突，未合併。以下較早部署及待驗文字屬歷史，以 [最新發布](../RELEASE-PROGRESS.md)與 [共看實證](../YOUTUBE-WATCH-PROGRESS.md)為準。

2026-10-06版本管理：新功能必須打版。先讀 [打版規範](../RELEASE-POLICY.md)及 [最新驗收](../RELEASE-PROGRESS.md)，判斷候選／正式狀態；不要沿用package曾長期固定1.0.0的做法。

本批最新遊戲程式來源 **4bab53a**，Windows／Linux整合各 **543/543** 通過。2026-10-06正式站已切換發布版 **8fcda4d**：schema13、完整性ok、7帳戶全欄位保留，公開15份資源及既有session驗證通過。新功能未push／未新PR；以下較早「未部署」為歷史狀態，最新範圍與限制以 [整合進度末節](../PARTY-UPGRADE-PROGRESS.md#正式部署驗證2026-10-06)為準。

2026-10-05 U33 最新：YouTube已發 [PR #36](https://github.com/stanley021039/BGA/pull/36)（head2eeb398，接續#34，未部署），取代下段「未PR」。另六項需求在本地 `feat/party-content-and-race-paths`，前五項程式／背景Chrome已驗；彈幕框僅規格評估。接手先讀 [整合進度](../PARTY-UPGRADE-PROGRESS.md)、[改名](../PLAYER-RENAME-PROGRESS.md)、[內容及來源](../PARTY-CONTENT-PROGRESS.md)、[多格路線](../RACE-MULTI-MOVE-PROGRESS.md)和 [框規格](../specs/CUSTOM-BARRAGE-FRAMES.md)，以整合文件最後測試／commit狀態為準。這六項未push／PR／部署，正常Chrome viewport未覆寫；帳密仍只在核准私有交接。

2026-10-06 PR #36 合併準備：整合最新 main `9dd6282`（含 #38），靜態資源衝突保留 YouTube 與 market 路由及 market 登入返回路徑；記憶保留雙方決策，重複編號以 U29-market 區分。Windows Node 26.2.0 完整 573/573 通過，失敗／取消／跳過 0。本輪未重跑 Linux 或瀏覽器；使用者已明確授權推送與合併 main，未部署。

2026-10-06 PR #36 修正程式d4020ef已接main1447430：Windows／Linux各552/552，前端90、focused123；非loopbackHTTP真Chrome提案／播放及暫停／停止各一次503後同revision200恢復，穩態零watch事件。PR #34完整雙平台442與四輪UI／回看收藏禁題已驗，#34在驗收期間由另一端合併；cc771b8驗收文件一併帶入此分支。主agent尚未合併本PR，正式分支發布獨立記錄。詳 [共看審查驗收](../YOUTUBE-WATCH-PROGRESS.md)。

最新本地增量：`400cb6d`、U32「在這裡開始播放」只給房主顯示，Windows前端52項及兩個背景Chrome帳號驗收通過。原 `631eabf`、U29／U30的YouTube共看及共用媒體浮窗基線曾通過Windows／Linux各503項；本增量未重跑兩平台全套，未push／PR／部署。接手先讀 [共看進度與操作](../YOUTUBE-WATCH-PROGRESS.md)，再读PROGRAMMER／SERVER-DATA／PLAYER；舊共看spec的SSE、輪詢及固定modal方案被取代。測試viewport已逐tab還原，後续尺寸測完立即reset，不留左上角模擬區。隔離預覽／合成帳密／cookie只在ignored work私人交接，不能沿用房號當正式站資料。

2026-10-06 PR #34 最新整合提交 `3dde6a4` 已由隔離 checkout 複驗：包含 main `b843a3f`，Windows Node 24.14.0／Linux Node 22.22.1 完整各 **442/442**，失敗／取消／跳過 0；main 鎖程式與 11 項回歸完整保留，未帶入 PR #36 或後續六項功能。Linux 為乾淨 archive 的獨立測試副本，未操作正式服務或 DB。父任務背景Chrome一席UI配合合成API走完四輪，跨輪／完局回看、收藏及3/4禁題通過；真人多設備、手機與弱網／GPU仍未重驗。詳 [最新複驗](../PR34-MAIN-INTEGRATION.md#2026-10-06最新整合提交複驗)。此筆取代下一段「沒有 Linux」的缺口，未核准／合併／部署。

2026-10-06 PR #34 已在隔離 clone 整合 main `b843a3f`，保留新版 AGENTS、#31 殘留鎖修正及 #34 全功能；三份角色記憶新增段落衝突保留雙方。Windows Node 26.2.0 完整 **442/442** 與合成 HTTP 四輪／禁題／收藏權限通過；本次沒有 Linux 或真正瀏覽器 UI 證據。Draft／main base，待父任務獨立複審，未核准／合併／部署。詳 [整合驗證](../PR34-MAIN-INTEGRATION.md)。此筆取代以下兩批分開的測試數字作為本輪整合證據。

2026-10-05 PR #31 鎖修正：程式 `0682e43` 停止自動回收殘留資料／發布／歷史鎖，HistoryStore 共用排他鎖且關閉冪等。受控雙程序已在舊程式重現兩者同時取得鎖；Windows Node 24.14.0 完整 **374/374** 通過（新增11項），本次未重跑 Linux。人工清理與半份還原處理見 [操作指南](../SERVER-DATA-TRANSFER.md#殘留鎖的人工檢查)，證據與剩餘驗收見 [PR #31 修正進度](../SERVER-DATA-TRANSFER-PROGRESS.md#pr-31殘留鎖競態修正)。此筆更新鎖行為及本次測試數字，不代表正式服務已更新。

2026-10-05 最新追加 U28：程式 **2cf8a44** 已加入畫猜揭曉後的禁止題目投票。揭曉固定選民、嚴格過半、最近八輪補投，通過後內建／共編題目全站持久停用；schema 13 與完整備份還原相容。Windows／Linux 各 **431/431**、原 Chrome 背景按鈕及版面驗收通過，接續 PR #34，未部署。詳細規則、限制與證據見 [禁題進度](../DRAW-WORD-BAN-PROGRESS.md)。這是以下 U26／U27 的後續版本。

更新：2026-10-05。這些檔案是後續 session 可讀取、校正與延續的專案記憶；不是模型權重訓練，也不會讓未讀文件的 agent 自動知道內容。專案根 `AGENTS.md` 指引下一個工作回合載入索引及相關角色。

最新遊戲程式 **93d7a84**（U26／U27）：畫猜最近八輪回看與收藏、等待／離線提示、猜中卡勾選高亮，以及五款共用動效／彈幕規則已實作。Windows／Linux 各 **402/402** 通過，原 Chrome 背景完成跨輪 PNG／重送／重連與設定驗收；8 席720p仍需少量垂直捲動。讀 [完整證據及限制](../DRAW-REVIEW-MOTION-PROGRESS.md)，此項取代下方研究階段「PL-01／PL-02 與共用政策尚未實作」的現況，不表示成就／YouTube已做或已部署。

最新資料移轉程式 `47d79c7`：管理者可選備份資料夾＋金鑰，驗證、預演並建立新資料目錄；刷新恢復與備份身分比對已實作。Windows／Linux 完整各 **363/363** 通過，原 Chrome 背景已驗本機路徑與恢復上傳批次後的還原、原密碼登入及私人作品。資料夾選檔受自動化工具限制，與 HTTP 上傳驗收分別記錄，詳 [最新驗收](../SERVER-DATA-TRANSFER-PROGRESS.md#管理者匯入流程與背景-chrome-驗收)。仍未搬移正式資料或部署公開管理頁。

| 角色 | 記憶入口 | 本輪研究／spec | 長期責任 |
| --- | --- | --- | --- |
| 玩家 | [PLAYER](PLAYER.md) | [評論與評分標準](../research/PLAYER-REVIEW-RUBRIC.md)、[實玩評估](../research/PLAYER-PLAYTEST-ASSESSMENT.md) | 把評論變成可測評分，區分新手／熟手、競技／派對需求，指出缺口與反例。 |
| 動畫 | [ANIMATION](ANIMATION.md) | [動效與素材方案](../specs/ANIMATION-ASSET-PLAN.md) | 盤點事件、節奏、資訊傳達、減少動態、失敗及重連。 |
| 音效師 | [SOUND-DESIGNER](SOUND-DESIGNER.md) | [素材來源](../research/SOUND-ASSET-SOURCES.md)、[遊戲音效計畫](../specs/GAME-SOUND-PLAN.md) | 定義聲音語彙、挑選與製作素材、核對逐檔授權、事件時序、密度、混音與靜音體驗。 |
| 美術 | [ART](ART.md) | [動效與素材方案](../specs/ANIMATION-ASSET-PLAN.md) | 查具體素材及授權，定義原創圖案風格與可辨識性。 |
| 設計師 | [DESIGNER](DESIGNER.md) | [成就與勝利紀錄](../specs/ACHIEVEMENTS-AND-RECORDS.md)、[設計攻防](../research/AGENT-DESIGN-DEBATE.md) | 提出趣味方案，回應玩家質疑，定義判定及誘因取捨。 |
| 程式 | [PROGRAMMER](PROGRAMMER.md) | [共享 YouTube](../specs/SHARED-YOUTUBE-PLAYER.md)、原型生成器 `tools/prototypes/` | 以現有架構核對可行性、權限、狀態協議與可驗收行為。 |
| 伺服器／資料 | [SERVER-DATA](SERVER-DATA.md) | [多環境資料移轉](../specs/MULTI-ENV-DATA-MIGRATION.md)、[已實作完整移轉 CLI](../SERVER-DATA-TRANSFER.md)、[驗收進度](../SERVER-DATA-TRANSFER-PROGRESS.md) | 定義權威資料、隔離、備份、遷移、衝突與回復演練。 |

角色名稱是可重用的責任，不綁定某個暫時 agent thread。本輪由 `player_research` 負責玩家及成就 spec、`typography_design` 負責動畫／美術／設計、`layout_design` 負責程式／資料，主 agent 負責實玩與整合。

先讀 [使用者偏好及決策](MEMORY-LEDGER.md)；更新時遵守 [記憶協議](MEMORY-PROTOCOL.md)。後續按 [本輪整合與實作順序](../specs/AGENT-UPGRADE-ROADMAP.md) 分批實作；提案與孤立原型不等於正式遊戲功能。

2026-10-05後續已實作項目另有 [畫猜房間](../DRAW-ROOM-SETUP-PROGRESS.md)、[共用聲音](../SHARED-AUDIO-PROGRESS.md)及 [彈幕／房間設定整合](../BARRAGE-ROOM-SETTINGS-PROGRESS.md)驗收文件；最新正式程式來源 `15af1dd`。研究提案維持各自狀態，下一輪仍需查當前Git及部署版本。

2026-10-05 完整資料移轉第一版程式 `c831e87` 已本地驗收（Windows／Linux 各255项及兩方向 restore／登入），包括原帳戶密碼與權限，未執行正式 migration／部署。最新使用者決策 U17 及接手流程見 SERVER-DATA、MEMORY-LEDGER；研究 spec 中 merge／Postgres 等項目不能混稱完成。

使用者追加 U18 獨立移轉文件及管理員 UI。`2618c4b` 提供 `npm run data:transfer:ui` localhost 表單，結果收合／對齊補充至31c91dd，仍沿用冷移轉與防覆寫政策；Windows／Linux 各259項（UI HTTP4項）與原Chrome背景完整表單流程／重新整理通過，見同一操作文件及進度。

同日最終來源至 `215f82c`：移轉UI及過期狀態競態修正、PR資源修正與最新遊戲功能已整合，Windows／Linux各304項及背景Chrome驗收通過；PR #30更新至1b8c85d，未部署。接手優先讀 [獨立移轉指南](../SERVER-DATA-TRANSFER.md)、[最終進度](../SERVER-DATA-TRANSFER-PROGRESS.md) 與 [PR修正](../PR30-RESOURCE-LIMITS.md)。Gartic無HAR證據，不能推測其協議。

同日後續來源 `e71989e` 整合 PR 程式 `3b19720`：補失敗開局歷史淘汰／故障容量記帳與分批畫布恢復。PR Windows／Linux各279項，本地完整整合Windows323項；沒有本次Linux323項證據。Chrome多人重連／復原／儲存通過，HAR仍待取得；接手讀 [後續複查](../PR30-RESOURCE-LIMITS.md#後續複查失敗開局與重連恢復) 與 [錄製方法](../research/GARTIC-NETWORK-REFERENCE.md)。

同日 U22 後續已由設定 UI 啟用完整 CDP，隱藏內建瀏覽器完成 Gartic 單席 Masterpiece 的實際封包採樣與 HAR 匯出，取代上述「未取得 HAR」狀態。有效操作窗 24 批無 truncated；早期載入缺漏仍保留。畫筆／填色／復原為小型命令，相簿回傳最後剩餘的向量；不能推論其他模式、CPU 或 server 內部策略。詳 [實錄與對照](../research/GARTIC-NETWORK-REFERENCE.md)，raw 與 HAR 只在 ignored work。

最新程式 `e60f853`／本地整合 `7c25c7b` 另修新局 round 1 沿用舊配額：每輪畫布有獨立 canvasEpoch，隔離所有延遲操作／回覆。PR Windows／Linux各286項、本地整合Windows330項及背景重開／填色驗收通過；PR #30已推至 `7f44f20`，未部署。詳 [PR 修正文件](../PR30-RESOURCE-LIMITS.md)。本次沒有重跑本地整合Linux330項。

同日送審前最終程式 `6e655de`：已接上 PR #30，新增舊 schema BLOB 表相容修正與回歸，完整整合 **Windows／Linux 各335/335 通過**，取代先前整合版本測試數字。PR #30 四項回覆另經獨立 agent 複查及65項回歸確認。已發出非 draft [PR #31](https://github.com/stanley021039/BGA/pull/31)，base 為 #30 的 `feature/game-stage-local`；先合 #30，再調整 #31 base 至 main。詳 [移轉進度末節](../SERVER-DATA-TRANSFER-PROGRESS.md#送審前最終複查)，未部署或搬移正式資料。

2026-10-06 股市冥燈：隔離 main b843a3f 的本機整合加入 /market、既有帳號／管理者權限與 SQLite schema 13；Windows Node 26.2.0 完整387/387及背景 Chrome桌機／手機流程通過。以Draft送審，未合併、部署或變更正式資料，詳 [本機接手](../MARKET-JINX.md)。本筆取代程式與資料記憶中的最新 schema 上限12；歷史驗收數字保留原版本含義。

2026-10-06 PR #38 審查後：確認並修正投票 409 草稿版本未同步、手動更新與提交交錯、時鐘回退造成投票時間戳倒置。新增4項回歸，Windows完整391/391取代上筆387作為本分支最新數字；背景Chrome再驗更新鎖／焦點、1280／390／320導覽。詳 [逐項證據](../MARKET-JINX.md#2026-10-06pr-38-獨立審查修正)，仍保持Draft、未合併或部署。

同日 #38 整合已包含 #34 的 main `1447430`：兩種舊schema13升級為共同schema14，保留禁題／回看／動效及市場功能，沒有改AGENTS或覆蓋角色記憶。Windows完整463/463、市場21／移轉26與整合版背景Chrome全流程通過，取代上笔391與schema13的最新分支狀態。詳 [整合接手](../MARKET-JINX-MAIN-INTEGRATION.md)。#38仍Draft、未合併或部署，Linux／Safari／#34完整canvas實玩未重驗。

2026-10-08 最新：繽紛紙卡全站 v1.17.1 已部署；完成風格維護分支改名 style/playful-paper，保存分支 archive/playful-paper-v1.17.1。未來多風格供玩家選擇已記為提案，尚未實作主題切換。詳 [風格分支策略](../playful-ui/STYLE-BRANCHES.md) 與 [部署證據](../playful-ui/full-site/deployment.md)。取代舊紙卡分支名稱與早期未部署狀態。

2026-10-08 最新正式v1.18.0／8a1d0e1：繽紛紙卡亮暗模式與設定旁切換已上線，auto/light/dark只記錄本機外觀偏好。1532／38項及公開檢查通過，詳 [深色發布證據](../playful-ui/full-site/dark/deployment.md)。style/playful-paper持續維護；archive/playful-paper-v1.17.1保存ba0811b不移動。多風格選單仍為未完成提案，取代舊最新版本現況。

2026-10-08 候選PR53已解決main衝突，1712全通過，詳 [PR53整合](../PR53-MAIN-INTEGRATION.md)。schema19非正式現況；正式1.18/schema17仍不變，#57接續全站紙卡。

2026-10-08 PR送審：53 main衝突已修正、1712通過；57接續所有紙卡與亮暗改動、1726通過。候選1.19/schema19尚未合併／部署，正式仍1.18/schema17。先53再57，詳 [PR57複查](../playful-ui/PR57-INTEGRATION-REVIEW.md)，保存分支ba0811b不移動。


2026-10-10 瞎掰王口說版：feat/bluff-king 本機候選 1.28.0，基線 main 4664916；60 題（冷知識 30、迷因 15、文學 15），開桌前可選看身分 10／30／60 秒。到期自動口說並隱去私人角色／答案，AI 只保存自己的卡片記憶。Windows 1991 全通過、Chromium 實驗 10 秒到期／重載／新輪倒數；真人語音、實體觸控、Linux 未驗，未發 PR／部署。取代上輪 1.27.0／15 題／1979 數字；接手讀 [本輪證據](../BLUFF-KING-PROGRESS.md) 與 [規格](../specs/BLUFF-KING.md)。

2026-10-10 秒數可見性追加：瞎掰王大字 sticky 倒數、口說保留 0 秒；CAB7B6 原生頁面確認捲動仍可見，31 項相關測試通過。準備倒數計算沿用前輪，未操作使用者回合；詳 [本輪證據](../BLUFF-KING-PROGRESS.md)。維持未發行 1.28.0。

2026-10-10 主頁圖片：五款新遊戲原創 SVG 與共用圖片卡片，現在11款全有圖；精確圖片路徑／輪播相關6項通過，桌機亮色與390px深色驗證，未發布。接手見 [主頁圖片證據](../GAME-CARD-ART-PROGRESS.md)。


## 2026-10-10 PR 發布前最終驗證

候選版 1.28.0；完整 node --test tests/*.test.js：2006/2006 通過，fail/cancel/skip 0，93923ms。這筆更新取代上一輪未重跑完整 2006 的驗證限制。另有倒數音效 focused 56/56，以及 Chromium 原生播放五項案例通過；仍未驗證喇叭／耳機主觀聽感、Safari、真人跨裝置語音與弱網。完整記錄保留於 ignored work/bluff-pr-final-tests.log；原生證據沿用 work/bluff-preview/sound-qa/results.json。

目標 stanley021039/BGA，feat/bluff-king → main；本機準備提交供發布確認，尚未推送、建立 PR、合併或部署。


## 2026-10-11 PR #95 與 main 衝突整合

將 main b8aa891（1.27.1、PR #94 共用日夜配色）合入 feat/bluff-king，解決 CHANGELOG、兩份角色文件及 package/lock 共五項衝突。更新紀錄與角色證據保留雙方內容；候選版仍 1.28.0，lock 同步。共用配色程式原樣保留，瞎掰王原有表面／文字 token 成對宣告不變；沒有 DB schema、遊戲引擎或音效程式的新修改。

Windows 完整 node --test tests/*.test.js：2010/2010 通過，fail/cancel/skip 0，110968ms，含新增的共用日夜配色回歸。node tools/release.cjs check --base origin/main --type minor 與 diff check 通過。ignored 證據 work/pr95-main-integration-tests.log。本輪未重跑原生瀏覽器或主觀音效驗收，先前證據維持原版本範圍。整合後沿用 PR #95 推送，不另開 PR、不合併或部署。


2026-10-12 候選 1.29.0：瞎掰王三選一、真人多數全站禁題與本機轉檔反應音效；11 款遊戲共用專注切換，新遊戲接入規則已寫 AGENTS。初次40 focused／2019完整，後續原生頁面修正與最終驗證見 [本輪證據](../BLUFF-ROUND-FOCUS-PROGRESS.md)。未發布或部署，永久記憶及轉檔工具保持 ignored。


## 2026-10-12 最終交付驗證

完整 Windows 2023/2023 通過，fail/cancel/skip 0，132730ms（work/bluff-focus-final-tests.log）；此後補跨房間禁題即時替換選項，受影響瞎掰王引擎／真 HTTP／前端反應／專注測試 33/33 通過（work/bluff-final-game-tests.log）。專注最後補 root 幾何標記與外層單欄 CSS；交付前對共用資源／圖示配色與 overlay 再驗。

Chromium 隔離實際房間 BB07C0：想想三題中選海洋雪後才顯示30秒；揭曉正確計分，1位真人＋2AI投票門檻1，按禁題後顯示1/1、已全站禁用；下一輪AI想想選題，人類可按固定文字反應，專注內也可見。撲克先完成原有媒體同意（暫不觀看）後，專注進出正常；雷霆、跑團、市場及其餘房間頁都確認專注 root 可見、導覽隱藏。共用頁面不重新建遊戲 DOM；內建瀏覽器驗證的是頁內回退。

已補資料標記保留旁觀反應與必要 DIALOG／tooltip；相關回歸7/7。音效本機原生playing及靜音案例通過，證據使用 screenshot bluff-reaction-audio.png；專注實際房間 screenshot bluff-focus-final.png。全部 QA 為隔離站及合成帳號，沒有操作使用者房間或正式禁題資料。所有新版首頁遊戲自動由 data-game 目錄納入接入回歸，未來新增遊戲缺共用模組／ui-primitives 將使測試失敗。

候選仍1.29.0，release check以origin/main de526dc為minor通過；永久記憶更新本機且ignored。未推送、發布新PR、合併或部署。原生OS全螢幕、實機Safari、真人語音與主觀聽感仍未驗，沿用此前限制。


2026-10-12／1.29.0 本輪補強（取代舊非想想權限與 60 題現況）：148 題／8 待補、想想反應及共用專注尺寸已補強；2028 完整後 58 最後範圍複驗，實際賽道與 2:1 畫布證據見 [最新交付紀錄](../BLUFF-ROUND-FOCUS-PROGRESS.md#2026-10-12-題庫與專注尺寸補強最新)。未發布／部署。


## 2026-10-13 郎中闖江湖試玩版

基本版＋草藥女巫已接入同步抽藥、秘密大釜、九輪結算、測試 AI、原創 SVG 卡圖與共用專注。12 位女巫／六套藥材書／24 張基本占卜卡、PDF 4 七頁中文譯本；實玩一輪及九輪自動／HTTP 證據見 [交付紀錄](../QUACKS-PROGRESS.md)，範圍見 [spec](../specs/QUACKS.md)。完整 2042 後受影響複驗另記；數位供應不限，煉金術士／擴充占卜卡／試管面仍接續，未發布或部署。

2026-10-13 追加：郎中逐色配書、大釜插圖／提示／切換、輪值抽占卜、手動骰及結算確認，見 [驗收進度](../QUACKS-PROGRESS.md) 與 ART／DESIGNER／PLAYER／PROGRAMMER／ANIMATION 的同日追加條目；未部署。

### 2026-10-13 最新：郎中沉浸介面與成就
取代前述整套預設和整場一次藥袋配額；每輪私有快照一次、逐色隨機票、唯一鍋色／公開鍋名、白色炸彈、召喚翻牌與公共骰動畫／結果、原創資源和爆炸WAV、回合火焰與尾巴格、永久液滴／老鼠石分離。五枚郎中徽章由固定開局帳號及合法九輪操作伺服器判定，交易回滾與刪房後同程序重試、AI/test/tutorial排除；既有schema/單位帳本不變。完整2078通过，SVG排版渲染檢視；本輪沒有新增真瀏覽器或喇叭聽感驗證。來源、範圍、跨程序及跨桌限制見 [最新郎中進度](../QUACKS-PROGRESS.md)。未發PR／部署，候選仍1.29.0。

### 2026-10-13 PR準備更新：候選2.2.0
本批已整合main共用房間UI及最新畫猜曲線／點時間更新（base a54a6b9、main2.1.0）；取代先前本批1.29.0／2.1.0候選狀態。郎中接共用控制／等待室／聊天室／AI席位，保持配書投票可見與开局還原。最終功能程式完整2150/2150，升版／快取後11/11；最終真瀏覽器／手機／喇叭驗收待验，先準備Draft，未推送／發PR／部署。兩輪範圍、固定提交及限制見 [PR準備](../PR-QUACKS-BLUFF-2.2.0-PREPARATION.md)。


### 2026-10-13 煉金術士本機完成
八病患三選一、四面愚人草、特效藥／第9輪規則與20張符號過濾占卜牌已實作；私有預抽、連鎖安全抽藥、同級交換與真實格位回退、AI與歷史來源同步接入。全套Windows Node24 2168/2168通過；真無視窗Edge設定保存、兩人病患／特效藥操作、專注與390px排版通過，沒有JS錯誤。細節見 [規格](../specs/QUACKS-ALCHEMISTS.md) 與 [交付證據](../QUACKS-PROGRESS.md)。本輪新增內容只在本機；沒有推送或部署。仍有限供應／背面大釜、跨程序成就outbox與實機／聽感限制。


2026-10-15 三款遊戲本機候選2.7.0：郎中使用者停止／結算錄音、提示及購物圖示修正；瞎掰王160題與秘密卡精簡；殘酷96張原創雙圖題。驗證、來源與限制見[本輪紀錄](../specs/THREE-GAME-REFINEMENT.md)。3012獨立預覽，未發布本批PR／部署。


2026-10-15 本機候選2.8.0：全站預設音效、大釜配置／本人抽牌提示／結算限階段，瞎掰王「哦是哦」九人同時質疑提示。完整2232全通過，原預覽牌局保留；[本輪驗證與限制](../specs/QUACKS-LAYOUT-AUDIO-AND-BLUFF-REACTIONS.md)。未發本批PR／部署。

2026-10-15：v2.9.0本機候選加入下一格結算框、左上釜名自適應置中、起始玩家中央自動抽牌、哦是哦照片及同頻指定結算錄音。原生1440／390與音效事件證據、範圍及限制見 [本批規格](../specs/QUACKS-AUTO-FORTUNE-AND-MEDIA.md)；未發布／部署。

2026-10-15增量：v2.10.0改為中央牌背本人點擊、全桌3600ms翻牌及青色結算格；各遊戲新局隨機首位輪替角色，房主／座位不變，原同步玩法保留。取代2.9.0自動發送及僅本人演出描述；見[隨機先手規格](../specs/RANDOM-MATCH-STARTER.md)與[占卜修正證據](../specs/QUACKS-AUTO-FORTUNE-AND-MEDIA.md)。本機候選未發布。

2026-10-15整合交付：候選2.11.0已整合main05640c9（#124/#125），UI以Stitch main為主並保留使用者題庫／媒體、照片質疑、中央點牌全桌慢速翻牌、青色結算格及隨機先手。完整2261／2261，真HTTP雙席1280／390開局至購物回朔與音效邊界、其他遊戲有限回歸通過；證據與限制見[本批整合](../specs/MAIN-USER-CHANGES-INTEGRATION.md)。本機試玩3017，未推送／PR／部署；此筆取代前筆尚未整合main現況。

2026-10-15候選2.11.1：依使用者新圖放大釜、縮小抽停區／開始控制、改善書頁對比、釜名移左及記分板移頂；777原圖與要拚／不要錄音、抽停無提示。39受影響音效回歸與Edge真HTTP1280暗／390亮（對比最小5.17:1、無水平溢出、原生playing）通過，另女巫1440／390取樣通過；完整結果／來源／限制見[本批紀錄](../specs/QUACKS-SIZE-AND-ACTION-MEDIA.md)。本機3018試玩，未推送／PR／部署。

本批2.11.1最終驗證：Windows完整2263／2263，版本及diff檢查通過，本機試玩仍3018；無推送／PR／部署。

2026-10-15 PR準備候選2.13.0：整合main bf8eb4e／#129最新個人設定與表情功能，保留本聊天三遊戲、八人、音效及隨機先手；完整2277、三款原生複驗與兩輪自查完成。範圍、限制與未發布狀態見[PR準備](../specs/THREE-GAME-PR-PREPARATION.md)。尚未推送／建立PR／合併／部署。


2026-10-15 候選2.13.1：最新 main eb648ce／#130 合併後，移除藥材書標題的說明與設定控制，隨機事件同步全桌左右書頁，普通輪詢保留手動瀏覽。13項單元與Edge真HTTP雙玩家1280暗／390亮通過；證據、原生焦點及手機限制見[本輪修正](../specs/QUACKS-BOOK-RANDOM-SYNC.md)。本機3021獨立試玩，未推送／發新PR／部署。

本批2.13.1最終：完整2280／2280、版本patch及diff檢查通過，3021版號與公開資源匹配；僅本機交付，未推送／發新PR／部署。


2026-10-15候選2.14.0：十一遊戲右上房間管理、郎中藥材蓋數字／盆提示離開即關／階段置中放大；共用播放器獨立最小化、結束續播、清單捲動保留與同桌影片選擇重整保留。157受影響回歸、Edge1280暗／390亮十一款入口與郎中角色升降／媒體真HTTP＋YT fixture通過。詳細證據與限制見[本批紀錄](../specs/ROOM-MEDIA-POT-POLISH.md)。僅本機3022試玩，未推送／新PR／部署。

本批2.14.0最終：完整2289／2289、157受影響項與Edge桌機／手機驗收通過；3022版號與八資源匹配。真人YouTube連播／真觸控待試玩，無推送／新PR／部署。
2026-10-15 PR #127 再複查：整合 main eb648ce，候選 2.13.1；解 13 檔衝突並修正郎中八人 AI／同頻殘酷模式開局 adapter，保留架構拆分。隔離站九款開局、郎中保存失敗／恢復及穩定尺寸、畫猜雙席持筆／ACK／重連／換輪與桌機手機已驗；未執行套件，未合併或正式發布。詳 [本次證據](../refactors/UI-ARCHITECTURE.md#2026-10-15-pr-127-最新-main-整合複查2131)。

2026-10-15 共用 UI 2.13.2 接續 PR #127 的最新隔離預覽與審查紀錄，見 [共用 UI 驗證](../SHARED-STITCH-UI-20261015.md)。未合併或正式發布。

2026-10-16 #132：候選2.14.0登入／註冊指定圖片與按尺寸選擇WebP縮圖，本機桌機／手機及分頁狀態證據見[本輪驗收](../specs/AUTH-ARTWORK-132.md)。原圖未公開，未推送／PR／合併／部署。

2026-10-16 #132交付：登入／註冊最終布局與縮圖候選2.14.0，完整2290、12組響應式及10組桌機單屏複驗通過；使用者授權開PR並merge，PR對話記錄固定提交兩輪審查／CI與合併狀態。此筆取代本批最初「未推送／PR」作為目前狀態的用法；未部署，見[驗收](../specs/AUTH-ARTWORK-132.md)。

2026-10-16 測試分工：使用者確認本機受影響測試＋目前head同SHA的雙平台CI全套，兩輪審查不省略。新增test:affected保守選取工具，初版2檔17項focused通過；未知範圍回退全套，CI不改成部分測試。詳[規範與驗收](../TESTING.md)，最新CI／合併結果以本次PR為準，未部署。

2026-10-16 Windows測試輕量化：備份驗證接受可信任收緊policy，正式預設不變；有效小PNG取代260MiB混合quota案例，補邊界／解碼順序並以五種mutation確認抓錯；批次cold-export fixture、媒體預建帳號及郎中共通檢查集中，保留持久化／retry與九輪。focused97通過，全套因test:affected保守回退而實際執行，最新結果見[程式記錄](PROGRAMMER.md)與[測試規範](../TESTING.md)。本機實作未PR／合併／部署，不能沿用先前診斷run作為新內容CI通過。

2026-10-16 #136 測試分層：基於最新 main 1872f78，保障對照、記憶體／真持久化拆分、測試時鐘及未變更範圍見 [實作紀錄](../TEST-LAYERING-136.md)。最新兩輪審查及雙平台 CI 以本批 PR 為準，未部署。

2026-10-19 Vue 接續：十五份文件已接入候選 MPA（含大廳、畫猜與猜歌），新增資料協定證據與完整瀏覽器驗收分別記錄；其餘九款遊戲、三份一般文件及全站新 UI 驗收尚未完成。詳 [Vue 前端遷移最新接續](../refactors/VUE-FRONTEND.md)。本條更新工程範圍，不擴張最初登入／成就頁的實際 UI 證據。

2026-10-19 極簡接續：十六份候選 MPA／三款遊戲候選頁，新增六十三項極簡 API 證據；尚有十一份文件及全站新 UI 實際驗收待辦。詳 [Vue 前端遷移最新接續](../refactors/VUE-FRONTEND.md)。

2026-10-19 傳情畫意／Studio接續：候選十九份文件、五款遊戲；新增三十四項傳畫API及實際Vue兩頁／草稿／回顧，Studio儲存／重載圖層及桌機手機布局、角色選項修正等局部證據。剩餘六款遊戲與兩份一般文件及完整全站驗收仍待辦。詳 [最新範圍及限制](../refactors/VUE-FRONTEND.md)。


2026-10-17／2.18.0本機候選：猜歌雙階段、十二遊戲成就獎勵、大廳彈幕及郎中檢視／有限庫存。已整合main a1cfde9；實作、原生驗收、Stitch保留決策與未校正副歌時碼等限制見 [本批驗收](../MUSICQUIZ-LOBBY-REWARDS-PROGRESS.md)。未發布／部署，不能沿用本機檢視代替最終SHA兩輪PR審查與雙平台CI。

- 2026-10-17 同頻題庫擴充／淘汰賽：見 docs/specs/MAJORITY-TOURNAMENT-20261017.md 與 docs/MAJORITY-TOURNAMENT-PROGRESS.md。引擎與題庫已有本機修改；Stitch輸出、新模式UI／實玩尚未完成。

2026-10-17 同頻淘汰賽後續（取代先前「Stitch／UI待接入」狀態）：已取得Stitch實稿與8張原創情境PNG、接四玩法／主題賽程／個人試聽／雙排行。曲庫205（日語53）、情境256、一般366、殘酷144；真HTTP兩種8強賽與IAB桌面／手機／專注／重連已驗。試聽內嵌顯示無法播放、2pick四來源仍安全驗證未讀完，未虛報播放或原站比例篩選。來源、證據與最終測試見[本次進度](../MAJORITY-TOURNAMENT-PROGRESS.md)。未PR／CI／部署。

2026-10-19本機歌曲1183首、前奏十選一、等待室操作宿主與大廳社交按鈕分組；來源／限制／驗證以 [本批紀錄](../MUSIC-CHOICE-EXPANSION-20261019.md) 為準。未PR／CI／部署。

2026-10-19右上專注入口與共用聊天室後續：[實作及隔離瀏覽器驗收](../CHAT-FOCUS-20261019.md)。十二頁專注桌機／手機切換、三款聊天室量測及完整2451／focused27通過，未PR／部署。

2026-10-19音檔優先：實作、批次素材與驗證限制見[音檔紀錄](../GAME-AUDIO-20261019.md)。

2026-10-19最新音檔前奏6.5秒、精華30秒，1180首成功、3來源仍失敗；音樂卡彈幕框跨玩家同步、管理後台分類與資料夾上傳已完成48 focused與1920／390瀏覽器驗收，最終完整affected 256檔2459/2459通過（313.40秒，無失敗／略過）。詳[最新音檔紀錄](../GAME-AUDIO-20261019.md)。未PR／部署；精華切點未逐首聽審。

2026-10-23：本機候選2.28.0接入使用者Stitch匯出20款進場、11款共用背景與成就、獨立屍魂界網站開場、即滑即送Ping及管理員重設隔離。來源缺失修補、試用音效政策、驗證與發布限制見[本批整合](../STITCH-COSMETICS-20261023.md)。本筆取代較舊「背景僅本機」及「屍魂界是角色特效」描述。

2026-10-23後續：大廳隨機換位依最新指示改按 R，點角色仍立即開表情。獨立試玩初始化預設全成就／獎勵解鎖，正式資料不變；新介面與完整驗證見[本批整合](../STITCH-COSMETICS-20261023.md)最後一節。

2026-10-23 補充：Ping 原生圖示與音效分開保存；千本櫻新增中央花瓣飄落；網站開場維持原樣。詳見 [本次改動清單](../CHANGES-2.28.0.md)。

2026-10-23 同批追加：只更新特效.zip 中指定五款、保留千本櫻落花；成就及獎勵卡發光、帳號獎勵兌換與重設隔離、Ping 圖示同色光暈。具體範圍與證據見 [修訂與兌換](../EFFECTS-REDEMPTION-20261023.md)。

2026-10-23 最新：截圖指定九款卡片背景動態、法院灰藍石材與日夜文字對比、全廳 30 秒；四組兌換分開開獎勵，試玩不再預填成就。Issue #204 四向跨邊界僅開票；詳 [來源及驗證](../BACKGROUNDS-REWARD-CODES-20261023.md)。

2026-10-23 最新調整：[介面與新開場](../LOBBY-CLEANUP-OPENING-20261023.md)。


2026-10-24 #227：Second Wind 原版已開始，招募／秘密選角及競速基礎契約首批見 [規格與證據](../specs/SECOND-WIND-227.md)。36角色與13Twist的資料已建，但完整能力競速與介面尚未完成；不視為已可試玩／已上線。
2026-10-24 #226 CEO 接續：使用者暫不處理 Figma，沿原分支完成 Vue 試玩頁、持股市場與結算；狀態與驗證見 [兩款新遊戲規格](../specs/NEW-GAMES-226-227.md) 最新接續段。替代牌庫待人工驗收；Second Wind #227 依序在後，未部署。

2026-10-24 #227 最新試玩回饋：中文翻譯卡面、hover／手機說明、首場場次／事件玩家 ID、積分收合與上緣對齊，見 [回饋與驗證](../specs/SECOND-WIND-FEEDBACK-227.md)。附件翻譯未核實官方發行，不等同官方繁中版；未部署。
