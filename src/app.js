const { invoke } = window.__TAURI__.core;
const { getCurrentWindow } = window.__TAURI__.window;

const WAVE_COVERS = [
  "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1086940/header.jpg",
  "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1551360/header.jpg",
  "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1091500/header.jpg",
  "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1245620/header.jpg",
  "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/730/header.jpg",
  "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/570/header.jpg",
  "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1172470/header.jpg",
  "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/252490/header.jpg",
  "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1643320/header.jpg",
  "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/553850/header.jpg",
  "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/2358720/header.jpg",
  "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/271590/header.jpg",
  "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1174180/header.jpg",
  "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/292030/header.jpg",
  "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/230410/header.jpg",
  "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/221100/header.jpg",
  "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1422450/header.jpg",
  "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/236390/header.jpg",
  "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1407200/header.jpg",
  "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/782330/header.jpg",
  "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1593500/header.jpg",
  "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1623730/header.jpg",
  "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/2183900/header.jpg",
  "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/578080/header.jpg",
];

let installedExePath = "";
let isUpdateMode = false;

function applyUpdateModeUi(found, installDir = "", installedVer = "") {
  isUpdateMode = Boolean(found);
  const banner = document.getElementById("existing-install-banner");
  const bannerTitle = document.getElementById("existing-install-title");
  const bannerPath = document.getElementById("existing-install-path");
  const btnStep2 = document.getElementById("btn-to-step-2");
  const dot2 = document.getElementById("step-dot-2");
  const dot3 = document.getElementById("step-dot-3");
  const step2Title = document.getElementById("step2-title");
  const step2Sub = document.getElementById("step2-sub");
  const startBtn = document.getElementById("btn-start-install");

  if (banner) banner.classList.toggle("hidden", !isUpdateMode);
  if (isUpdateMode) {
    const verLabel = installedVer ? ` (v${installedVer})` : "";
    if (bannerTitle) bannerTitle.textContent = `✓ Найден установленный WinNoLagg${verLabel} — доступен режим обновления`;
    if (bannerPath) bannerPath.textContent = installDir;
    if (btnStep2) btnStep2.textContent = "Обновить →";
    if (dot2) dot2.textContent = "2. Папка обновления";
    if (dot3) dot3.textContent = "3. Обновление";
    if (step2Title) step2Title.textContent = "Обновить установленный WinNoLagg";
    if (step2Sub) {
      step2Sub.textContent = "Найдена установленная версия в папке ниже. Файл программы будет обновлён с сохранением ваших конфигов и настроек.";
    }
    if (startBtn) startBtn.textContent = "Обновить WinNoLagg";
  } else {
    if (btnStep2) btnStep2.textContent = "Далее →";
    if (dot2) dot2.textContent = "2. Папка установки";
    if (dot3) dot3.textContent = "3. Установка";
    if (step2Title) step2Title.textContent = "Куда установить WinNoLagg?";
    if (step2Sub) step2Sub.textContent = "Выберите папку установки. Всё остальное настроится автоматически.";
    if (startBtn) startBtn.textContent = "Установить WinNoLagg";
  }
}

function renderWave() {
  for (let row = 0; row < 4; row++) {
    const track = document.getElementById(`wave-${row + 1}`);
    if (!track) continue;
    const rowItems = WAVE_COVERS.filter((_, i) => i % 4 === row);
    const doubled = rowItems.concat(rowItems);
    track.innerHTML = doubled
      .map((url, idx) => {
        const y = Math.round(Math.sin(idx * 0.7 + row * 1.1) * 9);
        return `<div class="cover-wave-card" style="--wave-y:${y}px"><img src="${url}" alt="" onerror="this.parentElement.style.display='none'" /></div>`;
      })
      .join("");
  }
}

function goStep(stepNum) {
  document.querySelectorAll(".wizard-step").forEach((s) => {
    s.classList.toggle("active", s.id === `step-${stepNum}`);
  });
  document.querySelectorAll(".step-dot").forEach((d) => {
    d.classList.toggle("active", Number(d.dataset.step) === stepNum);
  });
}

