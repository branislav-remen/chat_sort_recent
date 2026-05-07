import logging
logger = logging.getLogger(__name__)

import json
import os
from datetime import datetime

DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")
TIMES_FILE = os.path.join(DATA_DIR, "last_input_times.json")
logger.info(f"[chat_sort_recent] chat_times module loaded. DATA_DIR={DATA_DIR}")


def _ensure_data_dir():
    logger.info(f"[chat_sort_recent] Ensuring data dir exists: {DATA_DIR}")
    os.makedirs(DATA_DIR, exist_ok=True)


def load_times():
    logger.info(f"[chat_sort_recent] load_times() called. TIMES_FILE={TIMES_FILE}")
    _ensure_data_dir()
    if not os.path.exists(TIMES_FILE):
        logger.info("[chat_sort_recent] Times file does not exist yet")
        return {}
    try:
        with open(TIMES_FILE, "r") as f:
            data = json.load(f)
            logger.info(f"[chat_sort_recent] Loaded times: {data}")
            return data
    except (json.JSONDecodeError, IOError) as e:
        logger.error(f"[chat_sort_recent] Error loading times: {e}")
        return {}


def save_time(chat_id, timestamp=None):
    logger.info(f"[chat_sort_recent] save_time({chat_id}) called")
    _ensure_data_dir()
    times = load_times()
    if timestamp is None:
        timestamp = datetime.utcnow().timestamp()
    times[str(chat_id)] = timestamp
    logger.info(f"[chat_sort_recent] Saving times: {times}")
    with open(TIMES_FILE, "w") as f:
        json.dump(times, f)
    logger.info("[chat_sort_recent] Successfully saved")


def get_time(chat_id):
    times = load_times()
    result = times.get(str(chat_id))
    logger.info(f"[chat_sort_recent] get_time({chat_id}) = {result}")
    return result
