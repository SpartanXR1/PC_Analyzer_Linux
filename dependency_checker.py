#!/usr/bin/env python3
"""Detecta, muestra e instala dependencias de uso diario en Linux (apt, dnf, pacman, zypper)."""
from __future__ import annotations

import os
import shlex
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass

GESTORES = ("apt", "dnf", "pacman", "zypper")
_CMD_TIMEOUT = 15
_SCAN_WORKERS = 8
_ENV = {**os.environ, "LC_ALL": "C"}


@dataclass(frozen=True)
class Dep:
    nombre: str
    # Paquetes en orden apt, dnf, pacman, zypper.
    # "a|b" = alternativas (basta una); None = no disponible en repos oficiales.
    paquetes: tuple[str | None, str | None, str | None, str | None]
    eula: bool = False


def d(nombre: str, apt, dnf, pacman, zypper, eula: bool = False) -> Dep:
    return Dep(nombre, (apt, dnf, pacman, zypper), eula)


CATALOGO: dict[str, list[Dep]] = {
    "Imagen": [
        d("HEIF/HEIC (biblioteca)", "libheif1", "libheif", "libheif", "libheif1"),
        d("HEIC: decodificador HEVC", "libheif-plugin-libde265", None, "libde265", None),
        d("HEIF en visores GTK", "heif-gdk-pixbuf", "heif-pixbuf-loader", "libheif", "gdk-pixbuf-loader-libheif"),
        d("WebP", "webp-pixbuf-loader", "webp-pixbuf-loader", "webp-pixbuf-loader", "webp-pixbuf-loader"),
        d("SVG", "librsvg2-common", "librsvg2", "librsvg", "gdk-pixbuf-loader-rsvg"),
        d("AVIF", "libavif-gdk-pixbuf", "avif-pixbuf-loader", "libavif", "gdk-pixbuf-loader-libavif"),
    ],
    "Audio": [
        d("FLAC", "flac", "flac", "flac", "flac"),
        d("MP3 (LAME)", "lame", "lame", "lame", "lame"),
        d("Ogg Vorbis", "vorbis-tools", "vorbis-tools", "vorbis-tools", "vorbis-tools"),
        d("Opus", "opus-tools", "opus-tools", "opus-tools", "opus-tools"),
    ],
    "Video": [
        d("FFmpeg", "ffmpeg", "ffmpeg|ffmpeg-free", "ffmpeg", "ffmpeg"),
        d("GStreamer base", "gstreamer1.0-plugins-base", "gstreamer1-plugins-base", "gst-plugins-base", "gstreamer-plugins-base"),
        d("GStreamer good", "gstreamer1.0-plugins-good", "gstreamer1-plugins-good", "gst-plugins-good", "gstreamer-plugins-good"),
        d("GStreamer bad", "gstreamer1.0-plugins-bad", "gstreamer1-plugins-bad-free", "gst-plugins-bad", "gstreamer-plugins-bad"),
        d("GStreamer ugly", "gstreamer1.0-plugins-ugly", "gstreamer1-plugins-ugly-free", "gst-plugins-ugly", "gstreamer-plugins-ugly"),
        d("GStreamer + FFmpeg", "gstreamer1.0-libav", "gstreamer1-plugin-libav", "gst-libav", "gstreamer-plugins-libav"),
    ],
    "Fuentes": [
        d("Fuentes Microsoft (Arial, Times...)", "ttf-mscorefonts-installer", None, None, "fetchmsttfonts", eula=True),
        d("Liberation (compatible Arial/Times)", "fonts-liberation", "liberation-fonts", "ttf-liberation", "liberation-fonts"),
        d("Carlito (compatible Calibri)", "fonts-crosextra-carlito", "google-carlito-fonts", "ttf-carlito", "google-carlito-fonts"),
        d("Caladea (compatible Cambria)", "fonts-crosextra-caladea", "google-crosextra-caladea-fonts", "ttf-caladea", "google-caladea-fonts"),
    ],
    "Discos": [
        d("NTFS (Windows)", "ntfs-3g", "ntfs-3g", "ntfs-3g", "ntfs-3g"),
        d("exFAT (USB, SD)", "exfatprogs", "exfatprogs", "exfatprogs", "exfatprogs"),
        d("FAT32", "dosfstools", "dosfstools", "dosfstools", "dosfstools"),
        d("ext2/3/4", "e2fsprogs", "e2fsprogs", "e2fsprogs", "e2fsprogs"),
        d("Btrfs", "btrfs-progs", "btrfs-progs", "btrfs-progs", "btrfsprogs"),
        d("XFS", "xfsprogs", "xfsprogs", "xfsprogs", "xfsprogs"),
        d("F2FS", "f2fs-tools", "f2fs-tools", "f2fs-tools", "f2fs-tools"),
        d("UDF (DVD/Blu-ray)", "udftools", "udftools", "udftools", "udftools"),
        d("HFS+ (Mac)", "hfsprogs", "hfsplus-tools", None, None),
    ],
}


