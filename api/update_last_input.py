import logging
logger = logging.getLogger(__name__)

from helpers.api import ApiHandler, Response
import json
import os
from datetime import datetime
import traceback


def _get_times_file():
    try:
        current_dir = os.path.dirname(os.path.abspath(__file__))
        plugin_dir = os.path.dirname(current_dir)
        data_dir = os.path.join(plugin_dir, "data")
        os.makedirs(data_dir, exist_ok=True)
        return os.path.join(data_dir, "last_input_times.json")
    except Exception as e:
        logger.error(f"[chat_sort_recent] Error in _get_times_file: {e}")
        raise


def _save_time(chat_id):
    try:
        times_file = _get_times_file()
        logger.info(f"[chat_sort_recent] Saving time for chat_id={chat_id} to {times_file}")
        if os.path.exists(times_file):
            with open(times_file, "r") as f:
                times = json.load(f)
        else:
            times = {}
        times[str(chat_id)] = datetime.utcnow().timestamp()
        with open(times_file, "w") as f:
            json.dump(times, f)
        logger.info(f"[chat_sort_recent] Successfully saved. Times now: {times}")
    except Exception as e:
        logger.error(f"[chat_sort_recent] Error saving time: {e}")
        logger.error(traceback.format_exc())
        raise


class UpdateLastInput(ApiHandler):
    async def process(self, input, request):
        logger.info(f"[chat_sort_recent] update_last_input process() called with input: {input}")
        try:
            chat_id = input.get("chat_id", "")
            logger.info(f"[chat_sort_recent] chat_id: {chat_id}")
            if not chat_id:
                logger.error("[chat_sort_recent] Missing chat_id")
                return Response("Missing chat_id", 400)
            _save_time(chat_id)
            logger.info(f"[chat_sort_recent] Successfully saved time for chat: {chat_id}")
            return {"ok": True}
        except Exception as e:
            logger.error(f"[chat_sort_recent] Error in process: {e}")
            logger.error(traceback.format_exc())
            return Response(f"Internal error: {str(e)}", 500)
