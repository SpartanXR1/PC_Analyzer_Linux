"""Salud, controladores, espacio y diagnóstico (solo lectura, salvo la papelera)."""
from __future__ import annotations

import getpass
import hashlib
import os
import platform
import re
import shlex
import shutil
import socket
import subprocess
from collections import defaultdict
from pathlib import Path

from performance_tuning import Accion


def _salida(*cmd: str, timeout: int = 10) -> str:
    if not shutil.which(cmd[0]):
        return ""
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, errors="replace", timeout=timeout)
        return r.stdout
    except (OSError, subprocess.TimeoutExpired):
        return ""


def _leer(p: Path) -> str:
    try:
        return p.read_text(encoding="utf-8", errors="replace").strip()
    except OSError:
        return ""


def salud() -> tuple[dict, list[str]]:
    alertas: list[str] = []
    datos: dict = {}
    try:
        u = shutil.disk_usage("/")
        datos["disco_usado_%"] = round(u.used / u.total * 100)
        if datos["disco_usado_%"] >= 90:
            alertas.append("Queda poco espacio en /")
    except OSError:
        pass
    temps = [int(v) / 1000 for p in Path("/sys/class/thermal").glob("thermal_zone*/temp") if (v := _leer(p)).lstrip("-").isdigit()]
    if temps:
        datos["temp_max_C"] = max(temps)
        if max(temps) >= 85:
            alertas.append("Temperatura alta")
    for b in Path("/sys/class/power_supply").glob("BAT*"):
        full = _leer(b / "energy_full") or _leer(b / "charge_full")
        diseno = _leer(b / "energy_full_design") or _leer(b / "charge_full_design")
        if full.isdigit() and diseno.isdigit() and int(diseno):
            datos[f"{b.name}_salud_%"] = round(int(full) / int(diseno) * 100)
    return datos, alertas


def discos_smart() -> list[Accion]:
    acciones: list[Accion] = []
    for line in _salida("lsblk", "-dno", "NAME,TYPE").splitlines():
        parts = line.split()
        if len(parts) >= 2 and parts[1] == "disk" and not parts[0].startswith(("zram", "loop")):
            name = parts[0]
            if re.fullmatch(r"[A-Za-z0-9_\-]+", name):
                acciones.append(Accion("Salud", f"SMART de /dev/{name}", f"sudo smartctl -H /dev/{name}", nota="Requiere smartmontools"))
    return acciones


def sin_controlador() -> list[str]:
    bloques = re.split(r"\n(?=\S)", _salida("lspci", "-k"))
    return [
        b.splitlines()[0] for b in bloques
        if b.splitlines() and re.search(r"VGA|3D|Network|Ethernet|Audio", b) and "Kernel driver in use" not in b
    ]


def _archivos(raiz: str, *, max_files: int = 50000):
    count = 0
    raiz_path = Path(raiz).expanduser()
    for base, dirs, nombres in os.walk(raiz_path):
        dirs[:] = [d for d in dirs if not d.startswith(".")]
        for n in nombres:
            if count >= max_files:
                return
            p = Path(base, n)
            try:
                if not n.startswith(".") and p.is_file() and not p.is_symlink():
                    st = p.stat()
                    count += 1
                    yield p, st.st_size
            except OSError:
                pass


def mas_grandes(raiz: str = "~", n: int = 20, *, max_files: int = 50000) -> list[tuple[Path, int]]:
    n = max(1, min(int(n), 100))
    return sorted(_archivos(raiz, max_files=max_files), key=lambda x: -x[1])[:n]


def duplicados(raiz: str, minimo: int = 1024 * 1024, *, max_files: int = 20000, max_bytes: int = 512 * 1024 * 1024) -> list[list[Path]]:
    # Limitado por seguridad/rendimiento: no leer más de max_bytes en total.
    por_tam: dict[int, list[Path]] = defaultdict(list)
    por_hash: dict[str, list[Path]] = defaultdict(list)
    leidos = 0
    for p, t in _archivos(raiz, max_files=max_files):
        if t >= minimo:
            por_tam[t].append(p)
    for grupo in (g for g in por_tam.values() if len(g) > 1):
        for p in grupo:
            try:
                size = p.stat().st_size
                if leidos + size > max_bytes:
                    continue
                with p.open("rb") as f:
                    h = hashlib.sha256()
                    while bloque := f.read(1 << 20):
                        h.update(bloque)
                leidos += size
                por_hash[h.hexdigest()].append(p)
            except OSError:
                pass
    return [g for g in por_hash.values() if len(g) > 1]


def a_papelera(ruta: str) -> Accion:
    p = Path(ruta).expanduser().resolve()
    q = shlex.quote(str(p))
    return Accion("Espacio", f"Enviar a la papelera {p.name}", f"gio trash -- {q}", "precaucion",
                  "Recuperable desde la papelera")


def diagnostico(destino: str = "~/diagnostico.txt") -> Path:
    datos, alertas = salud()
    texto = "\n".join([
        platform.platform(),
        str(datos),
        *alertas,
        "Sin controlador:",
        *sin_controlador(),
        "Errores recientes:",
        _salida("journalctl", "-p", "err", "-n", "50", "--no-pager", timeout=15),
    ])
    for real, oculto in ((str(Path.home()), "~"), (getpass.getuser(), "<usuario>"), (socket.gethostname(), "<equipo>")):
        if len(real) > 2:
            texto = texto.replace(real, oculto)
    for patron, oculto in (
        (r"\b(?:[0-9a-fA-F]{2}:){5}[0-9a-fA-F]{2}\b", "<mac>"),
        (r"\b(?:\d{1,3}\.){3}\d{1,3}\b", "<ip>"),
        (r"\b(?:[0-9a-fA-F]{1,4}:){3,7}[0-9a-fA-F]{0,4}\b", "<ip6>"),
        (r"[\w.+-]+@[\w-]+\.[\w.]+", "<correo>"),
    ):
        texto = re.sub(patron, oculto, texto)
    p = Path(destino).expanduser()
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(texto, encoding="utf-8")
    return p


def acciones_serializables() -> dict:
    datos, alertas = salud()
    grandes = [{"path": str(p), "size": t} for p, t in mas_grandes("~", n=10, max_files=20000)]
    return {
        "health": datos,
        "alerts": alertas,
        "missing_drivers": sin_controlador(),
        "smart_actions": [
            {"category": a.categoria, "name": a.nombre, "command": a.comando, "risk": a.riesgo, "note": a.nota, "undo": a.deshacer}
            for a in discos_smart()
        ],
        "largest_files": grandes,
    }
