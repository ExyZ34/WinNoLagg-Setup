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
  titleEl.textContent = "Установка WinNoLagg 1.1.0…";
  subEl.textContent = "Копирование WinNoLagg.exe в выбранную папку…";
  fillEl.style.width = "32%";

  const installDir = document.getElementById("install-path").value.trim();
  const desktopShortcut = document.getElementById("chk-desktop").checked;
  const startMenuShortcut = document.getElementById("chk-startmenu").checked;

  setTimeout(() => {
    if (fillEl.style.width === "32%") {
      fillEl.style.width = "72%";
      subEl.textContent = "Создание ярлыков и регистрация версии 1.1.0…";
    }
  }, 450);

  const res = await invoke("cmd_run_install", {
    installDir,
    desktopShortcut,
    startMenuShortcut,
  });

  if (res.ok) {
    installedExePath = res.exe_path;
    fillEl.style.width = "100%";
    titleEl.textContent = "WinNoLagg 1.1.0 установлен!";
    subEl.textContent = res.message;
    finishBox.classList.remove("hidden");
  } else {
    fillEl.style.width = "15%";
    titleEl.textContent = "Ошибка установки";
    subEl.textContent = "Не удалось завершить установку.";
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

  const defDir = await invoke("cmd_default_install_dir");
  document.getElementById("install-path").value = defDir;

  document.getElementById("btn-discord").addEventListener("click", () => invoke("cmd_open_discord"));
  document.getElementById("btn-to-step-2").addEventListener("click", () => goStep(2));
  document.getElementById("btn-back-1").addEventListener("click", () => goStep(1));
  document.getElementById("btn-back-2").addEventListener("click", () => goStep(2));

  document.getElementById("btn-browse").addEventListener("click", async () => {
    const cur = document.getElementById("install-path").value.trim();
    const chosen = await invoke("cmd_browse_folder", { initial: cur });
    if (chosen) {
      const normalized = chosen.toLowerCase().endsWith("winnolagg")
        ? chosen
        : `${chosen.replace(/[\\\/]+$/, "")}\\WinNoLagg`;
      document.getElementById("install-path").value = normalized;
    }
  });

  document.getElementById("btn-start-install").addEventListener("click", runInstallation);
  document.getElementById("btn-retry").addEventListener("click", runInstallation);
  document.getElementById("btn-finish").addEventListener("click", () => {
    const launch = document.getElementById("chk-launch-after").checked;
    invoke("cmd_launch_and_exit", { exePath: installedExePath, launch });
  });
});
