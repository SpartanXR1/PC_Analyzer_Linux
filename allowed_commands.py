"""Lista de comandos que la acción 'run' puede ejecutar: solo los que la app genera."""
import html
import re
from pathlib import Path

CLAVES = {"command", "undo", "fix_cmd", "install_cmd"}

_index = (Path(__file__).parent / "static" / "index.html").read_text(encoding="utf-8")
_permitidos = {html.unescape(c).strip() for c in re.findall(r'data-cmd="([^"]*)"', _index)}
# Comandos fijos de app.js
_permitidos |= {"cat /proc/sys/vm/swappiness", "sudo sysctl vm.swappiness=10",
                "sudo sync; echo 3 | sudo tee /proc/sys/vm/drop_caches"}
_PATRONES = (
    r"echo (?:100|[6-9]\d) \| sudo tee /sys/class/power_supply/BAT\w*/charge_control_end_threshold",
    r"sudo smartctl -a /dev/(?:sd[a-z]+|nvme\d+n\d+|mmcblk\d+)",
)


def registrar(datos):
    """Anota los comandos de una respuesta de la API y la devuelve sin cambios."""
    if isinstance(datos, dict):
        for clave, valor in datos.items():
            if clave in CLAVES and isinstance(valor, str) and valor:
                _permitidos.add(valor.strip())
            else:
                registrar(valor)
    elif isinstance(datos, (list, tuple)):
        for valor in datos:
            registrar(valor)
    return datos


def permitido(comando: str) -> bool:
    return comando in _permitidos or any(re.fullmatch(p, comando) for p in _PATRONES)