@dataclass
class Estado:
    categoria: str
    dep: Dep
    paquete: str | None
    estado: str  # instalado | falta | no_disponible


def _catalogo_paquetes() -> set[str]:
    # Nombres válidos del catálogo; se usa para defensa en profundidad al instalar.
    names: set[str] = set()
    for deps in CATALOGO.values():
        for dep in deps:
            for option in dep.paquetes:
                if option:
                    names.update(p for p in option.split("|") if p)
    return names


_CATALOGO_PAQUETES = _catalogo_paquetes()


def detectar_gestor() -> str:
    if os.path.exists("/.flatpak-info"):
        raise RuntimeError("Dentro de Flatpak no se pueden instalar paquetes en el sistema.")
    if os.path.exists("/run/ostree-booted"):
        raise RuntimeError("Sistema inmutable (ostree): requiere otro método de instalación.")
    for g in GESTORES:
        if shutil.which("apt-get" if g == "apt" else g):
            return g
    raise RuntimeError("Gestor de paquetes no soportado.")


def _run(*cmd: str, timeout: int = _CMD_TIMEOUT) -> subprocess.CompletedProcess[str]:
    try:
        return subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            env=_ENV,
            timeout=timeout,
        )
    except (OSError, subprocess.TimeoutExpired) as exc:
        return subprocess.CompletedProcess(cmd, 1, "", str(exc))


def instalado(gestor: str, pkg: str) -> bool:
    if not pkg or pkg not in _CATALOGO_PAQUETES:
        return False
    if gestor == "apt":
        if not shutil.which("dpkg-query"):
            return False
        r = _run("dpkg-query", "-W", "-f=${db:Status-Status}", pkg)
        return r.returncode == 0 and r.stdout.strip() == "installed"
    if gestor == "pacman":
        if not shutil.which("pacman"):
            return False
        return _run("pacman", "-Q", pkg).returncode == 0
    if not shutil.which("rpm"):
        return False
    return _run("rpm", "-q", pkg).returncode == 0


def disponible(gestor: str, pkg: str) -> bool:
    if not pkg or pkg not in _CATALOGO_PAQUETES:
        return False
    if gestor == "apt":
        if not shutil.which("apt-cache"):
            return False
        out = _run("apt-cache", "policy", pkg).stdout
        return "Candidate:" in out and "Candidate: (none)" not in out
    if gestor == "dnf":
        if not shutil.which("dnf"):
            return False
        return _run("dnf", "-q", "info", pkg).returncode == 0
    if gestor == "pacman":
        if not shutil.which("pacman"):
            return False
        return _run("pacman", "-Si", pkg).returncode == 0
    if gestor == "zypper":
        if not shutil.which("zypper"):
            return False
        return _run("zypper", "-n", "search", "-x", "-t", "package", pkg).returncode == 0
    return False


