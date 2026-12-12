# Afterhours Ubuntu 自動更新

Afterhours-Ubuntu 開機五分鐘後檢查一次，之後每十分鐘再檢查。只有 GitHub main 的最新 SHA 同時對應已合併 PR 和成功的 main push Linux CI，且版號高於正式站，才部署。建置期間舊站繼續服務。

候選版本以 ubuntu 帳號建置，執行效能預算和實際轉檔檢查，並使用資料庫副本試開。切換時備份正式資料庫，更新 systemd drop-in，驗證首頁與版本。切換失敗時恢復舊站，保留候選曾寫入的資料檔以供檢查。Cloudflare Tunnel 沿用原服務。

- 驗證資格而不部署。以站點的 AFTERHOURS_UPDATE_ROOT 執行 sudo env AFTERHOURS_UPDATE_ROOT=/path/to/site /usr/bin/python3 /usr/local/libexec/afterhours-update.py --check
- 檢查排程。systemctl list-timers afterhours-update.timer
- 查看紀錄。journalctl -u afterhours-update.service
- 暫停後續更新。sudo systemctl disable --now afterhours-update.timer

更新器安裝在 /usr/local/libexec。systemd 從主機的 /etc/afterhours-update.conf 讀取 AFTERHOURS_UPDATE_ROOT，指向該站的本機安裝目錄。備份留在既有 VM 專案的 backups。若切換失敗，同一 SHA 的候選版本會保留在 releases 供檢查，等待新的合併版本。
