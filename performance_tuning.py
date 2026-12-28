#!/usr/bin/env python3
"""Limpieza y ajustes de rendimiento. Genera comandos; tu terminal los ejecuta."""
from __future__ import annotations

import codecs
import os
import shutil
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Callable


# ---------- UTF-8 ----------
def entorno_utf8() -> dict:
    """Entorno para el proceso de tu terminal (pásalo como env=)."""
    env = dict(os.environ, PYTHONIOENCODING="utf-8", PYTHONUTF8="1")
    if "utf" not in (env.get("LC_ALL") or env.get("LC_CTYPE") or env.get("LANG", "")).lower():
        env["LC_CTYPE"] = "C.UTF-8"
        env.pop("LC_ALL", None)
    return env


def decodificador_utf8():
    """Para salida por bloques: no rompe caracteres partidos entre lecturas."""
    return codecs.getincrementaldecoder("utf-8")(errors="replace")


def soporta_utf8() -> bool:
    return "utf" in (getattr(sys.stdout, "encoding", "") or "").lower()


# ---------- Acciones ----------
@dataclass(frozen=True)
class Accion:
    categoria: str
    nombre: str
    comando: str
    riesgo: str = "seguro"  # seguro | precaucion | avanzado
    nota: str = ""
    deshacer: str = ""


def _hay(*programas: str) -> bool:
    return all(shutil.which(p) for p in programas)


def _leer(ruta: str) -> str:
    try:
        return Path(ruta).read_text(encoding="utf-8").strip()
    except OSError:
        return ""


def _rango(valor: int, minimo: int, maximo: int) -> int:
    # Defensa en profundidad: solo enteros reales, acotados.
    if isinstance(valor, bool) or not isinstance(valor, int):
        raise ValueError("El valor debe ser un entero")
    if not minimo <= valor <= maximo:
        raise ValueError(f"El valor debe estar entre {minimo} y {maximo}")
    return valor


def limpieza() -> list[Accion]:
    a: list[Accion] = []

    def add(*args, **kw):
        a.append(Accion(*args, **kw))

    add("Caché", "Miniaturas", 'rm -rf -- "$HOME/.cache/thumbnails/"*', nota="Se regeneran solas")
    if _hay("apt-get"):
        add("Caché", "Paquetes APT", "sudo apt-get clean")
        add("Huérfanos", "Paquetes sin uso y kernels viejos", "sudo apt-get autoremove", "precaucion",
            "Revisa la lista antes de aceptar")
        add("Residuos", "Configuración de paquetes desinstalados",
            "p=$(dpkg -l | awk '/^rc/{print $2}'); if [ -n \"$p\" ]; then sudo apt-get purge $p; else echo 'Sin residuos'; fi",
            "precaucion", "Borra esas configuraciones para siempre")
    elif _hay("dnf"):
        add("Caché", "Paquetes DNF", "sudo dnf clean packages")
        add("Huérfanos", "Paquetes sin uso", "sudo dnf autoremove", "precaucion", "Revisa la lista")
    elif _hay("pacman"):
        if _hay("paccache"):
            add("Instaladores viejos", "Conservar 2 versiones por paquete", "sudo paccache -rk2")
        add("Huérfanos", "Paquetes sin uso",
            "o=$(pacman -Qtdq); if [ -n \"$o\" ]; then sudo pacman -Rns $o; else echo 'Sin huérfanos'; fi",
            "precaucion", "Revisa la lista")
    elif _hay("zypper"):
        add("Caché", "Paquetes Zypper", "sudo zypper clean")
        add("Huérfanos", "Listar paquetes innecesarios", "zypper packages --unneeded", nota="Solo lista")
    if _hay("journalctl"):
        add("Residuos", "Registros de más de 14 días", "sudo journalctl --vacuum-time=14d", "precaucion",
            "Se pierde el historial anterior")
    if _hay("flatpak"):
        add("Instaladores viejos", "Runtimes Flatpak sin uso", "flatpak uninstall --unused", "precaucion")
    if _hay("snap"):
        add("Instaladores viejos", "Revisiones Snap desactivadas",
            "LANG=C snap list --all | awk '/disabled/{print $1, $3}' | while read n r; do sudo snap remove \"$n\" --revision=\"$r\"; done",
            "precaucion", "Ya no podrás volver a esas versiones")
    add("Instaladores viejos", "Listar instaladores en Descargas",
        'd=$(xdg-user-dir DOWNLOAD 2>/dev/null || echo "$HOME/Downloads"); '
        "find \"$d\" -maxdepth 1 -type f \\( -iname '*.deb' -o -iname '*.rpm' -o -iname '*.AppImage' -o -iname '*.run' \\) -mtime +30 -exec ls -lh {} +",
        nota="Solo lista: un AppImage puede ser un programa que usas")
    return a


