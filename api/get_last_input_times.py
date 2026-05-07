import logging
logger = logging.getLogger(__name__)

from helpers.api import ApiHandler, Response
import json
import os
import traceback


def _get_times_file():
    try:
        current_dir = os.path.dirname(os.path.abspath(__file__))
        plugin_dir = os.path.dirname(current_dir)
        data_dir = os.path.join(plugin_dir, "data")
        return os.path.join(data_dir, "last_input_times.json")
    except Exception as e:
        logger.error(f"[chat_sort_recent] Error in _get_times_file: {e}")
        raise


def _load_times():
    try:
        times_file = _get_times_file()
        logger.info(f"[chat_sort_recent] Loading times from: {times_file}")
        if not os.path.exists(times_file):
            logger.info("[chat_sort_recent] Times file does not exist yet")
            return {}
        with open(times_file, "r") as f:
            data = json.load(f)
            logger.info(f"[chat_sort_recent] Loaded times: {data}")
            return data
    except Exception as e:
        logger.error(f"[chat_sort_recent] Error loading times: {e}")
        logger.error(traceback.format_exc())
        raise


class GetLastInputTimes(ApiHandler):
    async def process(self, input, request):
        logger.info("[chat_sort_recent] get_last_input_times process() called")
        try:
            times = _load_times()
            logger.info(f"[chat_sort_recent] Returning times: {times}")
            return {"ok": True, "times": times}
        except Exception as e:
            logger.error(f"[chat_sort_recent] Error in process: {e}")
            logger.error(traceback.format_exc())
            return Response(f"Internal error: {str(e)}", 500)