async function runInstallation() {
  goStep(3);
  const titleEl = document.getElementById("install-title");
  const subEl = document.getElementById("install-sub");
  const fillEl = document.getElementById("progress-fill");
  const errEl = document.getElementById("install-error");
  const finishBox = document.getElementById("finish-box");
  const retryBox = document.getElementById("retry-box");

  errEl.classList.add("hidden");
  finishBox.classList.add("hidden");
  retryBox.classList.add("hidden");
  titleEl.textContent = isUpdateMode ? "Обновление WinNoLagg 1.2…" : "Установка WinNoLagg 1.2…";
  subEl.textContent = isUpdateMode
    ? "Закрытие запущенного процесса и обновление WinNoLagg.exe…"
    : "Копирование WinNoLagg.exe в выбранную папку…";
  fillEl.style.width = "32%";

  const installDir = document.getElementById("install-path").value.trim();
  const desktopShortcut = document.getElementById("chk-desktop").checked;
  const startMenuShortcut = document.getElementById("chk-startmenu").checked;

  setTimeout(() => {
    if (fillEl.style.width === "32%") {
      fillEl.style.width = "72%";
      subEl.textContent = isUpdateMode
        ? "Обновление ярлыков и регистрация версии 1.2…"
        : "Создание ярлыков и регистрация версии 1.2…";
    }
  }, 450);

  const res = await invoke("cmd_run_install", {
    installDir,
    desktopShortcut,
    startMenuShortcut,
    isUpdate: isUpdateMode,
  });

  if (res.ok) {
    installedExePath = res.exe_path;
    fillEl.style.width = "100%";
    titleEl.textContent = isUpdateMode ? "WinNoLagg 1.2 обновлён!" : "WinNoLagg 1.2 установлен!";
    subEl.textContent = res.message;
    finishBox.classList.remove("hidden");
  } else {
    fillEl.style.width = "15%";
    titleEl.textContent = isUpdateMode ? "Ошибка обновления" : "Ошибка установки";
    subEl.textContent = isUpdateMode ? "Не удалось завершить обновление." : "Не удалось завершить установку.";
    errEl.textContent = res.message;
    errEl.classList.remove("hidden");
    retryBox.classList.remove("hidden");
  }
}

window.addEventListener("DOMContentLoaded", async () => {
  renderWave();

  const win = getCurrentWindow();
  document.getElementById("win-min").addEventListener("click", async () => {
    try {
      await win.minimize();
    } catch (e) {
      console.error(e);
    }
  });
  document.getElementById("win-close").addEventListener("click", async () => {
    try {
      await win.close();
    } catch (_) {
      // Fallback to native exit if window.close is blocked
    }
    await invoke("cmd_close_installer");
  });

  const detected = await invoke("cmd_detect_existing_install", { customDir: null });
  const installPathInput = document.getElementById("install-path");
  installPathInput.value = detected.install_dir || (await invoke("cmd_default_install_dir"));
  applyUpdateModeUi(detected.found, installPathInput.value, detected.installed_version || "");

  let dirCheckTimer = null;
  installPathInput.addEventListener("input", () => {
    clearTimeout(dirCheckTimer);
    dirCheckTimer = setTimeout(async () => {
      const val = installPathInput.value.trim();
      const info = await invoke("cmd_detect_existing_install", { customDir: val });
      applyUpdateModeUi(info.found, info.install_dir || val, info.installed_version || "");
    }, 200);
  });

  document.getElementById("btn-discord").addEventListener("click", () => invoke("cmd_open_discord"));
  document.getElementById("btn-to-step-2").addEventListener("click", () => goStep(2));
  document.getElementById("btn-back-1").addEventListener("click", () => goStep(1));
  document.getElementById("btn-back-2").addEventListener("click", () => goStep(2));

  document.getElementById("btn-browse").addEventListener("click", async () => {
    const cur = installPathInput.value.trim();
    const chosen = await invoke("cmd_browse_folder", { initial: cur });
    if (chosen) {
      const directInfo = await invoke("cmd_detect_existing_install", { customDir: chosen });
      if (directInfo.found) {
        installPathInput.value = chosen;
        applyUpdateModeUi(true, chosen, directInfo.installed_version || "");
      } else {
        const normalized = chosen.toLowerCase().endsWith("winnolagg")
          ? chosen
          : `${chosen.replace(/[\\\/]+$/, "")}\\WinNoLagg`;
        installPathInput.value = normalized;
        const normInfo = await invoke("cmd_detect_existing_install", { customDir: normalized });
        applyUpdateModeUi(normInfo.found, normalized, normInfo.installed_version || "");
      }
    }
  });

  document.getElementById("btn-start-install").addEventListener("click", runInstallation);
  document.getElementById("btn-retry").addEventListener("click", runInstallation);
  document.getElementById("btn-finish").addEventListener("click", () => {
    const launch = document.getElementById("chk-launch-after").checked;
    invoke("cmd_launch_and_exit", { exePath: installedExePath, launch });
  });
});
