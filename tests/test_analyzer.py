import os
import unittest
from unittest import mock

import analyzer


class TestGetBatteryInfo(unittest.TestCase):
    def test_current_now_uses_voltage_not_watts(self):
        # Simulate a system exposing current_now (uA) + voltage_now (uV), no power_now.
        # 2_500_000 uA * 11_400_000 uV / 1e12 = 28.5 W
        values = {
            "status": "Discharging",
            "capacity": "50",
            "energy_full": "40000000",
            "energy_full_design": "50000000",
            "power_now": None,
            "current_now": "2500000",
            "voltage_now": "11400000",
        }

        def fake_exists(path):
            return path == "/sys/class/power_supply" or path.startswith("/sys/class/power_supply/BAT0")

        def fake_listdir(path):
            if path == "/sys/class/power_supply":
                return ["BAT0"]
            return []

        def fake_open(path, *args, **kwargs):
            name = os.path.basename(path)
            if name in values and values[name] is not None:
                return mock.mock_open(read_data=values[name])()
            raise FileNotFoundError(path)

        with mock.patch("analyzer.os.path.exists", side_effect=fake_exists), \
             mock.patch("analyzer.os.listdir", side_effect=fake_listdir), \
             mock.patch("builtins.open", side_effect=fake_open):
            info = analyzer.get_battery_info()

        self.assertTrue(info["present"])
        self.assertEqual(info["power_draw"], 28.5)

    def test_power_now_preferred_over_current_now(self):
        values = {
            "status": "Discharging",
            "capacity": "50",
            "energy_full": "40000000",
            "energy_full_design": "50000000",
            "power_now": "15000000",  # 15 W
            "current_now": "2500000",
            "voltage_now": "11400000",
        }

        def fake_exists(path):
            return path == "/sys/class/power_supply" or path.startswith("/sys/class/power_supply/BAT0")

        def fake_listdir(path):
            if path == "/sys/class/power_supply":
                return ["BAT0"]
            return []

        def fake_open(path, *args, **kwargs):
            name = os.path.basename(path)
            if name in values and values[name] is not None:
                return mock.mock_open(read_data=values[name])()
            raise FileNotFoundError(path)

        with mock.patch("analyzer.os.path.exists", side_effect=fake_exists), \
             mock.patch("analyzer.os.listdir", side_effect=fake_listdir), \
             mock.patch("builtins.open", side_effect=fake_open):
            info = analyzer.get_battery_info()

        self.assertEqual(info["power_draw"], 15.0)


class TestGetCpuInfo(unittest.TestCase):
    def test_ignores_non_cpu_thermal_zone(self):
        # thermal_zone0 is acpitz (not CPU) and should NOT be reported as CPU temp.
        def fake_exists(path):
            return path in ("/sys/class/thermal", "/sys/class/thermal/thermal_zone0",
                            "/sys/class/thermal/thermal_zone0/type", "/sys/class/thermal/thermal_zone0/temp")

        def fake_listdir(path):
            if path == "/sys/class/thermal":
                return ["thermal_zone0"]
            raise FileNotFoundError(path)

        def fake_open(path, *args, **kwargs):
            if path == "/proc/cpuinfo":
                return mock.mock_open(read_data="model name\t: Test CPU\n")()
            if path.endswith("scaling_governor"):
                return mock.mock_open(read_data="powersave\n")()
            if path.endswith("scaling_driver"):
                return mock.mock_open(read_data="intel_pstate\n")()
            if path == "/sys/class/thermal/thermal_zone0/type":
                return mock.mock_open(read_data="acpitz\n")()
            if path == "/sys/class/thermal/thermal_zone0/temp":
                return mock.mock_open(read_data="65000\n")()
            raise FileNotFoundError(path)

        with mock.patch("analyzer.os.path.exists", side_effect=fake_exists), \
             mock.patch("analyzer.os.listdir", side_effect=fake_listdir), \
             mock.patch("builtins.open", side_effect=fake_open), \
             mock.patch("analyzer.os.cpu_count", return_value=8):
            info = analyzer.get_cpu_info()

        self.assertIsNone(info["temp"])

    def test_uses_cpu_thermal_zone(self):
        def fake_exists(path):
            return path in {
                "/sys/class/thermal", "/sys/class/thermal/thermal_zone0",
                "/sys/class/thermal/thermal_zone0/type", "/sys/class/thermal/thermal_zone0/temp",
                "/sys/class/thermal/thermal_zone1", "/sys/class/thermal/thermal_zone1/type",
                "/sys/class/thermal/thermal_zone1/temp",
            }

        def fake_listdir(path):
            if path == "/sys/class/thermal":
                return ["thermal_zone0", "thermal_zone1"]
            raise FileNotFoundError(path)

        def fake_open(path, *args, **kwargs):
            if path == "/proc/cpuinfo":
                return mock.mock_open(read_data="model name\t: Test CPU\n")()
            if path.endswith("scaling_governor") or path.endswith("scaling_driver"):
                raise FileNotFoundError(path)
            if path == "/sys/class/thermal/thermal_zone0/type":
                return mock.mock_open(read_data="acpitz\n")()
            if path == "/sys/class/thermal/thermal_zone0/temp":
                return mock.mock_open(read_data="65000\n")()
            if path == "/sys/class/thermal/thermal_zone1/type":
                return mock.mock_open(read_data="x86_pkg_temp\n")()
            if path == "/sys/class/thermal/thermal_zone1/temp":
                return mock.mock_open(read_data="55000\n")()
            raise FileNotFoundError(path)

        with mock.patch("analyzer.os.path.exists", side_effect=fake_exists), \
             mock.patch("analyzer.os.listdir", side_effect=fake_listdir), \
             mock.patch("builtins.open", side_effect=fake_open), \
             mock.patch("analyzer.os.cpu_count", return_value=8):
            info = analyzer.get_cpu_info()

        self.assertEqual(info["temp"], 55.0)


if __name__ == "__main__":
    unittest.main()
