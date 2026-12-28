document.addEventListener("DOMContentLoaded", () => {
    const scanBtn = document.getElementById("scan-btn");
    const shutdownBtn = document.getElementById("shutdown-btn");
    const cleanupBtn = document.getElementById("cleanup-btn");
    const installRecommendationsBtn = document.getElementById("install-recommendations-btn");
    const refreshDepsBtn = document.getElementById("refresh-deps-btn");
    const installDepsBtn = document.getElementById("install-deps-btn");
    const refreshTuningBtn = document.getElementById("refresh-tuning-btn");
    const refreshMaintenanceBtn = document.getElementById("refresh-maintenance-btn");
    const languageBtn = document.getElementById("language-btn");
    const diagnosticModal = document.getElementById("diagnostic-modal");
    const terminalModal = document.getElementById("terminal-modal");
    const terminalBodyEl = document.getElementById("terminal-body");
    const closeTerminalBtn = document.getElementById("close-terminal-modal");
    const pauseLiveBtn = document.getElementById("pause-live-btn");
    let currentLanguage = localStorage.getItem("laptop-analyzer-language") || "es";
    let livePaused = false;

    // Tabs
    const tabButtons = Array.from(document.querySelectorAll(".tab-btn[data-tab]"));
    const tabPanels = Array.from(document.querySelectorAll(".tab-panel[data-tab-panel]"));
    function activateTab(tabName) {
        tabButtons.forEach(btn => btn.classList.toggle("active", btn.dataset.tab === tabName));
        tabPanels.forEach(panel => panel.classList.toggle("active", panel.dataset.tabPanel === tabName));
        localStorage.setItem("pc-analyzer-tab", tabName);
    }
    tabButtons.forEach(btn => btn.addEventListener("click", () => activateTab(btn.dataset.tab)));
    activateTab(localStorage.getItem("pc-analyzer-tab") || "resumen");

    // Per-process token injected by the server. A custom header cannot be sent
    // cross-origin without a preflight, so this blocks other pages and DNS
    // rebinding from driving the API (which can run shell commands).
    const API_TOKEN = (document.querySelector('meta[name="pc-analyzer-token"]') || {}).content || "";
    const TOKEN_HEADER = "X-PC-Analyzer-Token";
    const APP_VERSION = (document.querySelector('meta[name="pc-analyzer-version"]') || {}).content || "";

    function apiFetch(path, options) {
        const opts = Object.assign({}, options || {});
        opts.headers = Object.assign({ [TOKEN_HEADER]: API_TOKEN }, opts.headers || {});
        return fetch(path, opts);
    }

    // System-derived strings (disk models, mount points, package names, command
    // text) must never be parsed as markup.
    function esc(value) {
        return String(value == null ? "" : value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    const translations = {
        es: {
            scan: "Analizar Sistema", scanning: "Analizando...", shutdown: "Apagar", hardware: "Hardware y Estado Actual",
            cpu: "CPU", driver: "Driver", governor: "Gobernador", temperature: "Temperatura", graphics: "Gráficos (GPU)",
            battery: "Batería", charge: "Carga", health: "Salud", wear: "Desgaste", power: "Consumo", diagnostics: "Diagnósticos e Incidencias",
            packages: "Paquetes Recomendados", install: "Instalar", maintenance: "Mantenimiento y Limpieza", cleanupAction: "Ejecutar Limpieza",
            maintenanceNote: "Acciones manuales para liberar caché y conservar el sistema ágil. No se ejecuta nada automáticamente.",
            manager: "Gestor", copy: "Copiar Comando", copied: "¡Copiado!", official: "Oficial", unknown: "Desconocido",
            noProblems: "¡Excelente! No se detectaron problemas de configuración o controladores faltantes.", initialIssues: "No se han encontrado problemas. Haz un escaneo para analizar tu sistema.",
            initialPackages: "No hay recomendaciones de paquetes actualmente.", initialCleanup: "Analiza el sistema para revisar cachés y archivos residuales.",
            noPackages: "No hay paquetes recomendados pendientes de instalar.", noCleanup: "No se detectaron cachés o archivos residuales relevantes.",
            notDetected: "No detectado", noBattery: "No detectada (¿PC de escritorio?)", detail: "Detalle del diagnóstico",
            solution: "Solución recomendada", command: "Comando sugerido", severityHigh: "alta", severityMedium: "media", severityLow: "baja",
            cleanupConfirm: "Se abrirá una terminal para limpiar la caché de usuario, del gestor de paquetes y logs antiguos. ¿Deseas continuar?",
            installConfirm: "Se abrirá una terminal para instalar todos los paquetes recomendados. ¿Deseas continuar?",
            termConnecting: "Conectando a la terminal del sistema...",
            termHint: "Ctrl+C para interrumpir · Esc para cerrar",
            termFinished: "Proceso finalizado",
            termExitCode: "código",
            termError: "No se pudo abrir la terminal del sistema.",
            memory: "Memoria RAM", ramUsed: "En uso", ramAvailable: "Disponible", swap: "Swap",
            liveMonitor: "Monitoreo en Vivo", disk: "Disco (/)", readSpeed: "Lectura", writeSpeed: "Escritura",
            topCpu: "Procesos por CPU", topMemory: "Procesos por Memoria",
            disks: "Discos y Almacenamiento", initialDisk: "Analiza el sistema para ver los discos.",
            diskHealth: "Salud", noHealth: "N/D", usedLabel: "usado",
            tabResumen: "Resumen", tabLive: "En vivo", tabStorage: "Almacenamiento", tabSecurity: "Seguridad", tabPerformance: "Rendimiento", tabMaintenance: "Diagnóstico y Limpieza",
            pauseLive: "Pausar", resumeLive: "Reanudar",
            smartTitle: "S.M.A.R.T. y Salud del Disco", smartNote: "Lectura informativa (solo lectura). Si no hay permisos, se muestra el comando sugerido.", initialSmart: "Analiza el sistema para ver el estado S.M.A.R.T.", refresh: "Actualizar",
            securityTitle: "Seguridad y Red", firewallTitle: "Firewall", updatesTitle: "Actualizaciones", failedUnitsTitle: "Unidades fallidas", dnsTitle: "DNS / Red",
            portsTitle: "Puertos en escucha", portsNote: "Lista de sockets en escucha (local). Revisa exposición en 0.0.0.0/::.",
            thProto: "Proto", thAddress: "Dirección local", thPort: "Puerto", thProcess: "Proceso", thExposure: "Exposición", initialPorts: "Analiza el sistema para ver puertos en escucha.",
            powerProfileTitle: "Perfil de energía", powerProfileNote: "Sugerencia basada en estado actual. Los cambios se aplican con comandos (no desde el navegador).",
            ppSaver: "Ahorro", ppBalanced: "Balanceado", ppPerf: "Rendimiento",
            chargeLimitTitle: "Límite de carga (batería)", chargeLimitNote: "Limitar la carga al 60-80% puede reducir el desgaste de la batería (si tu hardware lo soporta).",
            memAdvisorTitle: "Memoria y Swap", memAdvisorNote: "Recomendaciones basadas en el uso actual (sin ejecutar nada).", initialMemAdvisor: "Analiza el sistema para ver recomendaciones.",
            bootTitle: "Arranque (systemd-analyze)",
            exportTitle: "Exportar paquetes", exportNote: "Descarga listados de paquetes (solo lectura, generado en el navegador).",
            orphansTitle: "Paquetes huérfanos", orphansNote: "Dependencias instaladas que ya no son requeridas (pacman -Qdtq).",
            depsTitle: "Dependencias del sistema", depsRefresh: "Comprobar", depsInstall: "Instalar faltantes",
            depsNote: "Códecs multimedia, fuentes y herramientas de disco de uso diario. No se instala nada automáticamente.",
            depsInitial: "Pulsa «Comprobar» para revisar las dependencias del sistema.",
            depsNoMissing: "Todas las dependencias disponibles están instaladas.",
            depsMissing: "faltantes", depsInstalled: "instaladas", depsUnavailable: "no disponibles",
            depsEulaConfirm: "Algunas fuentes (Microsoft Core Fonts) requieren aceptar una licencia (EULA). ¿Aceptas la EULA e instalas las dependencias faltantes?",
            depsInstallConfirm: "Se abrirá una terminal para instalar las dependencias faltantes. ¿Deseas continuar?",
            tuningTitle: "Acciones de rendimiento (generadas)", tuningNote: "Comandos sugeridos según tu sistema. No se ejecuta nada automáticamente; revisa cada acción antes de usarla.",
            tuningInitial: "Pulsa «Comprobar» para generar las acciones de rendimiento.", tuningEmpty: "No hay acciones sugeridas para este sistema.",
            tuningRun: "Ejecutar", tuningUndo: "Deshacer",
            maintActionsTitle: "Actualizaciones, respaldos e inicio", maintActionsNote: "Acciones sugeridas (respaldo, actualización y servicios de inicio). Nada se ejecuta automáticamente.",
            maintActionsInitial: "Pulsa «Comprobar» para ver acciones de mantenimiento.", maintActionsEmpty: "No hay acciones sugeridas.",
            rebootRequired: "Se recomienda reiniciar el sistema.", rebootNotRequired: "No se detecta reinicio pendiente.",
            noData: "Sin datos disponibles.", noFailedUnits: "Sin unidades fallidas."
        },
        en: {
            scan: "Scan System", scanning: "Scanning...", shutdown: "Shutdown", hardware: "Hardware and Current Status",
            cpu: "CPU", driver: "Driver", governor: "Governor", temperature: "Temperature", graphics: "Graphics (GPU)",
            battery: "Battery", charge: "Charge", health: "Health", wear: "Wear", power: "Power draw", diagnostics: "Diagnostics and Issues",
            packages: "Recommended Packages", install: "Install", maintenance: "Maintenance and Cleanup", cleanupAction: "Run Cleanup",
            maintenanceNote: "Manual actions to free cache and keep the system responsive. Nothing runs automatically.",
            manager: "Package manager", copy: "Copy Command", copied: "Copied!", official: "Official", unknown: "Unknown",
            noProblems: "Excellent! No configuration problems or missing drivers were detected.", initialIssues: "No problems found. Scan your system to begin.",
            initialPackages: "There are currently no package recommendations.", initialCleanup: "Scan the system to review caches and residual files.",
            noPackages: "There are no recommended packages pending installation.", noCleanup: "No relevant caches or residual files were detected.",
            notDetected: "Not detected", noBattery: "Not detected (desktop PC?)", detail: "Diagnostic details",
            solution: "Recommended solution", command: "Suggested command", severityHigh: "high", severityMedium: "medium", severityLow: "low",
            cleanupConfirm: "A terminal will open to clean the user cache, package-manager cache, and old logs. Continue?",
            installConfirm: "A terminal will open to install all recommended packages. Continue?",
            termConnecting: "Connecting to the system terminal...",
            termHint: "Ctrl+C to interrupt · Esc to close",
            termFinished: "Process finished",
            termExitCode: "code",
            termError: "Could not open the system terminal.",
            memory: "Memory (RAM)", ramUsed: "Used", ramAvailable: "Available", swap: "Swap",
            liveMonitor: "Live Monitor", disk: "Disk (/)", readSpeed: "Read", writeSpeed: "Write",
            topCpu: "Top CPU processes", topMemory: "Top memory processes",
            disks: "Disks and Storage", initialDisk: "Scan the system to see the disks.",
            diskHealth: "Health", noHealth: "N/D", usedLabel: "used",
            tabResumen: "Overview", tabLive: "Live", tabStorage: "Storage", tabSecurity: "Security", tabPerformance: "Performance", tabMaintenance: "Diagnostics & Cleanup",
            pauseLive: "Pause", resumeLive: "Resume",
            smartTitle: "S.M.A.R.T. & Disk Health", smartNote: "Read-only information. If permissions are missing, a suggested command is shown.", initialSmart: "Scan the system to see S.M.A.R.T. status.", refresh: "Refresh",
            securityTitle: "Security & Network", firewallTitle: "Firewall", updatesTitle: "Updates", failedUnitsTitle: "Failed units", dnsTitle: "DNS / Network",
            portsTitle: "Listening ports", portsNote: "Local listening sockets. Review exposure on 0.0.0.0/::.",
            thProto: "Proto", thAddress: "Local address", thPort: "Port", thProcess: "Process", thExposure: "Exposure", initialPorts: "Scan the system to see listening ports.",
            powerProfileTitle: "Power profile", powerProfileNote: "Suggestion based on current state. Changes are applied via commands (not from the browser).",
            ppSaver: "Power saver", ppBalanced: "Balanced", ppPerf: "Performance",
            chargeLimitTitle: "Battery charge limit", chargeLimitNote: "Limiting charge to 60-80% can reduce battery wear (if your hardware supports it).",
            memAdvisorTitle: "Memory & Swap", memAdvisorNote: "Recommendations based on current usage (no automatic changes).", initialMemAdvisor: "Scan the system to see recommendations.",
            bootTitle: "Boot (systemd-analyze)",
            exportTitle: "Export packages", exportNote: "Download package lists (read-only, generated in the browser).",
            orphansTitle: "Orphaned packages", orphansNote: "Installed dependencies no longer required (pacman -Qdtq).",
            depsTitle: "System dependencies", depsRefresh: "Check", depsInstall: "Install missing",
            depsNote: "Everyday multimedia codecs, fonts and disk tools. Nothing is installed automatically.",
            depsInitial: "Press \"Check\" to review system dependencies.",
            depsNoMissing: "All available dependencies are installed.",
            depsMissing: "missing", depsInstalled: "installed", depsUnavailable: "unavailable",
            depsEulaConfirm: "Some fonts (Microsoft Core Fonts) require accepting a license (EULA). Accept the EULA and install missing dependencies?",
            depsInstallConfirm: "A terminal will open to install missing dependencies. Continue?",
            tuningTitle: "Performance actions (generated)", tuningNote: "Commands suggested for your system. Nothing runs automatically; review each action before using it.",
            tuningInitial: "Press \"Check\" to generate performance actions.", tuningEmpty: "No suggested actions for this system.",
            tuningRun: "Run", tuningUndo: "Undo",
            maintActionsTitle: "Updates, backups and startup", maintActionsNote: "Suggested actions (backup, updates and startup services). Nothing runs automatically.",
            maintActionsInitial: "Press \"Check\" to see maintenance actions.", maintActionsEmpty: "No suggested actions.",
            rebootRequired: "A system reboot is recommended.", rebootNotRequired: "No pending reboot detected.",
            noData: "No data available.", noFailedUnits: "No failed units."
        }
    };

    const issueTranslations = {
        "Failed Systemd Services": ["Servicios systemd fallidos", "One or more system services failed to start.", "Run `systemctl --failed` to identify the failed units and investigate their logs."],
        "Conflicting Power Management Daemons": ["Gestores de energía en conflicto", "Hay varios gestores de energía activos; pueden cambiar la política de CPU continuamente y aumentar el consumo.", "Mantén activo un solo gestor. Deshabilita los demás con `sudo systemctl disable --now servicio`."],
        "No Power Management Daemon Active": ["No hay un gestor de energía activo", "Ningún servicio de gestión de energía está activo, por lo que el portátil puede consumir más batería.", "Instala y activa un solo gestor compatible, como TLP o power-profiles-daemon."],
        "SSD Periodic Trim Disabled": ["TRIM periódico del SSD desactivado", "El sistema no ejecuta mantenimiento periódico del SSD.", "Activa el temporizador con `sudo systemctl enable --now fstrim.timer`."],
        "Missing Intel VA-API Hardware Video Decoding Drivers": ["Faltan controladores Intel VA-API", "La reproducción de vídeo puede usar la CPU en lugar de la aceleración de hardware.", "Instala el controlador VA-API disponible para tu generación Intel y reinicia el navegador."],
        "Missing AMD VA-API Drivers": ["Faltan controladores AMD VA-API", "La GPU AMD no tiene instalado el controlador de aceleración de vídeo recomendado.", "Instala el paquete VA-API sugerido y verifica la aceleración en tu navegador."],
        "Missing NVIDIA Drivers": ["Faltan controladores NVIDIA", "Se detectó una GPU NVIDIA sin el controlador propietario instalado.", "Instala el controlador recomendado por tu distribución y reinicia el equipo."],
        "Intel Thermal Daemon Not Installed": ["Falta thermald", "El daemon térmico ayuda a evitar temperaturas excesivas en procesadores Intel.", "Instala thermald y activa su servicio desde el comando sugerido."],
        "Intel Thermal Daemon Installed but Inactive": ["thermald está inactivo", "thermald está instalado pero no está ejecutándose.", "Activa el servicio con `sudo systemctl enable --now thermald`."],
        "Orphaned Packages Found": ["Hay paquetes huérfanos", "Se detectaron dependencias que ya no parecen necesarias.", "Revisa la lista y elimínalas con el gestor de paquetes antes de confirmar." ]
    };

    function t(key) {
        return translations[currentLanguage][key] || translations.es[key] || key;
    }

    function applyLanguage() {
        document.documentElement.lang = currentLanguage;
        document.querySelectorAll("[data-i18n]").forEach(element => {
            element.textContent = t(element.dataset.i18n);
        });
        document.title = "PC Analyzer - Linux";
        languageBtn.textContent = currentLanguage === "es" ? "EN" : "ES";
        languageBtn.setAttribute("aria-label", currentLanguage === "es" ? "Switch to English" : "Cambiar a español");
        document.getElementById("diagnostic-modal-title").textContent = t("detail");
        document.getElementById("diagnostic-solution-label").textContent = t("solution");
        document.getElementById("diagnostic-command-label").textContent = t("command");
        if (typeof syncPauseLiveButton === "function") syncPauseLiveButton();
        if (typeof bindCommandButtons === "function") bindCommandButtons(document);
    }

    function localizeIssue(issue) {
        const translated = issueTranslations[issue.title];
        if (currentLanguage === "es" && translated) {
            return { ...issue, title: translated[0], description: translated[1], fix: translated[2] };
        }
        return issue;
    }

    function formatBytes(bytes) {
        if (!bytes && bytes !== 0) return "N/D";
        const units = ["B", "KB", "MB", "GB", "TB"];
        let value = bytes;
        let unit = 0;
        while (value >= 1024 && unit < units.length - 1) {
            value /= 1024;
            unit++;
        }
        return `${value.toFixed(1)} ${units[unit]}`;
    }

    function formatSpeed(bytesPerSec) {
        return `${formatBytes(bytesPerSec)}/s`;
    }

    // Send heartbeat pings to the server
    function sendHeartbeat() {
        apiFetch("/api/heartbeat", { method: "POST" }).catch(() => {
            // Ignore connection errors if server is stopping
        });
    }
    // Start heartbeat immediately and ping every 3 seconds
    sendHeartbeat();
    setInterval(sendHeartbeat, 3000);

    // Fetch and render data
    async function triggerScan() {
        scanBtn.disabled = true;
        scanBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> ${t("scanning")}`;
        
        try {
            const res = await apiFetch("/api/scan");
            if (!res.ok) throw new Error("Error al analizar el equipo");
            const data = await res.json();
            
            renderDashboard(data);
        } catch (error) {
            alert("No se pudo escanear el sistema: " + error.message);
        } finally {
            scanBtn.disabled = false;
            scanBtn.innerHTML = `<i class="fa-solid fa-sync"></i> ${t("scan")}`;
        }
    }


    function setText(id, value) {
        const el = document.getElementById(id);
        if (el) el.textContent = value;
    }

    function renderSecurity(data) {
        const sec = data.security || {};
        const fw = sec.firewall || {};
        setText('firewall-status', fw.name ? `${fw.name}: ${fw.active ? 'active' : 'inactive'}` : t('noData'));
        setText('firewall-detail', fw.detail || '-');

        const upd = sec.updates || {};
        if (upd.pending === null || upd.pending === undefined) {
            setText('updates-status', t('noData'));
            setText('updates-detail', upd.detail || '-');
        } else {
            setText('updates-status', `${upd.pending} ${currentLanguage === 'es' ? 'pendientes' : 'pending'}`);
            setText('updates-detail', upd.detail || '-');
        }

        const failed = sec.failed_units || [];
        setText('failed-units-status', failed.length ? `${failed.length}` : (currentLanguage === 'es' ? '0 (OK)' : '0 (OK)'));
        const failedList = document.getElementById('failed-units-list');
        if (failedList) {
            failedList.innerHTML = '';
            if (!failed.length) {
                failedList.innerHTML = `<div class="mini-row"><span class="muted">${esc(t('noFailedUnits'))}</span></div>`;
            } else {
                failed.forEach(u => {
                    const row = document.createElement('div');
                    row.className = 'mini-row';
                    row.innerHTML = `<span>${esc(u)}</span><span class="muted">failed</span>`;
                    failedList.appendChild(row);
                });
            }
        }

        const dns = sec.dns || {};
        setText('dns-status', dns.resolver || t('noData'));
        setText('dns-detail', (dns.servers && dns.servers.length) ? dns.servers.join(', ') : '-');

        const portsBody = document.getElementById('ports-table-body');
        if (portsBody) {
            const ports = sec.ports || [];
            portsBody.innerHTML = '';
            if (!ports.length) {
                portsBody.innerHTML = `<tr><td colspan="5" class="muted-cell">${esc(t('noData'))}</td></tr>`;
            } else {
                ports.forEach(p => {
                    const tr = document.createElement('tr');
                    const badge = p.exposure === 'public'
                        ? '<span class="badge badge-high">public</span>'
                        : (p.exposure === 'local' ? '<span class="badge badge-official">local</span>' : '<span class="badge badge-medium">network</span>');
                    tr.innerHTML = `<td>${esc(p.proto || '')}</td><td>${esc(p.address || '')}</td><td>${esc(p.port || '')}</td><td>${esc(p.process || '-')}</td><td>${badge}</td>`;
                    portsBody.appendChild(tr);
                });
            }
        }
    }

    function renderPerformance(data) {
        const perf = data.performance || {};
        const boot = perf.boot || {};
        setText('boot-time', boot.total || t('noData'));
        const blameList = document.getElementById('boot-blame-list');
        if (blameList) {
            blameList.innerHTML = '';
            const items = boot.blame || [];
            if (!items.length) {
                blameList.innerHTML = `<div class="mini-row"><span class="muted">${esc(t('noData'))}</span></div>`;
            } else {
                items.forEach(it => {
                    const row = document.createElement('div');
                    row.className = 'mini-row';
                    row.innerHTML = `<span>${esc(it.unit)}</span><span class="muted">${esc(it.time)}</span>`;
                    blameList.appendChild(row);
                });
            }
        }

        const limit = perf.charge_limit || {};
        const limitText = limit.supported
            ? (limit.value !== null && limit.value !== undefined ? `${limit.value}% (${limit.battery})` : `${t('noData')} (${limit.battery || ''})`)
            : (currentLanguage === 'es' ? 'No soportado / no expuesto por el kernel' : 'Not supported / not exposed by kernel');
        setText('charge-limit-current', (currentLanguage === 'es' ? 'Límite actual: ' : 'Current limit: ') + limitText);
        const slider = document.getElementById('charge-limit-slider');
        const sliderVal = document.getElementById('charge-limit-value');
        const cmdBox = document.getElementById('charge-limit-cmd');
        const copyLimitBtn = document.getElementById('copy-charge-limit-btn');
        if (slider && sliderVal && cmdBox) {
            const supportedBat = limit.supported ? (limit.battery || 'BAT0') : null;
            const updateCmd = () => {
                const v = slider.value;
                sliderVal.textContent = `${v}%`;
                if (!supportedBat) {
                    const msg = currentLanguage === 'es'
                        ? 'No se detectó un control de límite de carga compatible en este sistema.'
                        : 'No compatible charge-limit control was detected on this system.';
                    cmdBox.textContent = msg;
                    slider.disabled = true;
                    if (copyLimitBtn) {
                        copyLimitBtn.setAttribute('data-cmd', '');
                        copyLimitBtn.disabled = true;
                    }
                    return;
                }
                slider.disabled = false;
                const cmd = `echo ${v} | sudo tee /sys/class/power_supply/${supportedBat}/charge_control_end_threshold`;
                cmdBox.textContent = cmd;
                if (copyLimitBtn) {
                    copyLimitBtn.setAttribute('data-cmd', cmd);
                    copyLimitBtn.disabled = false;
                }
            };
            slider.oninput = updateCmd;
            if (limit.supported && typeof limit.value === 'number') {
                slider.value = String(limit.value);
            }
            updateCmd();
        }

        const mem = data.memory || {};
        const zram = perf.zram || {};
        const advisor = document.getElementById('mem-advisor');
        if (advisor) {
            advisor.innerHTML = '';
            const rows = [];
            if (mem.present) {
                rows.push({
                    title: currentLanguage === 'es' ? 'Uso de RAM' : 'RAM usage',
                    desc: `${formatBytes(mem.used)} / ${formatBytes(mem.total)} (${mem.percent}%)`,
                    badge: mem.percent > 85 ? 'high' : (mem.percent > 70 ? 'medium' : 'low')
                });
                const swapDesc = mem.swap_total > 0 ? `${formatBytes(mem.swap_used)} / ${formatBytes(mem.swap_total)} (${mem.swap_percent}%)` : (currentLanguage === 'es' ? 'Sin swap detectada' : 'No swap detected');
                rows.push({ title: 'Swap', desc: swapDesc, badge: mem.swap_percent > 50 ? 'medium' : 'low' });
            }
            rows.push({
                title: 'Zram',
                desc: zram.active ? (zram.detail || 'active') : (currentLanguage === 'es' ? 'No detectada' : 'Not detected'),
                badge: zram.active ? 'official' : 'low'
            });
            if (perf.swappiness !== null && perf.swappiness !== undefined) {
                rows.push({ title: 'Swappiness', desc: String(perf.swappiness), badge: (perf.swappiness > 60 ? 'medium' : 'low') });
            }
            rows.forEach(r => {
                const item = document.createElement('div');
                item.className = 'issue-item';
                item.innerHTML = `
                    <div class="issue-content">
                        <div class="issue-header">
                            <span class="badge badge-${esc(r.badge)}">${esc(r.badge)}</span>
                            <span class="issue-title">${esc(r.title)}</span>
                        </div>
                        <p class="issue-desc">${esc(r.desc)}</p>
                    </div>`;
                advisor.appendChild(item);
            });
            const cmd = document.createElement('div');
            cmd.className = 'inline-actions';
            cmd.innerHTML = `
                <button class="btn btn-outline btn-sm copy-action-btn" data-cmd="cat /proc/sys/vm/swappiness"><i class="fa-solid fa-copy"></i> swappiness</button>
                <button class="btn btn-outline btn-sm copy-action-btn" data-cmd="sudo sysctl vm.swappiness=10"><i class="fa-solid fa-copy"></i> set 10</button>
                <button class="btn btn-outline btn-sm copy-action-btn" data-cmd="sudo sync; echo 3 | sudo tee /proc/sys/vm/drop_caches"><i class="fa-solid fa-copy"></i> drop caches</button>`;
            advisor.appendChild(cmd);
        }

        // power profile current
        const pp = (data.packages && data.packages['power-profiles-daemon'] && data.packages['power-profiles-daemon'].installed) ? 'power-profiles-daemon' : (data.packages && data.packages['tlp'] && data.packages['tlp'].installed ? 'tlp' : 'unknown');
        setText('power-profile-current', `${currentLanguage === 'es' ? 'Gestor detectado' : 'Detected manager'}: ${pp} · ${t('governor')}: ${ (data.cpu && data.cpu.governor) || '-' }`);
    }

    function renderStorageExtra(data) {
        const extra = data.storage_extra || {};
        const smartList = document.getElementById('smart-list');
        if (smartList) {
            const disks = extra.smart || [];
            smartList.innerHTML = '';
            if (!disks.length) {
                smartList.innerHTML = `<div class="empty-state"><i class="fa-solid fa-heart-pulse"></i><p>${esc(t('noData'))}</p></div>`;
            } else {
                disks.forEach(d => {
                    const item = document.createElement('div');
                    item.className = 'issue-item';
                    const healthClass = (d.health === 'PASSED') ? 'official' : (d.health === 'FAILED' ? 'high' : 'low');
                    const metrics = [];
                    if (d.temperature) metrics.push(`Temp: ${esc(String(d.temperature))}°C`);
                    if (d.power_on_hours) metrics.push(`POH: ${esc(String(d.power_on_hours))}`);
                    if (d.reallocated_sectors) metrics.push(`Reallocated: ${esc(String(d.reallocated_sectors))}`);
                    if (d.wear) metrics.push(`Wear: ${esc(String(d.wear))}%`);
                    const desc = metrics.length ? metrics.join(' · ') : (d.note || t('noData'));
                    item.innerHTML = `
                        <div class="issue-content">
                            <div class="issue-header">
                                <span class="badge badge-${healthClass}">${esc(d.health || 'N/D')}</span>
                                <span class="issue-title">${esc(d.model || d.device)} <span style="color:var(--text-secondary); font-weight:400;">(${esc(d.device)})</span></span>
                            </div>
                            <p class="issue-desc">${esc(desc)}</p>
                        </div>
                        <button class="btn btn-outline btn-sm copy-action-btn" data-cmd="sudo smartctl -a ${esc(d.device)}"><i class="fa-solid fa-copy"></i> smartctl</button>`;
                    smartList.appendChild(item);
                });
            }
        }

        const orphans = extra.orphans || [];
        const orphansList = document.getElementById('orphans-list');
        if (orphansList) {
            orphansList.innerHTML = '';
            if (!orphans.length) {
                orphansList.innerHTML = `<div class="mini-row"><span class="muted">${esc(currentLanguage === 'es' ? 'Sin huérfanos.' : 'No orphans.')}</span></div>`;
            } else {
                orphans.slice(0, 30).forEach(p => {
                    const row = document.createElement('div');
                    row.className = 'mini-row';
                    row.innerHTML = `<span>${esc(p)}</span>`;
                    orphansList.appendChild(row);
                });
            }
        }
    }

    function downloadTextFile(filename, content) {
        const blob = new Blob([content], {type: 'text/plain;charset=utf-8'});
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    }

    function renderExports(data) {
        const exports = data.exports || {explicit: [], aur_foreign: []};
        const status = document.getElementById('export-status');
        if (status) {
            status.textContent = `${(exports.explicit||[]).length} explicit · ${(exports.aur_foreign||[]).length} AUR/foreign`;
        }
        const btnE = document.getElementById('export-explicit-btn');
        const btnA = document.getElementById('export-aur-btn');
        if (btnE) btnE.onclick = () => downloadTextFile('pkglist-qqe.txt', (exports.explicit||[]).join('\n') + (exports.explicit && exports.explicit.length ? '\n' : ''));
        if (btnA) btnA.onclick = () => downloadTextFile('aurlist-qqm.txt', (exports.aur_foreign||[]).join('\n') + (exports.aur_foreign && exports.aur_foreign.length ? '\n' : ''));
    }

    function bindCommandButtons(root=document) {
        root.querySelectorAll(".copy-action-btn").forEach(btn => {
            const cmd = btn.getAttribute("data-cmd") || "";

            // Add "Run in terminal" button next to copy buttons (when missing)
            if (!btn.dataset.runAdded && cmd && !btn.classList.contains("no-run")) {
                const runBtn = document.createElement("button");
                runBtn.className = "btn btn-outline btn-sm run-action-btn";
                runBtn.setAttribute("data-run-cmd", cmd);
                runBtn.innerHTML = `<i class="fa-solid fa-terminal"></i> <span>${currentLanguage === "es" ? "Ejecutar" : "Run"}</span>`;
                runBtn.addEventListener("click", () => startTerminalRun("run", runBtn.getAttribute("data-run-cmd") || cmd, runBtn));
                btn.insertAdjacentElement("afterend", runBtn);
                btn.dataset.runAdded = "1";
            } else if (btn.dataset.runAdded === "1") {
                // keep run command in sync (e.g. charge limit slider)
                const next = btn.nextElementSibling;
                if (next && next.classList.contains("run-action-btn")) {
                    next.setAttribute("data-run-cmd", cmd);
                    next.disabled = !cmd || btn.disabled;
                    const label = next.querySelector('span');
                    if (label) label.textContent = currentLanguage === "es" ? "Ejecutar" : "Run";
                }
            }

            if (btn.dataset.bound === "1") return;
            btn.dataset.bound = "1";
            btn.addEventListener("click", () => {
                const cmdNow = btn.getAttribute("data-cmd") || "";
                navigator.clipboard.writeText(cmdNow).then(() => {
                    const originalText = btn.innerHTML;
                    btn.innerHTML = `<i class="fa-solid fa-check"></i> ${t("copied")}`;
                    btn.style.backgroundColor = "var(--success)";
                    btn.style.color = "#fff";
                    setTimeout(() => {
                        btn.innerHTML = originalText;
                        btn.style.backgroundColor = "";
                        btn.style.color = "";
                    }, 1500);
                }).catch(err => {
                    alert("Error al copiar: " + err);
                });
            });
        });
    }
    function renderDashboard(data) {
        if (data.system) {
            applyDistroTheme(data.system.distribution_id);
            document.getElementById("system-subtitle").textContent =
                `${data.system.distribution} · ${t("manager")}: ${data.system.package_manager}`;
        }

        // Render CPU
        document.getElementById("cpu-model").textContent = data.cpu.model || t("notDetected");
        document.getElementById("cpu-driver").textContent = data.cpu.driver || t("notDetected");
        document.getElementById("cpu-gov").textContent = data.cpu.governor || t("notDetected");
        document.getElementById("cpu-temp").textContent = data.cpu.temp ? `${data.cpu.temp} °C` : "N/D";

        // Render GPU
        const gpuContainer = document.getElementById("gpu-container");
        gpuContainer.innerHTML = "";
        if (data.gpus && data.gpus.length > 0) {
            data.gpus.forEach(gpu => {
                const p = document.createElement("p");
                p.className = "stat-value";
                p.style.fontSize = "0.95rem";
                p.innerHTML = `<i class="fa-solid fa-microchip"></i> ${esc(gpu.name)}`;
                gpuContainer.appendChild(p);
            });
        } else {
            gpuContainer.innerHTML = `<p class="stat-value">${t("notDetected")}</p>`;
        }

        // Render Battery
        const bat = data.battery;
        if (bat.present) {
            document.getElementById("bat-status").textContent = translateStatus(bat.status);
            document.getElementById("bat-charge").textContent = `${bat.charge}%`;
            document.getElementById("bat-health").textContent = `${bat.health}% (${t("wear")}: ${bat.wear}%)`;
            document.getElementById("bat-draw").textContent = bat.power_draw > 0 ? `${bat.power_draw} W` : "N/D";
            
            const progress = document.getElementById("bat-progress");
            progress.style.width = `${bat.charge}%`;
            if (bat.charge < 20) {
                progress.style.backgroundColor = "var(--danger)";
            } else if (bat.charge < 60) {
                progress.style.backgroundColor = "var(--warning)";
            } else {
                progress.style.backgroundColor = "var(--success)";
            }
        } else {
            document.getElementById("bat-status").textContent = t("noBattery");
            document.getElementById("bat-charge").textContent = "N/D";
            document.getElementById("bat-health").textContent = "N/D";
            document.getElementById("bat-draw").textContent = "N/D";
            document.getElementById("bat-progress").style.width = "0%";
        }

        // Render RAM
        const mem = data.memory;
        if (mem && mem.present) {
            document.getElementById("ram-status").textContent = `${mem.percent}% (${formatBytes(mem.used)} / ${formatBytes(mem.total)})`;
            document.getElementById("ram-used").textContent = `${formatBytes(mem.used)} (${mem.percent}%)`;
            document.getElementById("ram-available").textContent = formatBytes(mem.available);
            document.getElementById("swap-status").textContent = mem.swap_total > 0
                ? `${formatBytes(mem.swap_used)} / ${formatBytes(mem.swap_total)} (${mem.swap_percent}%)`
                : t("notDetected");
            const ramProgress = document.getElementById("ram-progress");
            ramProgress.style.width = `${mem.percent}%`;
            if (mem.percent > 85) {
                ramProgress.style.backgroundColor = "var(--danger)";
            } else if (mem.percent > 70) {
                ramProgress.style.backgroundColor = "var(--warning)";
            } else {
                ramProgress.style.backgroundColor = "var(--success)";
            }
        } else {
            document.getElementById("ram-status").textContent = t("notDetected");
            document.getElementById("ram-used").textContent = "N/D";
            document.getElementById("ram-available").textContent = "N/D";
            document.getElementById("swap-status").textContent = "N/D";
            document.getElementById("ram-progress").style.width = "0%";
        }

        // Render Disks & filesystem usage
        const disksList = document.getElementById("disks-list");
        disksList.innerHTML = "";
        if (data.disks && data.disks.length > 0) {
            data.disks.forEach(disk => {
                const item = document.createElement("div");
                item.className = "disk-item";
                const healthBadge = disk.health
                    ? `<span class="badge ${disk.health === "PASSED" ? "badge-official" : "badge-high"}">${t("diskHealth")}: ${disk.health}</span>`
                    : `<span class="badge badge-low">${t("diskHealth")}: ${t("noHealth")}</span>`;
                const typeLabel = { nvme: "NVMe", ssd: "SSD", hdd: "HDD" }[disk.type] || disk.type;
                item.innerHTML = `
                    <div class="disk-info">
                        <i class="fa-solid fa-hard-drive"></i>
                        <div>
                            <h4>${esc(disk.model)}</h4>
                            <p>/dev/${esc(disk.name)} · ${esc(typeLabel)} · ${formatBytes(disk.size)}</p>
                        </div>
                    </div>
                    ${healthBadge}
                `;
                disksList.appendChild(item);
            });
        } else {
            disksList.innerHTML = `
                <div class="empty-state">
                    <i class="fa-solid fa-hard-drive"></i>
                    <p>${t("notDetected")}</p>
                </div>
            `;
        }

        const fsContainer = document.getElementById("fs-usage");
        fsContainer.innerHTML = "";
        if (data.filesystems && data.filesystems.length > 0) {
            data.filesystems.forEach(fs => {
                const row = document.createElement("div");
                row.className = "fs-row";
                const pct = fs.percent;
                let barColor = "var(--success)";
                if (pct > 85) barColor = "var(--danger)";
                else if (pct > 70) barColor = "var(--warning)";
                row.innerHTML = `
                    <div class="fs-row-header">
                        <span class="fs-mount">${esc(fs.mount)}</span>
                        <span class="fs-meta">${formatBytes(fs.used)} / ${formatBytes(fs.total)} (${pct}% ${t("usedLabel")})</span>
                    </div>
                    <div class="progress-bar-container">
                        <div class="progress-bar" style="width:${pct}%; background-color: ${barColor};"></div>
                    </div>
                `;
                fsContainer.appendChild(row);
            });
        }

        // Render Issues
        const issuesList = document.getElementById("issues-list");
        issuesList.innerHTML = "";
        if (data.issues && data.issues.length > 0) {
            data.issues.forEach(issue => {
                const localizedIssue = localizeIssue(issue);
                const item = document.createElement("div");
                item.className = "issue-item diagnostic-item";
                item.tabIndex = 0;
                
                let btnHtml = "";
                if (issue.fix_cmd) {
                    btnHtml = `<button class="btn btn-primary btn-sm copy-action-btn" data-cmd="${esc(issue.fix_cmd)}"><i class="fa-solid fa-copy"></i> ${t("copy")}</button>`;
                }
                
                item.innerHTML = `
                    <div class="issue-content">
                        <div class="issue-header">
                            <span class="badge badge-${issue.severity}">${t(`severity${issue.severity[0].toUpperCase()}${issue.severity.slice(1)}`)}</span>
                            <span class="issue-title">${esc(localizedIssue.title)}</span>
                        </div>
                        <p class="issue-desc">${esc(localizedIssue.description)}</p>
                    </div>
                    ${btnHtml}
                `;
                item.addEventListener("click", event => {
                    if (!event.target.closest("button")) openDiagnosticModal(issue);
                });
                item.addEventListener("keydown", event => {
                    if (event.key === "Enter" || event.key === " ") openDiagnosticModal(issue);
                });
                issuesList.appendChild(item);
            });
        } else {
            issuesList.innerHTML = `
                <div class="empty-state">
                    <i class="fa-solid fa-circle-check" style="color: var(--success); opacity: 1;"></i>
                    <p>${t("noProblems")}</p>
                </div>
            `;
        }

        // Render Recommendations
        const recsList = document.getElementById("recs-list");
        recsList.innerHTML = "";
        installRecommendationsBtn.disabled = !(data.recommendations && data.recommendations.length > 0);
        if (data.recommendations && data.recommendations.length > 0) {
            data.recommendations.forEach(rec => {
                const item = document.createElement("div");
                item.className = "rec-item";
                
                let sourceBadge = "";
                if (rec.source === "aur") {
                    sourceBadge = `<span class="badge badge-aur">AUR</span>`;
                } else if (rec.source === "official") {
                    sourceBadge = `<span class="badge badge-official">${t("official")}</span>`;
                } else {
                    sourceBadge = `<span class="badge badge-low">${t("unknown")}</span>`;
                }

                item.innerHTML = `
                    <div class="rec-info">
                        <h4>${esc(rec.package)}</h4>
                        <p>${esc(rec.description)}</p>
                    </div>
                    <div class="rec-actions">
                        ${sourceBadge}
                        <button class="btn btn-outline btn-sm copy-action-btn" data-cmd="${esc(rec.install_cmd)}">
                            <i class="fa-solid fa-copy"></i> ${t("copy")}
                        </button>
                    </div>
                `;
                recsList.appendChild(item);
            });
        } else {
            recsList.innerHTML = `
                <div class="empty-state">
                    <i class="fa-solid fa-box-open"></i>
                    <p>${t("noPackages")}</p>
                </div>
            `;
        }

        // Render cache and residual file cleanup actions
        const cleanupList = document.getElementById("cleanup-list");
        cleanupList.innerHTML = "";
        if (data.cleanup && data.cleanup.length > 0) {
            data.cleanup.forEach(item => {
                const cleanupItem = document.createElement("div");
                cleanupItem.className = "issue-item cleanup-item";
                cleanupItem.innerHTML = `
                    <div class="issue-content">
                        <div class="issue-header">
                            <span class="badge badge-${item.severity}">${item.severity}</span>
                            <span class="issue-title">${esc(item.title)}</span>
                        </div>
                        <p class="issue-desc">${esc(item.description)}</p>
                    </div>
                    <button class="btn btn-outline btn-sm copy-action-btn" data-cmd="${esc(item.command)}">
                        <i class="fa-solid fa-copy"></i> ${t("copy")}
                    </button>
                `;
                cleanupList.appendChild(cleanupItem);
            });
        } else {
            cleanupList.innerHTML = `
                <div class="empty-state">
                    <i class="fa-solid fa-circle-check" style="color: var(--success); opacity: 1;"></i>
                    <p>${t("noCleanup")}</p>
                </div>
            `;
        }

        renderSecurity(data);
        renderPerformance(data);
        renderStorageExtra(data);
        renderExports(data);

        applyLanguage();

        bindCommandButtons(document);
    }

    // ---------- Live Monitor ----------
    const liveCpuHistory = [];
    const liveRamHistory = [];

    function resolveColor(name) {
        let color = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
        if (!color) color = "#6366f1";
        const hexMatch = color.match(/^#?([a-f0-9]{3}|[a-f0-9]{6})$/i);
        if (hexMatch) {
            let hex = hexMatch[1];
            if (hex.length === 3) hex = hex.split("").map(c => c + c).join("");
            const r = parseInt(hex.slice(0, 2), 16);
            const g = parseInt(hex.slice(2, 4), 16);
            const b = parseInt(hex.slice(4, 6), 16);
            return `rgba(${r}, ${g}, ${b}, 1)`;
        }
        if (color.startsWith("rgb(")) {
            return color.replace("rgb(", "rgba(").replace(")", ", 1)");
        }
        return color;
    }

    function withAlpha(color, alpha) {
        return color.replace(/,\s*1\)$/, `, ${alpha})`);
    }

    function drawLiveChart(canvas, values, color) {
        const ctx = canvas.getContext("2d");
        const w = canvas.width;
        const h = canvas.height;
        ctx.clearRect(0, 0, w, h);
        if (!values || values.length < 2) return;

        ctx.strokeStyle = "rgba(255,255,255,0.06)";
        ctx.lineWidth = 1;
        for (let i = 0; i <= 4; i++) {
            const y = 8 + (i * (h - 16)) / 4;
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
            ctx.stroke();
        }

        const points = values.slice(-60);
        const step = points.length > 1 ? (w - 8) / (points.length - 1) : 0;
        const toY = value => h - 8 - (Math.min(value, 100) / 100) * (h - 20);
        const coords = points.map((v, i) => [4 + i * step, toY(v)]);

        const gradient = ctx.createLinearGradient(0, 0, 0, h);
        gradient.addColorStop(0, withAlpha(color, 0.35));
        gradient.addColorStop(1, withAlpha(color, 0.02));
        ctx.beginPath();
        ctx.moveTo(4, h - 8);
        coords.forEach(([x, y]) => ctx.lineTo(x, y));
        ctx.lineTo(4 + (points.length - 1) * step, h - 8);
        ctx.closePath();
        ctx.fillStyle = gradient;
        ctx.fill();

        ctx.beginPath();
        coords.forEach(([x, y], i) => {
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        });
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.5;
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        ctx.stroke();

        const last = coords[coords.length - 1];
        ctx.beginPath();
        ctx.arc(last[0], last[1], 3.5, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
    }

    function setProgressBar(id, percent, warnThreshold) {
        const bar = document.getElementById(id);
        bar.style.width = `${Math.min(100, Math.max(0, percent))}%`;
        if (percent > 85) {
            bar.style.backgroundColor = "var(--danger)";
        } else if (percent > warnThreshold) {
            bar.style.backgroundColor = "var(--warning)";
        } else {
            bar.style.backgroundColor = "var(--success)";
        }
    }

    function renderProcessList(containerId, processes) {
        const list = document.getElementById(containerId);
        list.innerHTML = "";
        if (!processes || !processes.length) {
            list.innerHTML = `<li class="proc-item"><span class="proc-name">-</span></li>`;
            return;
        }
        // Built with textContent, not innerHTML: a process name is attacker
        // controlled (any local user can name a binary "<svg onload=...>") and
        // this list is re-rendered every 2.5s.
        processes.forEach((proc, index) => {
            const li = document.createElement("li");
            li.className = "proc-item";
            [
                ["proc-rank", String(index + 1)],
                ["proc-name", proc.name],
                ["proc-cpu", `${proc.cpu}%`],
                ["proc-mem", `${proc.mem}%`]
            ].forEach(([cls, value]) => {
                const span = document.createElement("span");
                span.className = cls;
                span.textContent = value;
                li.appendChild(span);
            });
            list.appendChild(li);
        });
    }

    async function updateLiveStats() {
        if (livePaused) return;
        try {
            const res = await apiFetch("/api/stats");
            if (!res.ok) throw new Error("Error al obtener estadísticas en vivo");
            const data = await res.json();

            document.getElementById("live-cpu").textContent = `${data.cpu.usage}%`;
            setProgressBar("live-cpu-bar", data.cpu.usage, 60);
            liveCpuHistory.push(data.cpu.usage);
            if (liveCpuHistory.length > 60) liveCpuHistory.shift();
            drawLiveChart(document.getElementById("cpu-chart"), liveCpuHistory, resolveColor("--primary"));

            const memPercent = data.memory.percent;
            document.getElementById("live-ram").textContent = `${memPercent}%`;
            setProgressBar("live-ram-bar", memPercent, 70);
            liveRamHistory.push(memPercent);
            if (liveRamHistory.length > 60) liveRamHistory.shift();
            drawLiveChart(document.getElementById("ram-chart"), liveRamHistory, resolveColor("--success"));

            document.getElementById("live-disk").textContent = `${data.disk.usage_percent}%`;
            setProgressBar("live-disk-bar", data.disk.usage_percent, 70);
            document.getElementById("live-read").textContent = formatSpeed(data.disk.read_speed);
            document.getElementById("live-write").textContent = formatSpeed(data.disk.write_speed);

            renderProcessList("proc-cpu", data.processes.cpu);
            renderProcessList("proc-mem", data.processes.memory);
        } catch (error) {
            // Transient errors are ignored; the next tick retries
        }
    }

    setInterval(updateLiveStats, 2500);
    updateLiveStats();

    function syncPauseLiveButton() {
        if (!pauseLiveBtn) return;
        pauseLiveBtn.setAttribute("aria-pressed", String(livePaused));
        pauseLiveBtn.innerHTML = livePaused
            ? `<i class="fa-solid fa-play"></i> <span data-i18n="resumeLive">${t("resumeLive")}</span>`
            : `<i class="fa-solid fa-pause"></i> <span data-i18n="pauseLive">${t("pauseLive")}</span>`;
    }
    if (pauseLiveBtn) {
        pauseLiveBtn.addEventListener("click", () => {
            livePaused = !livePaused;
            syncPauseLiveButton();
            if (!livePaused) updateLiveStats();
        });
        syncPauseLiveButton();
    }

    function applyDistroTheme(distributionId) {
        const aliases = {
            "linuxmint": "mint",
            "opensuse-leap": "opensuse",
            "opensuse-tumbleweed": "opensuse",
            "sles": "opensuse",
            "pop": "popos",
            "pop!_os": "popos"
        };
        const theme = aliases[distributionId] || distributionId || "default";
        document.documentElement.dataset.distro = theme;
        document.body.dataset.distro = theme;
    }

    function openDiagnosticModal(issue) {
        const localizedIssue = localizeIssue(issue);
        const severity = document.getElementById("diagnostic-severity");
        severity.className = `badge badge-${issue.severity}`;
        severity.textContent = t(`severity${issue.severity[0].toUpperCase()}${issue.severity.slice(1)}`);
        document.getElementById("diagnostic-title").textContent = localizedIssue.title;
        document.getElementById("diagnostic-description").textContent = localizedIssue.description;
        document.getElementById("diagnostic-fix").textContent = localizedIssue.fix || t("noProblems");
        const commandWrap = document.getElementById("diagnostic-command-wrap");
        commandWrap.style.display = issue.fix_cmd ? "block" : "none";
        document.getElementById("diagnostic-command").textContent = issue.fix_cmd || "";
        diagnosticModal.style.display = "flex";
    }

    function closeDiagnosticModal() {
        diagnosticModal.style.display = "none";
    }

    function translateStatus(status) {
        const tr = {
            "Charging": "Cargando",
            "Discharging": "Descargando",
            "Full": "Llena",
            "Not charging": "No cargando",
            "Unknown": "Desconocido"
        };
        return tr[status] || status;
    }

    // ---------- Terminal Modal (real PTY terminal) ----------
    let terminalInteractive = false;
    let terminalEventSource = null;
    let terminalOutputPre = null;

    function openTerminalModal(title) {
        document.getElementById("terminal-modal-title").textContent = title;
        terminalModal.style.display = "flex";
    }

    function closeTerminalModal() {
        stopTerminalStream();
        apiFetch("/api/terminal/stop", { method: "POST" }).catch(() => {});
        terminalBodyEl.innerHTML = "";
        terminalOutputPre = null;
        terminalModal.style.display = "none";
    }

    function appendTerminalStatus(html) {
        const line = document.createElement("div");
        line.className = "term-line";
        line.innerHTML = html;
        terminalBodyEl.appendChild(line);
        terminalBodyEl.scrollTop = terminalBodyEl.scrollHeight;
        return line;
    }

    function appendTerminalOutput(text) {
        if (!terminalOutputPre) {
            terminalOutputPre = document.createElement("pre");
            terminalOutputPre.className = "term-pre";
            terminalBodyEl.appendChild(terminalOutputPre);
        }
        terminalOutputPre.textContent += text;
        terminalBodyEl.scrollTop = terminalBodyEl.scrollHeight;
    }

    function stopTerminalStream() {
        terminalInteractive = false;
        if (terminalEventSource) {
            terminalEventSource.close();
            terminalEventSource = null;
        }
    }

    function connectTerminalStream() {
        stopTerminalStream();
        terminalInteractive = true;
        terminalEventSource = new EventSource(`/api/terminal/events?token=${encodeURIComponent(API_TOKEN)}`);
        terminalEventSource.onmessage = event => {
            let msg;
            try { msg = JSON.parse(event.data); } catch { return; }
            if (msg.type === "output") {
                appendTerminalOutput(msg.data);
            } else if (msg.type === "exit") {
                const code = msg.code;
                stopTerminalStream();
                const ok = code === 0;
                appendTerminalStatus(`<span class="${ok ? "term-ok" : "term-error"}">${ok ? "✓" : "✗"} ${t("termFinished")} (${t("termExitCode")} ${code})</span>`);
            }
        };
    }

    function sendTerminalInput(data) {
        apiFetch("/api/terminal/input", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ data })
        }).catch(() => {});
    }

    let lastDepsData = null;

    function renderDependencies(data) {
        lastDepsData = data;
        const list = document.getElementById('deps-list');
        const summary = document.getElementById('deps-summary');
        if (!list) return;
        list.innerHTML = '';
        const items = (data && data.items) || [];
        const byCat = {};
        items.forEach(it => { (byCat[it.category] ||= []).push(it); });
        const statusBadge = (status) => {
            if (status === 'instalado') return `<span class="badge badge-official">✔</span>`;
            if (status === 'falta') return `<span class="badge badge-medium">●</span>`;
            return `<span class="badge badge-high">✖</span>`;
        };
        Object.keys(byCat).forEach(cat => {
            const group = document.createElement('div');
            group.className = 'issue-item';
            const rows = byCat[cat].map(it => `
                <div style="display:flex;justify-content:space-between;gap:0.75rem;padding:0.2rem 0;align-items:center;">
                    <span>${esc(it.name)}${it.eula ? ' <span class="badge badge-low">EULA</span>' : ''}</span>
                    <span style="display:flex;gap:0.5rem;align-items:center;">
                        <span class="issue-desc" style="margin:0;">${esc(it.package || '-')}</span>
                        ${statusBadge(it.status)}
                    </span>
                </div>`).join('');
            group.innerHTML = `<div class="issue-content" style="width:100%"><div class="issue-header"><span class="issue-title">${esc(cat)}</span></div>${rows}</div>`;
            list.appendChild(group);
        });
        if (!items.length) {
            list.innerHTML = `<div class="empty-state"><i class="fa-solid fa-circle-check" style="color: var(--success); opacity:1;"></i><p>${t('depsNoMissing')}</p></div>`;
        }
        const s = (data && data.summary) || {};
        if (summary) summary.textContent = `${s.installed || 0} ${t('depsInstalled')} · ${s.missing || 0} ${t('depsMissing')} · ${s.unavailable || 0} ${t('depsUnavailable')}`;
        if (installDepsBtn) installDepsBtn.disabled = !((s.missing || 0) > 0);
    }

    async function loadDependencies() {
        if (refreshDepsBtn) { refreshDepsBtn.disabled = true; refreshDepsBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>'; }
        try {
            const res = await apiFetch('/api/dependencies');
            const data = await res.json();
            if (!res.ok) throw new Error(data.detail || 'Error');
            renderDependencies(data);
        } catch (e) {
            const list = document.getElementById('deps-list');
            if (list) list.innerHTML = `<div class="empty-state"><i class="fa-solid fa-triangle-exclamation" style="color: var(--danger); opacity:1;"></i><p>${esc(e.message)}</p></div>`;
        } finally {
            if (refreshDepsBtn) { refreshDepsBtn.disabled = false; refreshDepsBtn.innerHTML = `<i class="fa-solid fa-rotate"></i> <span>${t('depsRefresh')}</span>`; }
        }
    }

    function renderTuningActions(data) {
        renderActionGroups('tuning-list', (data && data.actions) || [], 'tuningEmpty');
    }

    async function loadTuningActions() {
        if (refreshTuningBtn) { refreshTuningBtn.disabled = true; refreshTuningBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>'; }
        try {
            const res = await apiFetch('/api/performance/actions');
            const data = await res.json();
            if (!res.ok) throw new Error(data.detail || 'Error');
            renderTuningActions(data);
        } catch (e) {
            const list = document.getElementById('tuning-list');
            if (list) list.innerHTML = `<div class="empty-state"><i class="fa-solid fa-triangle-exclamation" style="color: var(--danger); opacity:1;"></i><p>${esc(e.message)}</p></div>`;
        } finally {
            if (refreshTuningBtn) { refreshTuningBtn.disabled = false; refreshTuningBtn.innerHTML = `<i class="fa-solid fa-rotate"></i> <span>${t('depsRefresh')}</span>`; }
        }
    }

    function renderActionGroups(listId, items, emptyKey) {
        const list = document.getElementById(listId);
        if (!list) return;
        list.innerHTML = '';
        if (!items.length) {
            list.innerHTML = `<div class="empty-state"><i class="fa-solid fa-circle-check" style="color: var(--success); opacity:1;"></i><p>${t(emptyKey)}</p></div>`;
            return;
        }
        const riskBadge = (risk) => {
            if (risk === 'seguro') return '<span class="badge badge-official">seguro</span>';
            if (risk === 'precaucion') return '<span class="badge badge-medium">precaución</span>';
            return '<span class="badge badge-high">avanzado</span>';
        };
        const byCat = {};
        items.forEach(it => { (byCat[it.category] ||= []).push(it); });
        Object.keys(byCat).forEach(cat => {
            const group = document.createElement('div');
            group.className = 'issue-item';
            const rows = byCat[cat].map(it => {
                const undoBtn = it.undo ? `<button class="btn btn-outline btn-sm tuning-run-btn" data-cmd="${esc(it.undo)}"><i class="fa-solid fa-rotate-left"></i> ${t('tuningUndo')}</button>` : '';
                const note = it.note ? `<p class="issue-desc" style="margin:0.25rem 0 0 0;">${esc(it.note)}</p>` : '';
                return `<div style="padding:0.35rem 0; border-bottom:1px solid rgba(255,255,255,0.04);">
                    <div style="display:flex;justify-content:space-between;gap:0.75rem;align-items:flex-start;flex-wrap:wrap;">
                        <div style="min-width:0;flex:1;">
                            <div style="display:flex;gap:0.5rem;align-items:center;flex-wrap:wrap;">${riskBadge(it.risk)}<span>${esc(it.name)}</span></div>
                            ${note}
                            <code class="terminal-box" style="margin-top:0.4rem;display:block;white-space:pre-wrap;">${esc(it.command)}</code>
                        </div>
                        <div class="inline-actions" style="flex-shrink:0;">
                            <button class="btn btn-outline btn-sm copy-action-btn" data-cmd="${esc(it.command)}"><i class="fa-solid fa-copy"></i> ${t('copy')}</button>
                            <button class="btn btn-outline btn-sm tuning-run-btn" data-cmd="${esc(it.command)}"><i class="fa-solid fa-play"></i> ${t('tuningRun')}</button>
                            ${undoBtn}
                        </div>
                    </div>
                </div>`;
            }).join('');
            group.innerHTML = `<div class="issue-content" style="width:100%"><div class="issue-header"><span class="issue-title">${esc(cat)}</span></div>${rows}</div>`;
            list.appendChild(group);
        });
        bindCommandButtons(list);
        list.querySelectorAll('.tuning-run-btn[data-cmd]').forEach(btn => {
            btn.addEventListener('click', () => startTerminalRun('run', btn.getAttribute('data-cmd') || '', btn));
        });
    }

    async function loadMaintenanceActions() {
        if (refreshMaintenanceBtn) { refreshMaintenanceBtn.disabled = true; refreshMaintenanceBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>'; }
        try {
            const res = await apiFetch('/api/maintenance/actions');
            const data = await res.json();
            if (!res.ok) throw new Error(data.detail || 'Error');
            const reboot = document.getElementById('maintenance-reboot');
            if (reboot) {
                if (data.reboot_required === true) reboot.textContent = t('rebootRequired');
                else if (data.reboot_required === false) reboot.textContent = t('rebootNotRequired');
                else reboot.textContent = '';
            }
            renderActionGroups('maintenance-actions-list', data.actions || [], 'maintActionsEmpty');
        } catch (e) {
            const list = document.getElementById('maintenance-actions-list');
            if (list) list.innerHTML = `<div class="empty-state"><i class="fa-solid fa-triangle-exclamation" style="color: var(--danger); opacity:1;"></i><p>${esc(e.message)}</p></div>`;
        } finally {
            if (refreshMaintenanceBtn) { refreshMaintenanceBtn.disabled = false; refreshMaintenanceBtn.innerHTML = `<i class="fa-solid fa-rotate"></i> <span>${t('depsRefresh')}</span>`; }
        }
    }

    async function startTerminalRun(action, command = "", sourceBtn = null) {
        const isCleanup = action === "cleanup";
        const isInstall = action === "install";
        const isInstallDeps = action === "install-deps";
        const isRun = action === "run";
        const btn = sourceBtn || (isCleanup ? cleanupBtn : (isInstall ? installRecommendationsBtn : (isInstallDeps ? installDepsBtn : null)));

        if (isCleanup && !confirm(t("cleanupConfirm"))) return;
        if (isInstall && !confirm(t("installConfirm"))) return;
        let acceptEula = false;
        if (isInstallDeps) {
            const eulaMissing = !!(lastDepsData && lastDepsData.summary && lastDepsData.summary.missing_eula > 0);
            const msg = eulaMissing ? t("depsEulaConfirm") : t("depsInstallConfirm");
            if (!confirm(msg)) return;
            acceptEula = eulaMissing; // explicit confirmation covers EULA acceptance
        }
        if (isRun) {
            const msg = currentLanguage === "es"
                ? `Se ejecutará este comando en la terminal embebida:\n\n${command}\n\n¿Continuar?`
                : `This command will run in the embedded terminal:\n\n${command}\n\nContinue?`;
            if (!confirm(msg)) return;
        }

        const originalHtml = btn ? btn.innerHTML : "";
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> ...';
        }
        try {
            const payload = isRun ? { action, command } : (isInstallDeps ? { action, accept_eula: acceptEula } : { action });
            const res = await apiFetch("/api/terminal/start", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.detail || "No se pudo iniciar la terminal");

            openTerminalModal(data.title);
            document.getElementById("terminal-footer-hint").textContent = t("termHint");
            appendTerminalStatus(`<span class="term-muted"># ${t("termConnecting")}</span>`);
            connectTerminalStream();
        } catch (error) {
            alert(error.message);
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = originalHtml;
            }
        }
    }

    // Manual shutdown action
    shutdownBtn.addEventListener("click", async () => {
        if (confirm(currentLanguage === "es" ? "¿Estás seguro de que deseas apagar el analizador? Esto detendrá el servidor backend." : "Are you sure you want to stop the analyzer? This will stop the backend server.")) {
            try {
                await apiFetch("/api/shutdown", { method: "POST" });
                document.body.innerHTML = `
                    <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; background-color: var(--bg-dark); color: var(--text-primary); font-family: var(--font-sans);">
                        <i class="fa-solid fa-power-off" style="font-size: 4rem; color: var(--danger); margin-bottom: 1.5rem;"></i>
                            <h1>${currentLanguage === "es" ? "Analizador Desactivado" : "Analyzer Stopped"}</h1>
                            <p style="color: var(--text-secondary); margin-top: 0.5rem;">${currentLanguage === "es" ? "El servidor se ha detenido con éxito. Puedes cerrar esta pestaña de forma segura." : "The server stopped successfully. You can safely close this tab."}</p>
                    </div>
                `;
            } catch (e) {
                alert("Error al apagar el servidor: " + e.message);
            }
        }
    });

    cleanupBtn.addEventListener("click", () => startTerminalRun("cleanup"));

    installRecommendationsBtn.addEventListener("click", () => startTerminalRun("install"));

    if (refreshDepsBtn) refreshDepsBtn.addEventListener("click", () => loadDependencies());
    if (installDepsBtn) installDepsBtn.addEventListener("click", () => startTerminalRun("install-deps", "", installDepsBtn));
    if (refreshTuningBtn) refreshTuningBtn.addEventListener("click", () => loadTuningActions());
    if (refreshMaintenanceBtn) refreshMaintenanceBtn.addEventListener("click", () => loadMaintenanceActions());

    document.getElementById("close-diagnostic-modal").addEventListener("click", closeDiagnosticModal);
    diagnosticModal.addEventListener("click", event => {
        if (event.target === diagnosticModal) closeDiagnosticModal();
    });
    closeTerminalBtn.addEventListener("click", closeTerminalModal);
    terminalModal.addEventListener("click", event => {
        if (event.target === terminalModal) closeTerminalModal();
    });
    document.addEventListener("keydown", event => {
        if (terminalModal.style.display === "flex") {
            if (event.key === "Escape") {
                closeTerminalModal();
                return;
            }
            if (!terminalInteractive || event.isComposing) return;
            let data = null;
            if (event.ctrlKey && event.key.toLowerCase() === "c") {
                data = "\x03";
            } else if (event.key === "Enter") {
                data = "\r";
            } else if (event.key === "Backspace") {
                data = "\x7f";
            } else if (!event.ctrlKey && !event.altKey && event.key.length === 1) {
                data = event.key;
            } else {
                return; // leave browser shortcuts (Ctrl+R, etc.) alone
            }
            event.preventDefault();
            sendTerminalInput(data);
            return;
        }
        if (event.key === "Escape") closeDiagnosticModal();
    });

    languageBtn.addEventListener("click", () => {
        currentLanguage = currentLanguage === "es" ? "en" : "es";
        localStorage.setItem("laptop-analyzer-language", currentLanguage);
        applyLanguage();
        triggerScan();
    });

    applyLanguage();
    scanBtn.addEventListener("click", triggerScan);
    const smartRefreshBtn = document.getElementById('smart-refresh-btn');
    if (smartRefreshBtn) smartRefreshBtn.addEventListener('click', triggerScan);

    // Initial scan
    triggerScan();
});
