"""Respaldos, actualizaciones, inicio y servicios."""
from __future__ import annotations

import shlex
import shutil
import subprocess
from pathlib import Path

from performance_tuning import Accion

hay = shutil.which


def respaldos() -> list[Accion]:
    a: list[Accion] = []
    if hay("timeshift"):
        a += [
            Accion("Respaldos", "Crear punto con Timeshift", "sudo timeshift --create --comments 'Antes de cambios'"),
            Accion("Respaldos", "Restaurar con Timeshift", "sudo timeshift --restore", "avanzado", "Sobrescribe el sistema"),
        ]
    if hay("snapper"):
        a.append(Accion("Respaldos", "Crear snapshot con Snapper", "sudo snapper create -d 'Antes de cambios'"))
    return a


def actualizaciones() -> list[Accion]:
    a: list[Accion] = []
    for prog, cmd in (
        ("apt-get", "sudo apt-get update && sudo apt-get upgrade"),
        ("dnf", "sudo dnf upgrade --refresh"),
        ("pacman", "sudo pacman -Syu"),
        ("zypper", "sudo zypper refresh && sudo zypper update"),
    ):
        if hay(prog):
            a.append(Accion("Actualizaciones", "Actualizar el sistema", cmd, "precaucion", "Crea un respaldo antes"))
            break
    if hay("flatpak"):
        a.append(Accion("Actualizaciones", "Actualizar Flatpak", "flatpak update"))
    if hay("snap"):
        a.append(Accion("Actualizaciones", "Actualizar Snap", "sudo snap refresh"))
    if hay("fwupdmgr"):
        a.append(Accion("Actualizaciones", "Buscar firmware", "fwupdmgr refresh; fwupdmgr get-updates"))
        a.append(Accion("Actualizaciones", "Instalar firmware", "fwupdmgr update", "avanzado", "No apagues el equipo"))
    return a


def requiere_reinicio():
    """True/False en Debian y Ubuntu; None si no se puede saber."""
    if not hay("apt-get"):
        return None
    return Path("/var/run/reboot-required").exists()


# Solo estos servicios se pueden alternar; el resto queda protegido.
OPCIONALES = ("bluetooth", "cups", "cups-browsed", "avahi-daemon", "ModemManager")


def inicio() -> list[Accion]:
    a: list[Accion] = []
    for s in OPCIONALES:
        if not hay("systemctl"):
            break
        r = subprocess.run(
            ["systemctl", "is-enabled", f"{s}.service"],
            capture_output=True,
            text=True,
            errors="replace",
            timeout=5,
        )
        state = (r.stdout or "").strip()
        if state in ("enabled", "disabled"):
            on = state == "enabled"
            hacer, undo = ("disable", "enable") if on else ("enable", "disable")
            a.append(Accion("Inicio", f"{'Desactivar' if on else 'Activar'} {s}", f"sudo systemctl {hacer} --now {s}",
                            "precaucion", "Afecta su hardware o función", f"sudo systemctl {undo} --now {s}"))
    usuario = Path.home() / ".config/autostart"
    vistos = {p.name: p for d in (Path("/etc/xdg/autostart"), usuario) for p in d.glob("*.desktop")}
    for nombre, origen in sorted(vistos.items()):
        destino = usuario / nombre
        # Solo programas añadidos por el usuario: los de /etc pueden ser parte del escritorio.
        try:
            contenido = destino.read_text(encoding="utf-8", errors="replace")
        except OSError:
            continue
        if origen != destino or "Hidden=true" in contenido:
            continue
        q, off = shlex.quote(str(destino)), shlex.quote(str(destino) + ".off")
        a.append(Accion("Inicio", f"No iniciar {destino.stem}", f"mv -n -- {q} {off}", deshacer=f"mv -n -- {off} {q}"))
    return a


def acciones_serializables() -> dict:
    return {
        "reboot_required": requiere_reinicio(),
        "actions": [
            {
                "category": a.categoria,
                "name": a.nombre,
                "command": a.comando,
                "risk": a.riesgo,
                "note": a.nota,
                "undo": a.deshacer,
            }
            for a in (respaldos() + actualizaciones() + inicio())
        ],
    }
