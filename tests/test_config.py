from __future__ import annotations

import json
from typing import Any, Final, cast
from unittest.mock import call

from .conftest import aqt
from .utils import SaveAttr, get_dist_addon, lazy

NAME: Final = "ankiwanikanisync.config"


def test_config_save(save_attr: SaveAttr):
    from .conftest import config

    lazy.config.config

    addonManager = aqt.mw.addonManager
    addonManager.reset_mock()

    config["foo"] = "bar"

    save_attr(lazy.config, "_current_level")

    lazy.config._current_level = 1

    assert lazy.config.config["foo"] == "bar"

    addonManager.assert_has_calls(
        [call.getConfig(NAME), call.writeConfig(NAME, lazy.config._config)]
    )


def test_config_update_doc():
    from .conftest import config

    del lazy.config.config["__doc__"]
    del config["__doc__"]

    addonManager = aqt.mw.addonManager
    addonManager.reset_mock()

    assert "__doc__" not in lazy.config.config

    lazy.config.update_doc_strings()

    with (get_dist_addon() / "config.json").open("r") as f:
        defaults: dict[str, Any] = json.load(f)

    doc = cast(str, defaults["__doc__"])
    assert lazy.config.config["__doc__"] == doc

    addonManager.assert_has_calls([call.writeConfig(NAME, lazy.config._config)])