def ajustes(swappiness: int = 10, zram_gb: int = 4, swap_gb: int = 4, undervolt_mv: int = 50) -> list[Accion]:
    swappiness = _rango(swappiness, 1, 180)
    zram_gb, swap_gb = _rango(zram_gb, 1, 16), _rango(swap_gb, 1, 32)
    undervolt_mv = _rango(undervolt_mv, 0, 100)
    a: list[Accion] = []

    def add(*args, **kw):
        a.append(Accion(*args, **kw))

    actual = _leer("/proc/sys/vm/swappiness") or "60"
    add("Memoria", f"Swappiness {actual} → {swappiness} (hasta reiniciar)",
        f"sudo sysctl vm.swappiness={swappiness}", deshacer=f"sudo sysctl vm.swappiness={actual}")

    swaps = _leer("/proc/swaps")
    if _hay("zramctl") and "/dev/zram" not in swaps:
        add("Memoria", f"Activar zram de {zram_gb} GB (hasta reiniciar)",
            f'sudo modprobe zram && z=$(sudo zramctl --find --size {zram_gb}G --algorithm zstd) && sudo mkswap "$z" && sudo swapon -p 100 "$z"',
            "precaucion")
    if not os.path.exists("/swapfile"):
        try:
            necesario = (swap_gb + 5) * 1024 ** 3
            libre = shutil.disk_usage("/").free
        except OSError:
            libre = 0
            necesario = 1
        if libre > necesario:
            crear = (f"if [ \"$(findmnt -no FSTYPE /)\" = btrfs ]; then sudo btrfs filesystem mkswapfile --size {swap_gb}G /swapfile; "
                     f"else sudo fallocate -l {swap_gb}G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile; fi "
                     "&& sudo swapon /swapfile")
            add("Memoria", f"Crear swapfile de {swap_gb} GB (no modifica fstab)", crear, "precaucion",
                deshacer="sudo swapoff /swapfile && sudo rm /swapfile")

    if _hay("fstrim"):
        add("Disco", "TRIM en unidades SSD", "sudo fstrim -av")
    if _hay("powerprofilesctl"):
        for perfil in ("power-saver", "balanced", "performance"):
            add("CPU", f"Perfil de energía: {perfil}", f"powerprofilesctl set {perfil}",
                nota="performance no existe en todos los equipos", deshacer="powerprofilesctl set balanced")
    if _hay("systemd-analyze"):
        add("Arranque", "Servicios que más demoran", "systemd-analyze blame | head -n 15", nota="Solo lista")

    if "GenuineIntel" in _leer("/proc/cpuinfo") and _hay("undervolt"):
        add("Avanzado", "Leer voltajes actuales", "sudo \"$(command -v undervolt)\" --read")
        add("Avanzado", f"Undervolt -{undervolt_mv} mV (hasta reiniciar)",
            f"sudo \"$(command -v undervolt)\" --core -{undervolt_mv} --cache -{undervolt_mv}",
            "avanzado", "Puede congelar el equipo; guarda tu trabajo. Muchos BIOS lo bloquean",
            "sudo \"$(command -v undervolt)\" --core 0 --cache 0")
    return a


def acciones_serializables(swappiness: int = 10, zram_gb: int = 4, swap_gb: int = 4, undervolt_mv: int = 50) -> list[dict]:
    """Lista de acciones para la API/UI (solo datos, sin ejecutar nada)."""
    acciones = limpieza() + ajustes(swappiness=swappiness, zram_gb=zram_gb, swap_gb=swap_gb, undervolt_mv=undervolt_mv)
    return [
        {
            "category": a.categoria,
            "name": a.nombre,
            "command": a.comando,
            "risk": a.riesgo,
            "note": a.nota,
            "undo": a.deshacer,
        }
        for a in acciones
    ]


# ---------- Vista y ejecución ----------
def mostrar(acciones: list[Accion]) -> None:
    marca = {"seguro": "●", "precaucion": "▲", "avanzado": "⚠"} if soporta_utf8() \
        else {"seguro": "[OK]", "precaucion": "[!]", "avanzado": "[!!]"}
    actual = None
    for i, x in sorted(enumerate(acciones, 1), key=lambda t: t[1].categoria):
        if x.categoria != actual:
            actual = x.categoria
            print(f"\n{actual.upper()}")
        print(f"  {i:>2}. {marca[x.riesgo]} {x.nombre}" + (f"  ({x.nota})" if x.nota else ""))


def ejecutar(accion: Accion, en_terminal: Callable[[str], None],
             confirmar: Callable[[str], bool], revertir: bool = False) -> bool:
    """en_terminal y confirmar son las funciones de tu aplicación."""
    comando = accion.deshacer if revertir else accion.comando
    if not comando or not confirmar(f"{accion.nombre}\n$ {comando}\n¿Ejecutar?"):
        return False
    en_terminal(comando)
    return True


if __name__ == "__main__":
    import subprocess

    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(errors="replace")
    lista = limpieza() + ajustes()
    mostrar(lista)
    n = input("\nNúmero de acción (Enter para salir): ").strip()
    if n.isdigit() and 1 <= int(n) <= len(lista):
        ejecutar(lista[int(n) - 1],
                 lambda c: subprocess.run(["bash", "-c", c], env=entorno_utf8()),
                 lambda m: input(m + " [s/N] ").lower() == "s")
