import json
import logging
import os
import tempfile
from datetime import datetime, timezone

logger = logging.getLogger(__name__)

DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")
TIMES_FILE = os.path.join(DATA_DIR, "last_input_times.json")


def _ensure_data_dir():
    os.makedirs(DATA_DIR, exist_ok=True)


def load_times():
    _ensure_data_dir()
    if not os.path.exists(TIMES_FILE):
        return {}
    try:
        with open(TIMES_FILE, "r") as f:
            return json.load(f)
    except (json.JSONDecodeError, OSError, UnicodeDecodeError, ValueError) as e:
        logger.error(f"[chat_sort_recent] Error loading times: {e}")
        return {}


def _atomic_write_json(data, path):
    fd, tmp = tempfile.mkstemp(dir=DATA_DIR, suffix=".tmp")
    try:
        with os.fdopen(fd, "w") as f:
            json.dump(data, f)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, path)
    except BaseException:  # Catch everything (incl. KeyboardInterrupt) so temp file is always cleaned up
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise


def save_time(chat_id, timestamp=None):
    _ensure_data_dir()
    if timestamp is None:
        timestamp = datetime.now(timezone.utc).timestamp()

    times = load_times()
    times[str(chat_id)] = timestamp
    _atomic_write_json(times, TIMES_FILE)


def get_time(chat_id):
    times = load_times()
    return times.get(str(chat_id))
