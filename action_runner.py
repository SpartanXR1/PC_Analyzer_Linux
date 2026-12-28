"""Ejecución común: simulación, confirmación, historial y reversión."""
from __future__ import annotations

import json
import time
from dataclasses import asdict
from pathlib import Path

from performance_tuning import Accion

HISTORIAL = Path.home() / ".local/state/pc-analyzer/historial.jsonl"


def ejecutar(accion, en_terminal, confirmar, simular=False, revertir=False):
    """en_terminal(cmd) debería devolver el código de salida (o None si no lo sabe)."""
    cmd = accion.deshacer if revertir else accion.comando
    if not cmd:
        return "sin_comando"
    if simular:
        estado = "simulado"
    elif not confirmar(f"{accion.nombre}\n$ {cmd}\n¿Ejecutar?"):
        return "cancelado"
    else:
        codigo = en_terminal(cmd)
        estado = "enviado" if codigo is None else "ok" if codigo == 0 else f"error {codigo}"
    HISTORIAL.parent.mkdir(parents=True, exist_ok=True)
    with HISTORIAL.open("a", encoding="utf-8") as f:
        registro = {
            "fecha": time.strftime("%F %T"),
            "estado": estado,
            "revertido": revertir,
            "accion": asdict(accion),
        }
        f.write(json.dumps(registro, ensure_ascii=False) + "\n")
    return estado


def historial():
    if not HISTORIAL.exists():
        return []
    salida = []
    for linea in HISTORIAL.read_text(encoding="utf-8").splitlines():
        try:
            r = json.loads(linea)
            r["accion"] = Accion(**r["accion"])
            salida.append(r)
        except (ValueError, KeyError, TypeError):
            continue  # línea dañada
    return salida