def _resolver_estado(gestor: str, categoria: str, dep: Dep) -> Estado:
    indice = GESTORES.index(gestor)
    opciones = (dep.paquetes[indice] or "").split("|") if dep.paquetes[indice] else []
    # Filtrar nombres no reconocidos del catálogo (defensa en profundidad).
    opciones = [p for p in opciones if p in _CATALOGO_PAQUETES]
    pkg = next((p for p in opciones if instalado(gestor, p)), None)
    estado = "instalado"
    if not pkg:
        pkg = next((p for p in opciones if disponible(gestor, p)), None)
        estado = "falta" if pkg else "no_disponible"
    return Estado(categoria, dep, pkg, estado)


def escanear(gestor: str | None = None) -> list[Estado]:
    gestor = gestor or detectar_gestor()
    items: list[tuple[str, Dep]] = [
        (categoria, dep)
        for categoria, deps in CATALOGO.items()
        for dep in deps
    ]
    # Escaneo en paralelo: cada comprobación es un subproceso de solo lectura.
    max_workers = min(_SCAN_WORKERS, max(1, len(items)))
    resultados: list[Estado | None] = [None] * len(items)
    with ThreadPoolExecutor(max_workers=max_workers) as executor:
        futures = {
            executor.submit(_resolver_estado, gestor, categoria, dep): idx
            for idx, (categoria, dep) in enumerate(items)
        }
        for future in as_completed(futures):
            idx = futures[future]
            try:
                resultados[idx] = future.result()
            except Exception:
                categoria, dep = items[idx]
                resultados[idx] = Estado(categoria, dep, None, "no_disponible")
    return [r for r in resultados if r is not None]


def scan_serializable(gestor: str | None = None) -> dict:
    """Resultado estable y serializable para la API/web."""
    gestor = gestor or detectar_gestor()
    estados = escanear(gestor)
    faltan = [e for e in estados if e.estado == "falta"]
    return {
        "manager": gestor,
        "summary": {
            "total": len(estados),
            "installed": sum(1 for e in estados if e.estado == "instalado"),
            "missing": len(faltan),
            "unavailable": sum(1 for e in estados if e.estado == "no_disponible"),
            "missing_eula": sum(1 for e in faltan if e.dep.eula),
        },
        "items": [
            {
                "category": e.categoria,
                "name": e.dep.nombre,
                "package": e.paquete,
                "status": e.estado,
                "eula": e.dep.eula,
            }
            for e in estados
        ],
    }


def _filtrar_pendientes(estados: list[Estado], aceptar_eula: bool = False) -> list[Estado]:
    pendientes = [e for e in estados if e.estado == "falta" and e.paquete]
    pendientes = [e for e in pendientes if e.paquete in _CATALOGO_PAQUETES]
    if not aceptar_eula:
        pendientes = [e for e in pendientes if not e.dep.eula]
    return pendientes


def build_install_commands(
    gestor: str,
    estados: list[Estado],
    aceptar_eula: bool = False,
    *,
    use_pkexec: bool = False,
) -> tuple[list[str], list[str], bool]:
    """Construye comandos de instalación.

    Devuelve (comandos, paquetes, incluye_eula).
    Solo incluye paquetes presentes en el catálogo (defensa en profundidad).
    """
    pendientes = _filtrar_pendientes(estados, aceptar_eula=aceptar_eula)
    paquetes = sorted({e.paquete for e in pendientes if e.paquete})
    if not paquetes:
        return ([], [], False)

    necesita_eula = any(e.dep.eula for e in pendientes)
    quoted = " ".join(shlex.quote(p) for p in paquetes)
    raiz = "" if os.geteuid() == 0 else ("pkexec " if use_pkexec else "sudo ")

    commands: list[str] = []
    if gestor == "apt":
        if necesita_eula:
            debconf = "ttf-mscorefonts-installer msttcorefonts/accepted-mscorefonts-eula select true"
            commands.append(f"echo {shlex.quote(debconf)} | {raiz}debconf-set-selections")
        commands.append(f"{raiz}apt-get update")
        commands.append(f"{raiz}apt-get install -y {quoted}")
    elif gestor == "dnf":
        commands.append(f"{raiz}dnf install -y {quoted}")
    elif gestor == "pacman":
        commands.append(f"{raiz}pacman -S --needed --noconfirm {quoted}")
    elif gestor == "zypper":
        if necesita_eula:
            # fetchmsttfonts no usa debconf; se instala como paquete normal.
            pass
        commands.append(f"{raiz}zypper -n install {quoted}")
    else:
        raise RuntimeError(f"Gestor no soportado: {gestor}")
    return (commands, paquetes, necesita_eula)


def instalar(estados: list[Estado], gestor: str, aceptar_eula: bool = False) -> int:
    """Instala lo que falta (CLI). Las fuentes con licencia solo si el usuario la aceptó."""
    pendientes = _filtrar_pendientes(estados, aceptar_eula=aceptar_eula)
    paquetes = sorted({e.paquete for e in pendientes if e.paquete})
    if not paquetes:
        return 0

    raiz: list[str] = [] if os.geteuid() == 0 else ["pkexec"]
    necesita_eula = any(e.dep.eula for e in pendientes)

    if gestor == "apt" and necesita_eula:
        debconf = "ttf-mscorefonts-installer msttcorefonts/accepted-mscorefonts-eula select true\n"
        r = subprocess.run(
            raiz + ["debconf-set-selections"],
            input=debconf,
            text=True,
            env=_ENV,
        )
        if r.returncode != 0:
            return r.returncode

    base = {
        "apt": ["apt-get", "install", "-y"],
        "dnf": ["dnf", "install", "-y"],
        "pacman": ["pacman", "-S", "--needed", "--noconfirm"],
        "zypper": ["zypper", "-n", "install"],
    }.get(gestor)
    if base is None:
        raise RuntimeError(f"Gestor no soportado: {gestor}")

    if gestor == "apt":
        update = subprocess.run(raiz + ["apt-get", "update"], env=_ENV)
        if update.returncode != 0:
            return update.returncode

    return subprocess.run(raiz + base + paquetes, env=_ENV).returncode


# ---------- Presentación: cambia solo el Tema para igualar tu aplicación ----------
@dataclass
class Tema:
    titulo: str = "\033[1;36m"
    ok: str = "\033[32m"
    falta: str = "\033[33m"
    no: str = "\033[31m"
    reset: str = "\033[0m"


def mostrar(estados: list[Estado], tema: Tema = Tema()) -> None:
    marcas = {
        "instalado": (tema.ok, "✔ Instalado"),
        "falta": (tema.falta, "● Falta"),
        "no_disponible": (tema.no, "✖ No disponible en tus repositorios"),
    }
    actual = None
    for e in estados:
        if e.categoria != actual:
            actual = e.categoria
            print(f"\n{tema.titulo}{actual.upper()}{tema.reset}")
        color, texto = marcas[e.estado]
        print(f"  {e.dep.nombre:<38}{color}{texto}{tema.reset}")


def main() -> int:
    try:
        gestor = detectar_gestor()
    except RuntimeError as err:
        print(err)
        return 1
    estados = escanear(gestor)
    mostrar(estados)
    faltan = [e for e in estados if e.estado == "falta"]
    if not faltan:
        print("\nNo faltan dependencias.")
        return 0
    if input(f"\n¿Instalar {len(faltan)} faltantes? [s/N] ").lower() != "s":
        return 0
    eula = any(e.dep.eula for e in faltan) and input(
        "Las fuentes Microsoft tienen licencia (EULA). ¿La aceptas? [s/N] "
    ).lower() == "s"
    codigo = instalar(estados, gestor, eula)
    mostrar(escanear(gestor))
    return codigo


if __name__ == "__main__":
    sys.exit(main())
